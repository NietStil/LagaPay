<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Link;
use App\Models\Munt;
use App\Models\MuntOverdracht;
use App\Services\Mobiel\EvenementOverzichtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Sharing munten through a link ({link_url}/m/{code}), see MuntOverdrachtService.
 *
 * Inside the docker container pass the sqlite connection explicitly (see MobielApiTest):
 *   docker exec -e DB_CONNECTION=sqlite -e DB_DATABASE=:memory: laravel-app php artisan test --filter=MuntOverdrachtApiTest
 */
class MuntOverdrachtApiTest extends TestCase
{
    use RefreshDatabase;

    /** Refuses to wipe a database that is not clearly meant for tests. */
    protected function beforeRefreshingDatabase(): void
    {
        $verbinding = config('database.default');
        $database = (string) config("database.connections.{$verbinding}.database");

        if (config("database.connections.{$verbinding}.driver") !== 'sqlite' && ! str_contains($database, 'test')) {
            $this->markTestSkipped("RefreshDatabase zou database [{$database}] leegmaken; gebruik sqlite of een testdatabase.");
        }
    }

    public function test_munten_delen_en_ophalen(): void
    {
        $lisa = $this->inloggen(['voornaam' => 'Lisa']);
        $evenement = $this->evenement();
        $this->deelnemer($lisa, $evenement);
        $this->munten($lisa, $evenement, 30);
        // Groep munten don't count: only my persoonlijke saldo can be shared.
        $groep = Groep::factory()->create(['evenement_id' => $evenement->id]);
        $this->munten($lisa, $evenement, 100, $groep);

        $delen = fn (int $hoeveelheid) => $this->postJson($this->url("/evenementen/{$evenement->id}/munten/delen"), ['hoeveelheid' => $hoeveelheid]);

        // 1 up to my saldo.
        $delen(0)->assertUnprocessable()->assertJsonValidationErrors('hoeveelheid');
        $delen(31)->assertUnprocessable()->assertJsonPath('errors.hoeveelheid.0', 'Je hebt niet genoeg munten.');

        $response = $delen(12)
            ->assertOk()
            ->assertJsonPath('hoeveelheid', 12)
            ->assertJsonPath('geldig_minuten', 10)
            ->assertJsonPath('verloopt_op', now()->addMinutes(10)->toIso8601String());
        $code = $this->codeUit($response->json('link'));
        $this->assertMatchesRegularExpression('/^[A-Za-z0-9_-]{20}$/', $code);
        $response->assertJsonPath('link', rtrim(config('lagapay.link_url'), '/') . '/m/' . $code)->assertJsonMissingPath('code');

        // Only the hash is stored: the plain code is nowhere in the database.
        $this->assertDatabaseMissing('links', ['code' => $code]);
        $this->assertDatabaseHas('links', ['soort' => 'munten', 'code_hash' => hash('sha256', $code), 'code' => null]);

        // Nothing leaves my saldo until it's claimed.
        $this->assertSame(30, $this->saldo($lisa, $evenement));

        $ophalen = fn (string $c) => $this->ophalen($c);

        $ophalen($code)->assertOk()->assertJsonPath('resultaat', 'eigen_link');
        $ophalen('onbekend')->assertNotFound()->assertExactJson(['message' => 'Deze link werkt niet (meer).']);
        // No preview step, and no code in the URL: opening the link in the app claims it, with the code in the body.
        $this->getJson($this->url("/munt-overdrachten/{$code}"))->assertNotFound();
        $this->postJson($this->url("/munt-overdrachten/{$code}/ophalen"))->assertNotFound();

        // Noor, a deelnemer, opens the link in the app: the munten are hers straight away.
        $noor = Gebruiker::factory()->create(['voornaam' => 'Noor']);
        $this->deelnemer($noor, $evenement);
        Sanctum::actingAs($noor);
        $response = $ophalen($code)
            ->assertOk()
            ->assertJsonPath('resultaat', 'ontvangen')
            ->assertJsonPath('hoeveelheid', 12)
            ->assertJsonPath('van', 'Lisa')
            ->assertJsonPath('evenement.id', $evenement->id);
        $this->assertSame(['resultaat', 'hoeveelheid', 'evenement', 'van'], array_keys($response->json()));
        $this->assertSame(18, $this->saldo($lisa, $evenement));
        $this->assertSame(12, $this->saldo($noor, $evenement));
    }

