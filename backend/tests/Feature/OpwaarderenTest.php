<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Opwaardering;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Buying munten through Mollie (which is faked: no real calls). Run like MobielApiTest (sqlite or a test database). */
class OpwaarderenTest extends TestCase
{
    use RefreshDatabase;

    private const SLEUTEL = '11111111-1111-4111-8111-111111111111';

    private Gebruiker $ik;

    private Evenement $evenement;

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

        config(['services.mollie.key' => 'test_nep', 'services.mollie.webhook_url' => 'https://voorbeeld.nl/mollie', 'lagapay.link_url' => 'https://lagapay.nl']);
        Http::preventStrayRequests();
        Sleep::fake();

        $this->ik = $this->deelnemer();
        Sanctum::actingAs($this->ik);
    }

    public function test_starten_bewaart_de_opwaardering_en_geeft_de_checkout(): void
    {
        Http::fake(['api.mollie.com/*' => $this->betaling()]);

        $this->start(['munten' => 20])->assertOk()->assertExactJson(['opwaardering' => [
            'id'           => Opwaardering::sole()->id,
            'status'       => 'open',
            'munten'       => 20,
            'bedrag'       => '22.00',
            'voor'         => 'persoonlijk',
            'evenement_id' => $this->evenement->id,
            'checkout_url' => 'https://www.mollie.com/checkout/1',
        ]]);

        $this->assertDatabaseHas('opwaarderingen', ['gebruiker_id' => $this->ik->id, 'mollie_id' => 'tr_1', 'status' => 'open', 'munten' => 20, 'amount' => '22.00', 'groep_id' => null, 'bijgeschreven_op' => null]);
        // Not paid yet, so no munten.
        $this->assertDatabaseCount('munten', 0);
        $this->assertDatabaseCount('transacties', 0);

        Http::assertSent(fn (Request $request) => $request->url() === 'https://api.mollie.com/v2/payments'
            && $request->hasHeader('Authorization', 'Bearer test_nep')
            && $request->hasHeader('Idempotency-Key', $this->ik->id . '-' . self::SLEUTEL)
            && $request['amount'] === ['currency' => 'EUR', 'value' => '22.00']
            && $request['redirectUrl'] === 'https://lagapay.nl/betaald/' . Opwaardering::sole()->id
            && $request['webhookUrl'] === 'https://voorbeeld.nl/mollie'
            && $request['metadata'] === ['opwaardering_id' => Opwaardering::sole()->id, 'idempotency_key' => self::SLEUTEL]);
    }

    /** The whole way: start, pay at Mollie, webhook, saldo in the app. */
    public function test_munten_kopen_van_begin_tot_eind(): void
    {
        $betaald = false;
        Http::fake([
            'api.mollie.com/v2/payments' => $this->betaling(),
            'api.mollie.com/v2/payments/tr_1' => function () use (&$betaald) {
                return Http::response(['id' => 'tr_1', 'status' => $betaald ? 'paid' : 'open', 'method' => 'ideal', 'amount' => ['currency' => 'EUR', 'value' => '22.00']]);
            },
        ]);
        $host = 'http://api.' . parse_url(config('app.url'), PHP_URL_HOST);
        $saldo = fn () => $this->getJson("{$host}/evenementen/{$this->evenement->id}")->assertOk()->json('saldo');

        $this->start(['munten' => 20])->assertOk();
        $this->assertSame(0, $saldo());

        // Back in the app without having paid: still nothing.
        $this->post('/webhooks/mollie', ['id' => 'tr_1'])->assertOk();
        $this->assertSame(0, $saldo());

        $betaald = true;
        $this->post('/webhooks/mollie', ['id' => 'tr_1'])->assertOk();
        $this->assertSame(20, $saldo());

        // Tapping the button again with the same key starts nothing new.
        $this->start(['munten' => 20])->assertOk()->assertJsonPath('opwaardering.status', 'paid');
        $this->assertSame(20, $saldo());
        $this->assertDatabaseCount('opwaarderingen', 1);
    }

    /** The app waits on this one; no webhook here at all. */
    public function test_status_opvragen_haalt_de_betaling_bij_mollie_op(): void
    {
        $status = 'open';
        Http::fake([
            'api.mollie.com/v2/payments' => $this->betaling(),
            'api.mollie.com/v2/payments/tr_1' => function () use (&$status) {
                return $status === 'storing' ? Http::response([], 500)
                    : Http::response(['id' => 'tr_1', 'status' => $status, 'method' => 'ideal', 'amount' => ['currency' => 'EUR', 'value' => '22.00']]);
            },
        ]);
        $id = $this->start(['munten' => 20])->json('opwaardering.id');
        $url = 'http://api.' . parse_url(config('app.url'), PHP_URL_HOST) . "/opwaarderingen/{$id}";

        $this->getJson($url)->assertOk()->assertJsonPath('opwaardering.status', 'open')->assertJsonPath('opwaardering.checkout_url', 'https://www.mollie.com/checkout/1');
        // Asked again right away: not another call to Mollie.
        $this->getJson($url)->assertOk();
        Http::assertSentCount(2);

        // Mollie down: still an answer.
        $status = 'storing';
        $this->travel(6)->seconds();
        $this->getJson($url)->assertOk()->assertJsonPath('opwaardering.status', 'open');

        $status = 'paid';
        $this->travel(6)->seconds();
        $this->getJson($url)->assertOk()->assertJsonPath('opwaardering.status', 'paid')->assertJsonPath('opwaardering.checkout_url', null);
        $this->assertDatabaseHas('munten', ['gebruiker_id' => $this->ik->id, 'hoeveelheid' => 20]);

        // Finished: Mollie isn't asked anymore, and nothing is added twice.
        $aantal = count(Http::recorded());
        $this->travel(6)->seconds();
        $this->getJson($url)->assertOk();
        Http::assertSentCount($aantal);
        $this->assertDatabaseCount('transacties', 1);

        // Only mine.
        Sanctum::actingAs($this->deelnemer());
        $this->getJson($url)->assertNotFound();
    }

    public function test_dev_opwaarderen_alleen_lokaal(): void
    {
        $host = 'http://api.' . parse_url(config('app.url'), PHP_URL_HOST);
        $url = "{$host}/evenementen/{$this->evenement->id}/dev-opwaarderen";
        $persoonlijk = ['munten' => 20, 'voor' => 'persoonlijk'];

        config(['lagapay.is_local' => false]);
        $this->postJson($url, $persoonlijk)->assertNotFound();
        $this->assertDatabaseCount('opwaarderingen', 0);

        // Also without a Mollie key.
        config(['lagapay.is_local' => true, 'services.mollie.key' => null]);
        $id = $this->postJson($url, $persoonlijk)->assertOk()->assertJsonPath('opwaardering.status', 'paid')->json('opwaardering.id');
        $this->getJson("{$host}/opwaarderingen/{$id}")->assertOk()->assertJsonPath('opwaardering.bedrag', '22.00');
        $this->getJson("{$host}/evenementen/{$this->evenement->id}")->assertJsonPath('saldo', 20);
        $this->assertDatabaseHas('transacties', ['opwaardering_id' => $id, 'type' => 'opwaardering', 'hoeveelheid' => 20]);

        $this->postJson($url, ['voor' => 'groep'] + $persoonlijk)->assertUnprocessable()->assertJsonValidationErrors('voor');
        $groep = Groep::factory()->create(['evenement_id' => $this->evenement->id]);
        $groep->gebruikers()->attach($this->ik->id);
        $this->postJson($url, ['voor' => 'groep'] + $persoonlijk)->assertOk()->assertJsonPath('opwaardering.voor', 'groep');
        $this->assertDatabaseHas('munten', ['groep_id' => $groep->id, 'hoeveelheid' => 20]);

        $this->postJson($url, ['munten' => 501] + $persoonlijk)->assertUnprocessable();
        $this->evenement->update(['open' => false]);
        $this->postJson($url, $persoonlijk)->assertForbidden();
        Http::assertNothingSent();
    }

    /** Waiting for one payment must not use up the attempts to start another. */
    public function test_wachten_telt_niet_mee_voor_starten(): void
    {
        Http::fake(['api.mollie.com/*' => $this->betaling()]);
        $id = $this->start()->json('opwaardering.id');
        $url = 'http://api.' . parse_url(config('app.url'), PHP_URL_HOST) . "/opwaarderingen/{$id}";

        for ($i = 0; $i < 40; $i++) {
            $this->getJson($url)->assertOk();
        }

        $this->start()->assertOk();
    }

    public function test_dubbel_klikken_geeft_dezelfde_betaling(): void
    {
        Http::fake(['api.mollie.com/*' => Http::sequence()->pushResponse($this->betaling())->pushResponse($this->betaling('2'))]);

        $eerste = $this->start()->assertOk()->json();
        $this->start()->assertOk()->assertExactJson($eerste);

        Http::assertSentCount(1);
        $this->assertDatabaseCount('opwaarderingen', 1);

        // A new purchase has a new key.
        $this->start(['idempotency_key' => '22222222-2222-4222-8222-222222222222'])->assertOk()->assertJsonPath('opwaardering.checkout_url', 'https://www.mollie.com/checkout/2');
    }

    public function test_dezelfde_sleutel_voor_iets_anders_wordt_geweigerd(): void
    {
        Http::fake(['api.mollie.com/*' => Http::sequence()->pushResponse($this->betaling())->pushResponse($this->betaling('2'))]);
        $groep = Groep::factory()->create(['evenement_id' => $this->evenement->id]);
        $groep->gebruikers()->attach($this->ik->id);

        $this->start(['munten' => 5])->assertOk();
        $this->start(['munten' => 6])->assertUnprocessable()->assertJsonValidationErrors('idempotency_key');
        $this->start(['munten' => 5, 'voor' => 'groep'])->assertUnprocessable()->assertJsonValidationErrors('idempotency_key');
        Http::assertSentCount(1);

        // Someone else's purchase is never mine, also not with the same key.
        Sanctum::actingAs($ander = $this->deelnemer($this->evenement));
        $this->start(['munten' => 6])->assertOk()->assertJsonPath('opwaardering.checkout_url', 'https://www.mollie.com/checkout/2');
        $this->assertDatabaseHas('opwaarderingen', ['gebruiker_id' => $ander->id, 'munten' => 6]);
    }

    public function test_na_een_timeout_gaat_dezelfde_opwaardering_verder(): void
    {
        Http::fake(['api.mollie.com/*' => Http::sequence()->pushFailedConnection()->pushFailedConnection()->pushFailedConnection()->pushResponse($this->betaling())]);

        $this->start()->assertServiceUnavailable();
        $this->assertDatabaseHas('opwaarderingen', ['status' => 'open', 'mollie_id' => null]);

        $this->start()->assertOk()->assertJsonPath('opwaardering.checkout_url', 'https://www.mollie.com/checkout/1');
        $this->assertDatabaseCount('opwaarderingen', 1);

        // Every attempt had the same key, so Mollie can't make two payments of it.
        $sleutels = Http::recorded()->map(fn (array $paar) => $paar[0]->header('Idempotency-Key')[0])->unique();
        $this->assertSame([$this->ik->id . '-' . self::SLEUTEL], $sleutels->values()->all());
    }

    public function test_korte_storing_bij_mollie_wordt_opgevangen(): void
    {
        Http::fake(['api.mollie.com/*' => Http::sequence()->push([], 500)->push([], 409)->pushResponse($this->betaling())]);

        $this->start()->assertOk();
        Http::assertSentCount(3);
    }

    public function test_mollie_weigert_de_betaling(): void
    {
        Http::fake(['api.mollie.com/*' => Http::response(['status' => 422, 'detail' => 'The amount is lower than the minimum'], 422)]);

        $this->start()->assertStatus(502);
        // Trying again makes no sense: once is enough, and it's over.
        Http::assertSentCount(1);
        $this->assertDatabaseHas('opwaarderingen', ['status' => 'failed', 'mollie_id' => null]);
        $this->start()->assertOk()->assertJsonPath('opwaardering.status', 'failed')->assertJsonPath('opwaardering.checkout_url', null);
    }

    public function test_voor_de_groep(): void
    {
        Http::fake(['api.mollie.com/*' => $this->betaling()]);

        $this->start(['voor' => 'groep'])->assertUnprocessable()->assertJsonValidationErrors('voor');

        $groep = Groep::factory()->create(['evenement_id' => $this->evenement->id]);
        $groep->gebruikers()->attach($this->ik->id);
        $this->start(['voor' => 'groep'])->assertOk();
        $this->assertDatabaseHas('opwaarderingen', ['groep_id' => $groep->id]);
    }

    public function test_wanneer_betalen_niet_kan(): void
    {
        $this->start(['munten' => 0])->assertUnprocessable()->assertJsonValidationErrors('munten');
        $this->start(['idempotency_key' => 'geen-uuid'])->assertUnprocessable()->assertJsonValidationErrors('idempotency_key');

        config(['services.mollie.key' => null]);
        $this->start()->assertForbidden()->assertJsonPath('message', 'Betalen is nog niet beschikbaar.');
        config(['services.mollie.key' => 'test_nep']);

        $this->evenement->update(['open' => false]);
        $this->start()->assertForbidden()->assertJsonPath('message', 'Dit evenement is gesloten.');

        Http::assertNothingSent();
        $this->assertDatabaseCount('opwaarderingen', 0);
    }

    private function start(array $gegevens = [])
    {
        $host = 'http://api.' . parse_url(config('app.url'), PHP_URL_HOST);

        return $this->postJson("{$host}/evenementen/{$this->evenement->id}/opwaarderingen", $gegevens + [
            'munten' => 5, 'voor' => 'persoonlijk', 'idempotency_key' => self::SLEUTEL,
        ]);
    }

    private function betaling(string $nummer = '1')
    {
        return Http::response(['id' => "tr_{$nummer}", 'status' => 'open', '_links' => ['checkout' => ['href' => "https://www.mollie.com/checkout/{$nummer}"]]], 201);
    }

    /** A deelnemer of $evenement (default: a new open evenement of 1.10 per munt). */
    private function deelnemer(?Evenement $evenement = null): Gebruiker
    {
        $this->evenement = $evenement ?? Evenement::factory()->create(['open' => true, 'heeft_tickets' => false, 'munt_prijs' => 1.10]);
        $gebruiker = Gebruiker::factory()->create();
        DB::table('gebruiker_evenement')->insert(['gebruiker_id' => $gebruiker->id, 'evenement_id' => $this->evenement->id, 'geblokkeerd' => false, 'created_at' => now(), 'updated_at' => now()]);

        return $gebruiker;
    }
}
