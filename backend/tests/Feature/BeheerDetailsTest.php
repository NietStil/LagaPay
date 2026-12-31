<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\GekochtTicket;
use App\Models\Groep;
use App\Models\Munt;
use App\Models\Ticket;
use App\Models\Transactie;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * The expandable rows of Beheer (details as JSON), the actions in them, and blocking a whole account
 * (AccountNietGeblokkeerd). See Beheer\BeheerController and BeheerDetailsService.
 */
class BeheerDetailsTest extends TestCase
{
    use RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        $verbinding = config('database.default');
        $database = (string) config("database.connections.{$verbinding}.database");

        if (config("database.connections.{$verbinding}.driver") !== 'sqlite' && ! str_contains($database, 'test')) {
            $this->markTestSkipped("RefreshDatabase zou database [{$database}] leegmaken; gebruik sqlite of een testdatabase.");
        }
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['inertia.pages.paths' => [resource_path('js/Pages')]]);
    }

    public function test_alleen_admins_zien_de_details(): void
    {
        $organisator = $this->gebruiker('organizator');
        $lisa = $this->gebruiker('gebruiker');
        $groep = Groep::factory()->create();

        foreach (["/beheer/gebruikers/{$lisa->id}/details", "/beheer/groepen/{$groep->id}/details", "/beheer/evenementen/{$groep->evenement_id}/tickets"] as $pad) {
            $this->actingAs($organisator)->getJson($this->url($pad))->assertForbidden();
        }
        $this->actingAs($organisator)->post($this->url("/beheer/gebruikers/{$lisa->id}/blokkeren"))->assertForbidden();
        $this->assertNull($lisa->fresh()->geblokkeerd_op);
    }

    public function test_gebruiker_details_per_evenement(): void
    {
        $admin = $this->gebruiker('admin');
        $lisa = $this->gebruiker('gebruiker');
        $tom = $this->gebruiker('gebruiker');
        $evenement = Evenement::factory()->create(['naam' => 'Zomerfeest']);
        $groep = Groep::factory()->create(['naam' => 'De Vrienden', 'evenement_id' => $evenement->id]);
        $evenement->deelnemers()->attach([$lisa->id, $tom->id]);
        $groep->gebruikers()->attach([$lisa->id, $tom->id]);

        $ticket = Ticket::factory()->create(['evenement_id' => $evenement->id, 'naam' => 'Dagticket']);
        foreach ([true, false] as $gebruikt) {
            GekochtTicket::create(['gebruiker_id' => $lisa->id, 'ticket_id' => $ticket->id, 'gekocht_door' => $lisa->id, 'code' => GekochtTicket::nieuweCode(), 'gebruikt' => $gebruikt]);
        }

        Munt::factory()->create(['gebruiker_id' => $lisa->id, 'evenement_id' => $evenement->id, 'groep_id' => null, 'hoeveelheid' => 12]);
        // The groep wallet (30) is shared by munten gekocht: Lisa 20, Tom 10.
        Munt::factory()->create(['gebruiker_id' => null, 'evenement_id' => $evenement->id, 'groep_id' => $groep->id, 'hoeveelheid' => 30]);
        Transactie::factory()->create(['gebruiker_id' => $lisa->id, 'evenement_id' => $evenement->id, 'groep_id' => $groep->id, 'type' => 'opwaardering', 'hoeveelheid' => 20]);
        Transactie::factory()->create(['gebruiker_id' => $tom->id, 'evenement_id' => $evenement->id, 'groep_id' => $groep->id, 'type' => 'opwaardering', 'hoeveelheid' => 10]);
        Transactie::factory()->create(['gebruiker_id' => $lisa->id, 'evenement_id' => $evenement->id, 'groep_id' => null, 'type' => 'uitgave', 'hoeveelheid' => 4]);

        $this->actingAs($admin)->getJson($this->url("/beheer/gebruikers/{$lisa->id}/details"))
            ->assertOk()
            ->assertJsonCount(1, 'evenementen')
            ->assertJsonPath('evenementen.0.naam', 'Zomerfeest')
            ->assertJsonPath('evenementen.0.deelnemer', true)
            ->assertJsonPath('evenementen.0.groep.naam', 'De Vrienden')
            ->assertJsonPath('evenementen.0.tickets.0.naam', 'Dagticket')
            ->assertJsonPath('evenementen.0.tickets.0.aantal', 2)
            ->assertJsonPath('evenementen.0.tickets.0.gebruikt', 1)
            ->assertJsonPath('evenementen.0.munten.persoonlijk', 12)
            ->assertJsonPath('evenementen.0.munten.groep', 20)
            ->assertJsonPath('evenementen.0.transacties.totaal', 2)
            // Newest first, with the sign of the type.
            ->assertJsonPath('evenementen.0.transacties.items.0.bedrag', -4)
            // Worded like the organisator's timeline, with the dot colour.
            ->assertJsonPath('evenementen.0.transacties.items.0.bericht', "{$lisa->voornaam} heeft 4 munten uitgegeven")
            ->assertJsonPath('evenementen.0.transacties.items.0.soort', 'af')
            ->assertJsonPath('evenementen.0.transacties.items.1.soort', 'bij')
            ->assertJsonPath('evenementen.0.transacties.items.1.groep', 'De Vrienden');

        $this->actingAs($admin)->getJson($this->url("/beheer/groepen/{$groep->id}/details"))
            ->assertOk()
            ->assertJsonPath('saldo', 30)
            ->assertJsonCount(2, 'leden')
            ->assertJsonPath('transacties.totaal', 2)
            ->assertJsonPath('transacties.items.0.gebruiker', $tom->name);
    }

    public function test_transacties_meer_laden(): void
    {
        $admin = $this->gebruiker('admin');
        $lisa = $this->gebruiker('gebruiker');
        $evenement = Evenement::factory()->create();
        Transactie::factory()->count(30)->create(['gebruiker_id' => $lisa->id, 'evenement_id' => $evenement->id, 'groep_id' => null, 'type' => 'uitgave']);

        $eerste = $this->actingAs($admin)->getJson($this->url("/beheer/gebruikers/{$lisa->id}/details"))->json('evenementen.0.transacties');
        $this->assertCount(25, $eerste['items']);
        $this->assertTrue($eerste['meer']);
        $this->assertSame(30, $eerste['totaal']);

        $laatste = end($eerste['items'])['id'];
        $this->actingAs($admin)->getJson($this->url("/beheer/gebruikers/{$lisa->id}/transacties?evenement_id={$evenement->id}&voor_id={$laatste}"))
            ->assertOk()
            ->assertJsonCount(5, 'items')
            ->assertJsonPath('meer', false);
    }

    public function test_admin_blokkeert_uit_evenement_en_haalt_uit_groep(): void
    {
        $admin = $this->gebruiker('admin');
        $lisa = $this->gebruiker('gebruiker');
        $tom = $this->gebruiker('gebruiker');
        $evenement = Evenement::factory()->create();
        $groep = Groep::factory()->create(['evenement_id' => $evenement->id]);
        $evenement->deelnemers()->attach([$lisa->id, $tom->id]);
        $groep->gebruikers()->attach([$lisa->id, $tom->id]);

        $this->actingAs($admin)->delete($this->url("/beheer/groepen/{$groep->id}/leden/{$tom->id}"))->assertSessionHasNoErrors();
        $this->assertFalse($groep->gebruikers()->whereKey($tom->id)->exists());

        $this->actingAs($admin)->post($this->url("/beheer/evenementen/{$evenement->id}/deelnemers/{$lisa->id}/blokkeren"))->assertSessionHasNoErrors();
        $this->assertTrue((bool) DB::table('gebruiker_evenement')->where('gebruiker_id', $lisa->id)->where('evenement_id', $evenement->id)->value('geblokkeerd'));
        $this->assertFalse($groep->gebruikers()->whereKey($lisa->id)->exists());

        $this->actingAs($admin)->post($this->url("/beheer/evenementen/{$evenement->id}/deelnemers/{$lisa->id}/deblokkeren"))->assertSessionHasNoErrors();
        $this->assertFalse((bool) DB::table('gebruiker_evenement')->where('gebruiker_id', $lisa->id)->where('evenement_id', $evenement->id)->value('geblokkeerd'));
    }

    public function test_account_blokkeren_sluit_overal_uit(): void
    {
        $admin = $this->gebruiker('admin');
        $org = $this->gebruiker('organizator', ['email' => 'org@example.com']);
        $token = $org->createToken('telefoon')->plainTextToken;

        $this->actingAs($admin)->post($this->url("/beheer/gebruikers/{$org->id}/blokkeren"))->assertSessionHasNoErrors();
        $this->assertNotNull($org->fresh()->geblokkeerd_op);
        // App tokens are gone straight away.
        $this->assertSame(0, $org->tokens()->count());

        $this->app['auth']->forgetGuards();

        // No login on the website, nor in the app.
        $this->post($this->url('/login'), ['email' => 'org@example.com', 'wachtwoord' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->postJson($this->apiUrl('/login'), ['email' => 'org@example.com', 'wachtwoord' => 'password', 'device_name' => 'telefoon'])->assertStatus(422);
        $this->withToken($token)->getJson($this->apiUrl('/evenementen'))->assertUnauthorized();
        $this->withoutToken();

        // An already logged-in session is logged out on its next request (the user as loaded on that request).
        $this->actingAs($org->fresh())->get($this->url('/dashboard'))->assertRedirect('/login');
        $this->assertGuest();

        // Shows up under the geblokkeerd filter; unblocking lets them in again.
        $this->actingAs($admin)->get($this->url('/beheer/gebruikers?status=geblokkeerd'))
            ->assertInertia(fn (Assert $page) => $page->has('gebruikers.data', 1)->where('gebruikers.data.0.id', $org->id));
        $this->actingAs($admin)->post($this->url("/beheer/gebruikers/{$org->id}/deblokkeren"))->assertSessionHasNoErrors();
        $this->assertNull($org->fresh()->geblokkeerd_op);
    }

    public function test_jezelf_en_admins_niet_blokkeren(): void
    {
        $admin = $this->gebruiker('admin');
        $andereAdmin = $this->gebruiker('admin');

        $this->actingAs($admin)->post($this->url("/beheer/gebruikers/{$admin->id}/blokkeren"))->assertSessionHasErrors('account');
        $this->actingAs($admin)->post($this->url("/beheer/gebruikers/{$andereAdmin->id}/blokkeren"))->assertSessionHasErrors('account');
        $this->assertNull($admin->fresh()->geblokkeerd_op);
        $this->assertNull($andereAdmin->fresh()->geblokkeerd_op);
    }

    public function test_groepen_zoeken_op_persoon_en_evenementen_sorteren_en_tickets(): void
    {
        $admin = $this->gebruiker('admin');
        $lisa = $this->gebruiker('gebruiker', ['voornaam' => 'Lisa', 'email' => 'lisa@example.com']);
        // A fixed organisator: the evenementen of these groepen sort after Anna's and Bram's below.
        $zara = $this->gebruiker('organizator', ['voornaam' => 'Zara']);
        $groepEvenement = Evenement::factory()->create(['gebruiker' => $zara->id]);
        $groep = Groep::factory()->create(['naam' => 'De Vrienden', 'evenement_id' => $groepEvenement->id]);
        Groep::factory()->create(['naam' => 'Anderen', 'evenement_id' => $groepEvenement->id]);
        $groep->gebruikers()->attach($lisa->id);

        $this->actingAs($admin)->get($this->url('/beheer/groepen?zoek=lisa@example'))
            ->assertInertia(fn (Assert $page) => $page->has('groepen.data', 1)->where('groepen.data.0.naam', 'De Vrienden'));

        $bram = $this->gebruiker('organizator', ['voornaam' => 'Bram']);
        $anna = $this->gebruiker('organizator', ['voornaam' => 'Anna']);
        $vanBram = Evenement::factory()->create(['gebruiker' => $bram->id, 'open' => true]);
        $vanAnna = Evenement::factory()->create(['gebruiker' => $anna->id, 'open' => false]);

        $this->actingAs($admin)->get($this->url('/beheer/evenementen?sorteer=organisator'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.sorteer', 'organisator')
                ->where('evenementen.0.id', $vanAnna->id)
                ->where('evenementen.1.id', $vanBram->id)
                ->missing('evenementen.0.munten_sum_hoeveelheid')
            );

        $ticket = Ticket::factory()->create(['evenement_id' => $vanBram->id, 'naam' => 'Dagticket', 'capaciteit' => 100]);
        GekochtTicket::create(['gebruiker_id' => $lisa->id, 'ticket_id' => $ticket->id, 'gekocht_door' => $lisa->id, 'code' => GekochtTicket::nieuweCode(), 'gebruikt' => true]);

        $this->actingAs($admin)->getJson($this->url("/beheer/evenementen/{$vanBram->id}/tickets"))
            ->assertOk()
            ->assertJsonPath('tickets.0.naam', 'Dagticket')
            ->assertJsonPath('tickets.0.verkocht', 1)
            ->assertJsonPath('tickets.0.gebruikt', 1)
            ->assertJsonPath('tickets.0.capaciteit', 100);
    }

    private function gebruiker(string $rol, array $velden = []): Gebruiker
    {
        $gebruiker = Gebruiker::factory()->create($velden);
        $gebruiker->forceFill(['rol' => $rol])->save();

        return $gebruiker->fresh();
    }

    private function url(string $pad): string
    {
        return 'http://organisator.' . parse_url(config('app.url'), PHP_URL_HOST) . $pad;
    }

    private function apiUrl(string $pad): string
    {
        return 'http://api.' . parse_url(config('app.url'), PHP_URL_HOST) . $pad;
    }
}