    public function test_ophalen_boekt_de_transacties_en_kan_maar_een_keer(): void
    {
        $lisa = $this->inloggen(['voornaam' => 'Lisa']);
        $evenement = $this->evenement();
        $this->deelnemer($lisa, $evenement);
        $this->munten($lisa, $evenement, 30);
        $code = $this->postJson($this->url("/evenementen/{$evenement->id}/munten/delen"), ['hoeveelheid' => 12])->assertOk()->json('link');

        $noor = Gebruiker::factory()->create(['voornaam' => 'Noor']);
        $this->deelnemer($noor, $evenement);
        Sanctum::actingAs($noor);
        $this->ophalen($code)
            ->assertOk()
            ->assertJsonPath('resultaat', 'ontvangen')
            ->assertJsonPath('hoeveelheid', 12)
            ->assertJsonPath('van', 'Lisa')
            ->assertJsonPath('evenement.id', $evenement->id);

        $this->assertSame(18, $this->saldo($lisa, $evenement));
        $this->assertSame(12, $this->saldo($noor, $evenement));

        // Logged in the transacties with the transfer types, and on the overdracht.
        $overdracht = $this->overdracht($code);
        $this->assertSame($noor->id, (int) $overdracht->naar_gebruiker_id);
        $this->assertNotNull($overdracht->link->gebruikt_op);
        $this->assertDatabaseHas('transacties', ['id' => $overdracht->uit_transactie_id, 'gebruiker_id' => $lisa->id, 'type' => 'overdracht_uit', 'hoeveelheid' => -12, 'groep_id' => null]);
        $this->assertDatabaseHas('transacties', ['id' => $overdracht->in_transactie_id, 'gebruiker_id' => $noor->id, 'type' => 'overdracht_in', 'hoeveelheid' => 12, 'groep_id' => null]);

        $this->getJson($this->url("/evenementen/{$evenement->id}"))
            ->assertOk()
            ->assertJsonPath('saldo', 12)
            ->assertJsonPath('activiteit.0.type', 'overdracht_in')
            ->assertJsonPath('activiteit.0.label', 'Munten ontvangen')
            ->assertJsonPath('activiteit.0.bedrag', 12);

        Sanctum::actingAs($lisa);
        $this->getJson($this->url("/evenementen/{$evenement->id}/transacties?filter=uitgaven"))
            ->assertOk()
            ->assertJsonPath('transacties.0.type', 'overdracht_uit')
            ->assertJsonPath('transacties.0.label', 'Munten gedeeld')
            ->assertJsonPath('transacties.0.bedrag', -12);

        // Once only.
        $sam = Gebruiker::factory()->create();
        $this->deelnemer($sam, $evenement);
        Sanctum::actingAs($sam);
        $this->ophalen($code)
            ->assertStatus(409)
            ->assertJsonPath('reden', 'opgehaald')
            ->assertJsonPath('message', 'Deze munten zijn al opgehaald.');
        $this->assertSame(18, $this->saldo($lisa, $evenement));
    }

    public function test_link_verloopt_na_tien_minuten(): void
    {
        $lisa = $this->inloggen();
        $evenement = $this->evenement();
        $this->deelnemer($lisa, $evenement);
        $this->munten($lisa, $evenement, 10);
        $code = $this->postJson($this->url("/evenementen/{$evenement->id}/munten/delen"), ['hoeveelheid' => 4])->assertOk()->json('link');

        $noor = Gebruiker::factory()->create();
        $this->deelnemer($noor, $evenement);
        Sanctum::actingAs($noor);

        $this->travel(10)->minutes();
        $this->ophalen($code)
            ->assertStatus(410)
            ->assertJsonPath('reden', 'verlopen')
            ->assertJsonPath('message', 'Deze link is verlopen. Vraag om een nieuwe link.');
        $this->assertSame(10, $this->saldo($lisa, $evenement));
        $this->assertSame(0, $this->saldo($noor, $evenement));

        // Just before that it still works.
        $this->travelBack();
        Sanctum::actingAs($lisa);
        $nieuw = $this->postJson($this->url("/evenementen/{$evenement->id}/munten/delen"), ['hoeveelheid' => 4])->assertOk()->json('link');
        Sanctum::actingAs($noor);
        $this->travel(9)->minutes();
        $this->travel(59)->seconds();
        $this->ophalen($nieuw)->assertOk()->assertJsonPath('resultaat', 'ontvangen');
    }

