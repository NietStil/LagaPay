<?php

namespace Tests\Feature;

use App\Enums\OpwaarderingStatus;
use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Munt;
use App\Models\Opwaardering;
use App\Services\Mobiel\PortemonneeService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Sleep;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Mollie's webhook and the scheduled checks (Mollie is faked). Run like MobielApiTest (sqlite or a test database). */
class MollieWebhookTest extends TestCase
{
    use RefreshDatabase;

    /** What Mollie answers about a payment, by id. */
    private array $betalingen = [];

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

        config(['services.mollie.key' => 'test_nep']);
        Sleep::fake();
        Log::spy();
        Http::preventStrayRequests();
        Http::fake(['api.mollie.com/v2/payments/*' => fn ($request) => isset($this->betalingen[$id = basename($request->url())])
            ? Http::response($this->betalingen[$id])
            : Http::response(['status' => 404, 'detail' => 'No payment exists'], 404)]);
    }

    public function test_betaald_schrijft_de_munten_een_keer_bij(): void
    {
        $opwaardering = $this->opwaardering();
        $this->mollieZegt($opwaardering, 'paid');

        $this->webhook('tr_1')->assertOk();
        $this->webhook('tr_1')->assertOk();

        $this->assertSaldo($opwaardering, 20);
        $this->assertDatabaseCount('transacties', 1);
        $this->assertDatabaseHas('transacties', ['opwaardering_id' => $opwaardering->id, 'type' => 'opwaardering', 'hoeveelheid' => 20]);
        $opwaardering->refresh();
        $this->assertSame(OpwaarderingStatus::Paid, $opwaardering->status);
        $this->assertSame('ideal', $opwaardering->method);
        $this->assertNotNull($opwaardering->bijgeschreven_op);
        Log::shouldNotHaveReceived('critical');
    }

    public function test_voor_de_groep_en_ook_als_het_evenement_intussen_dicht_is(): void
    {
        $evenement = Evenement::factory()->create(['open' => false]);
        $groep = Groep::factory()->create(['evenement_id' => $evenement->id]);
        $this->mollieZegt($this->opwaardering(['evenement_id' => $evenement->id, 'groep_id' => $groep->id]), 'paid');

        $this->webhook('tr_1')->assertOk();

        $this->assertDatabaseHas('munten', ['groep_id' => $groep->id, 'gebruiker_id' => null, 'hoeveelheid' => 20]);
        $this->assertDatabaseCount('munten', 1);
    }

    #[DataProvider('mislukt')]
    public function test_niet_betaald_geeft_geen_munten(string $status): void
    {
        $opwaardering = $this->opwaardering();
        $this->mollieZegt($opwaardering, $status);

        $this->webhook('tr_1')->assertOk();

        $this->assertSame($status, $opwaardering->refresh()->status->value);
        $this->assertNull($opwaardering->bijgeschreven_op);
        $this->assertDatabaseCount('munten', 0);
        $this->assertDatabaseCount('transacties', 0);
    }

    public static function mislukt(): array
    {
        return [['failed'], ['canceled'], ['expired'], ['pending']];
    }

    public function test_van_pending_naar_betaald_en_daarna_nooit_meer_terug(): void
    {
        $opwaardering = $this->opwaardering();

        foreach (['pending', 'paid', 'failed', 'open'] as $status) {
            $this->mollieZegt($opwaardering, $status);
            $this->webhook('tr_1')->assertOk();
        }

        $this->assertSame(OpwaarderingStatus::Paid, $opwaardering->refresh()->status);
        $this->assertSaldo($opwaardering, 20);
    }

    public function test_betaald_na_mislukt_wordt_gemeld(): void
    {
        $opwaardering = $this->opwaardering(['status' => 'failed']);
        $this->mollieZegt($opwaardering, 'paid');

        $this->webhook('tr_1')->assertOk();

        $this->assertDatabaseCount('munten', 0);
        Log::shouldHaveReceived('log')->once()->withArgs(fn (string $niveau) => $niveau === 'critical');
    }

    public function test_onbekende_of_verzonnen_ids_doen_niets(): void
    {
        $this->opwaardering();

        // Not an id at all: Mollie isn't even asked.
        foreach ([null, '', 'x', 'tr_1/../../refunds', ['tr_1']] as $id) {
            $this->webhook($id)->assertOk();
        }
        Http::assertNothingSent();

        // Mollie doesn't know it.
        $this->webhook('tr_verzonnen')->assertOk();
        // Mollie says it's still open: calling the webhook yourself gives no munten.
        $this->mollieZegt(Opwaardering::sole(), 'open');
        $this->webhook('tr_1')->assertOk();

        $this->assertDatabaseCount('munten', 0);
        $this->assertSame(OpwaarderingStatus::Open, Opwaardering::sole()->status);
    }

    public function test_verkeerd_bedrag_geeft_geen_munten(): void
    {
        $opwaardering = $this->opwaardering();
        $this->mollieZegt($opwaardering, 'paid', ['amount' => ['currency' => 'EUR', 'value' => '0.01']]);

        $this->webhook('tr_1')->assertOk();

        $this->assertDatabaseCount('munten', 0);
        Log::shouldHaveReceived('critical')->once();
    }

    public function test_mollie_onbereikbaar_vraagt_om_een_nieuwe_poging(): void
    {
        $opwaardering = $this->opwaardering();
        Http::swap(new \Illuminate\Http\Client\Factory());
        Http::fake(['api.mollie.com/*' => Http::sequence()->pushFailedConnection()->push([], 500)
            ->push(['id' => 'tr_1', 'status' => 'paid', 'method' => 'ideal', 'amount' => ['currency' => 'EUR', 'value' => $opwaardering->amount]])]);

        $this->webhook('tr_1')->assertServiceUnavailable();
        $this->assertDatabaseCount('munten', 0);

        $this->webhook('tr_1')->assertOk();
        $this->assertSaldo($opwaardering, 20);
    }

    public function test_crash_halverwege_draait_alles_terug(): void
    {
        $opwaardering = $this->opwaardering();
        $this->mollieZegt($opwaardering, 'paid');

        // Crashes after the munten were booked, before everything is saved.
        Opwaardering::updating(function (Opwaardering $rij) {
            if ($rij->isDirty('bijgeschreven_op') && ! app()->bound('hersteld')) {
                throw new \RuntimeException('stroom eraf');
            }
        });

        $this->webhook('tr_1')->assertServerError();
        $this->assertSame(OpwaarderingStatus::Open, $opwaardering->refresh()->status);
        $this->assertDatabaseCount('transacties', 0);
        $this->assertDatabaseCount('munten', 0);

        app()->instance('hersteld', true);
        $this->webhook('tr_1')->assertOk();
        $this->assertSaldo($opwaardering, 20);
    }

    public function test_betaling_waarvan_de_mollie_id_niet_is_opgeslagen(): void
    {
        $opwaardering = $this->opwaardering(['mollie_id' => null]);

        // From an older database: the same id, but another purchase.
        $this->mollieZegt($opwaardering, 'paid', ['metadata' => ['opwaardering_id' => $opwaardering->id, 'idempotency_key' => (string) Str::uuid()]]);
        $this->webhook('tr_1')->assertOk();
        $this->assertDatabaseCount('munten', 0);
        Log::shouldHaveReceived('critical')->once();

        $this->mollieZegt($opwaardering, 'paid');
        $this->webhook('tr_1')->assertOk();
        $this->assertSaldo($opwaardering, 20);
        $this->assertSame('tr_1', $opwaardering->refresh()->mollie_id);
    }

    public function test_terugbetaling_wordt_gemeld(): void
    {
        $opwaardering = $this->opwaardering();
        $this->mollieZegt($opwaardering, 'paid');
        $this->webhook('tr_1')->assertOk();

        $this->mollieZegt($opwaardering, 'paid', ['amountChargedBack' => ['currency' => 'EUR', 'value' => '22.00']]);
        $this->webhook('tr_1')->assertOk();

        Log::shouldHaveReceived('critical')->once()->withArgs(fn ($melding, $context) => $context['bedrag'] === 22.0);
        $this->assertSaldo($opwaardering, 20);
    }

    public function test_controle_vindt_betalingen_zonder_webhook(): void
    {
        $betaald = $this->opwaardering(['mollie_id' => 'tr_1', 'created_at' => now()->subMinutes(10)]);
        $kapot = $this->opwaardering(['mollie_id' => 'tr_2', 'created_at' => now()->subMinutes(9)]);
        $verlopen = $this->opwaardering(['mollie_id' => 'tr_3', 'status' => 'pending', 'created_at' => now()->subMinutes(8)]);
        $net = $this->opwaardering(['mollie_id' => 'tr_4']);
        $nooitGestart = $this->opwaardering(['mollie_id' => null, 'created_at' => now()->subHours(2)]);
        $this->mollieZegt($betaald, 'paid');
        $this->mollieZegt($verlopen, 'expired');
        $this->mollieZegt($net, 'paid');

        $this->artisan('betalingen:controleren')->assertSuccessful();
        $this->artisan('betalingen:controleren')->assertSuccessful();

        $this->assertSaldo($betaald, 20);
        $this->assertDatabaseCount('transacties', 1);
        $this->assertSame(
            ['paid', 'open', 'expired', 'open', 'expired'],
            array_map(fn (Opwaardering $o) => $o->refresh()->status->value, [$betaald, $kapot, $verlopen, $net, $nooitGestart]),
        );
    }

    public function test_controle_van_de_saldi(): void
    {
        $lisa = Gebruiker::factory()->create();
        [$open, $dicht] = [Evenement::factory()->create(['open' => true]), Evenement::factory()->create(['open' => false])];
        foreach ([$open, $dicht] as $evenement) {
            app(PortemonneeService::class)->boek($lisa, $evenement, null, 'opwaardering', 10);
        }
        $this->artisan('munten:controleren')->assertSuccessful();

        Munt::query()->update(['hoeveelheid' => 99]);
        $this->artisan('munten:controleren')->assertFailed();
        // Only the open evenement.
        Log::shouldHaveReceived('critical')->once()->withArgs(fn ($melding, $context) => $context['evenement_id'] === $open->id);
    }

    private function opwaardering(array $gegevens = []): Opwaardering
    {
        return Opwaardering::factory()->create($gegevens + [
            'idempotency_key' => (string) Str::uuid(), 'mollie_id' => 'tr_1', 'status' => 'open', 'munten' => 20, 'amount' => '22.00', 'method' => null,
        ]);
    }

    private function mollieZegt(Opwaardering $opwaardering, string $status, array $extra = []): void
    {
        $id = $opwaardering->mollie_id ?? 'tr_1';
        $this->betalingen[$id] = $extra + [
            'id' => $id, 'status' => $status, 'method' => 'ideal', 'amount' => ['currency' => 'EUR', 'value' => '22.00'],
            'metadata' => ['opwaardering_id' => $opwaardering->id, 'idempotency_key' => $opwaardering->idempotency_key],
        ];
    }

    /** On a host that isn't ours, like a tunnel. */
    private function webhook(mixed $id)
    {
        return $this->post('https://iets.ngrok.app/webhooks/mollie', ['id' => $id]);
    }

    private function assertSaldo(Opwaardering $opwaardering, int $saldo): void
    {
        $this->assertDatabaseHas('munten', ['gebruiker_id' => $opwaardering->gebruiker_id, 'evenement_id' => $opwaardering->evenement_id, 'hoeveelheid' => $saldo]);
    }
}