    public function test_gedeelde_munten_zijn_gereserveerd_tot_de_link_verloopt(): void
    {
        $lisa = $this->inloggen();
        $evenement = $this->evenement();
        $this->deelnemer($lisa, $evenement);
        $this->munten($lisa, $evenement, 10);
        $delen = fn (int $hoeveelheid) => $this->postJson($this->url("/evenementen/{$evenement->id}/munten/delen"), ['hoeveelheid' => $hoeveelheid]);
        $overzicht = fn () => $this->getJson($this->url("/evenementen/{$evenement->id}"))->assertOk();

        $overzicht()->assertJsonPath('gereserveerd', null);

        $delen(6)->assertOk();
        $this->travel(2)->minutes();
        $delen(3)->assertOk();

        // Still part of the saldo, but reserved: only the last munt can be shared (or spent).
        $overzicht()
            ->assertJsonPath('saldo', 10)
            ->assertJsonPath('gereserveerd', ['munten' => 9, 'tot' => now()->addMinutes(10)->toIso8601String()]);
        $delen(2)->assertUnprocessable()->assertJsonPath('errors.hoeveelheid.0', 'Je hebt niet genoeg munten.');
        $delen(1)->assertOk();

        // The first link expires after 10 minutes: its 6 munten are free again.
        $this->travel(8)->minutes();
        $overzicht()->assertJsonPath('gereserveerd.munten', 4);
        $code = $delen(6)->assertOk()->json('link');

        // A claimed link isn't reserved anymore: the munten are gone.
        $noor = Gebruiker::factory()->create();
        $this->deelnemer($noor, $evenement);
        Sanctum::actingAs($noor);
        $this->ophalen($code)->assertOk();
        Sanctum::actingAs($lisa);
        $overzicht()->assertJsonPath('saldo', 4)->assertJsonPath('gereserveerd.munten', 4);

        $this->travel(11)->minutes();
        $overzicht()->assertJsonPath('gereserveerd', null);
    }

    public function test_ophalen_mislukt_als_de_gever_niet_genoeg_munten_meer_heeft(): void
    {
        $lisa = $this->inloggen(['voornaam' => 'Lisa']);
        $evenement = $this->evenement();
        $this->deelnemer($lisa, $evenement);
        $this->munten($lisa, $evenement, 10);
        $code = $this->postJson($this->url("/evenementen/{$evenement->id}/munten/delen"), ['hoeveelheid' => 8])->assertOk()->json('link');

        // Shared munten are reserved, but the saldo can still drop in ways that skip that check (e.g. a dev afrekening).
        Munt::where('gebruiker_id', $lisa->id)->update(['hoeveelheid' => 5]);

        $noor = Gebruiker::factory()->create();
        $this->deelnemer($noor, $evenement);
        Sanctum::actingAs($noor);
        $this->ophalen($code)
            ->assertStatus(409)
            ->assertJsonPath('reden', 'niet_genoeg')
            ->assertJsonPath('message', 'Lisa heeft niet genoeg munten meer om dit te delen.');

        $this->assertSame(5, $this->saldo($lisa, $evenement));
        $this->assertSame(0, $this->saldo($noor, $evenement));
        $this->assertNull($this->overdracht($code)->link->gebruikt_op);
    }

    public function test_alleen_deelnemers_van_een_open_evenement(): void
    {
        $lisa = $this->inloggen();
        $evenement = $this->evenement();
        $this->munten($lisa, $evenement, 10);

        // Only deelnemers can share.
        $this->postJson($this->url("/evenementen/{$evenement->id}/munten/delen"), ['hoeveelheid' => 1])->assertNotFound();

        $this->deelnemer($lisa, $evenement);
        $code = $this->postJson($this->url("/evenementen/{$evenement->id}/munten/delen"), ['hoeveelheid' => 4])->assertOk()->json('link');
        $ophalen = fn () => $this->ophalen($code);

        // Not a deelnemer (also not of an evenement without tickets): no access, and no joining through the link.
        $buitenstaander = Gebruiker::factory()->create();
        Sanctum::actingAs($buitenstaander);
        $ophalen()->assertForbidden()->assertJsonPath('reden', 'geen_toegang')->assertJsonPath('message', 'Je hebt geen toegang tot dit evenement.');
        $this->assertDatabaseMissing('gebruiker_evenement', ['gebruiker_id' => $buitenstaander->id]);

        // Blocked deelnemer: no access either.
        $geblokkeerd = Gebruiker::factory()->create();
        $this->deelnemer($geblokkeerd, $evenement, geblokkeerd: true);
        Sanctum::actingAs($geblokkeerd);
        $ophalen()->assertForbidden()->assertJsonPath('reden', 'geen_toegang');

        $evenement->update(['open' => false]);
        Sanctum::actingAs($lisa);
        $this->postJson($this->url("/evenementen/{$evenement->id}/munten/delen"), ['hoeveelheid' => 1])
            ->assertUnprocessable()
            ->assertJsonPath('reden', 'gesloten');

        $noor = Gebruiker::factory()->create();
        $this->deelnemer($noor, $evenement);
        Sanctum::actingAs($noor);
        $ophalen()->assertForbidden()->assertJsonPath('reden', 'gesloten');
        $this->assertSame(10, $this->saldo($lisa, $evenement));
        $this->assertSame(0, $this->saldo($noor, $evenement));
    }

    public function test_munt_links_na_drie_mislukte_pogingen_even_geblokkeerd(): void
    {
        $this->inloggen();
        $this->ophalen('gok1')->assertNotFound();
        $this->ophalen('gok2')->assertNotFound();
        $this->ophalen('gok3')->assertNotFound();
        $this->ophalen('gok4')->assertStatus(429)->assertHeader('Retry-After');
    }

    /** Claims a munten link: the code (or the whole link) goes in the body. */
    private function ophalen(string $linkOfCode): \Illuminate\Testing\TestResponse
    {
        return $this->postJson($this->url('/munt-overdrachten/ophalen'), ['code' => $this->codeUit($linkOfCode)]);
    }

    private function codeUit(string $linkOfCode): string
    {
        return basename($linkOfCode);
    }

    /** The share of a munten link, found the way the API does: by the hash of its code. */
    private function overdracht(string $linkOfCode): MuntOverdracht
    {
        $link = Link::vind(Link::MUNTEN, $this->codeUit($linkOfCode));

        return MuntOverdracht::with('link')->where('link_id', $link->id)->firstOrFail();
    }

    private function url(string $pad): string
    {
        return 'http://api.' . parse_url(env('APP_URL', 'localhost'), PHP_URL_HOST) . $pad;
    }

    private function inloggen(array $attributen = []): Gebruiker
    {
        $gebruiker = Gebruiker::factory()->create($attributen);
        Sanctum::actingAs($gebruiker);

        return $gebruiker;
    }

    private function evenement(array $attributen = []): Evenement
    {
        return Evenement::factory()->create($attributen + ['open' => true, 'heeft_tickets' => false, 'munt_prijs' => 2.25]);
    }

    private function deelnemer(Gebruiker $gebruiker, Evenement $evenement, bool $geblokkeerd = false): void
    {
        DB::table('gebruiker_evenement')->insert([
            'gebruiker_id' => $gebruiker->id,
            'evenement_id' => $evenement->id,
            'geblokkeerd'  => $geblokkeerd,
            'created_at'   => now(),
            'updated_at'   => now(),
        ]);
    }

    private function munten(Gebruiker $gebruiker, Evenement $evenement, int $hoeveelheid, ?Groep $groep = null): void
    {
        Munt::factory()->create([
            'gebruiker_id' => $groep ? null : $gebruiker->id,
            'evenement_id' => $evenement->id,
            'groep_id'     => $groep?->id,
            'hoeveelheid'  => $hoeveelheid,
        ]);
    }

    private function saldo(Gebruiker $gebruiker, Evenement $evenement): int
    {
        return app(EvenementOverzichtService::class)->saldo($gebruiker->id, $evenement->id);
    }
}
