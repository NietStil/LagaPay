<?php

namespace Tests\Parallel;

use App\Models\Opwaardering;
use App\Services\Betalen\BetaalControleService;
use App\Services\Betalen\BetalingVerwerker;
use App\Services\Betalen\OpwaardeerService;
use App\Services\Mobiel\PortemonneeService;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\TestWith;

/** Buying munten while everything happens at once. Mollie is faked. */
class OpwaarderenTegelijkTest extends ParallelTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config(['services.mollie.key' => 'test_nep']);
        Http::preventStrayRequests();
    }

    public function test_dubbel_klikken_op_hetzelfde_moment(): void
    {
        $evenement = $this->evenement();
        $ik = $this->deelnemer($evenement);
        $sleutel = (string) Str::uuid();
        // Like Mollie: the same Idempotency-Key gives the same payment.
        Http::fake(function ($request) {
            $id = 'tr_' . md5($request->header('Idempotency-Key')[0]);

            return Http::response(['id' => $id, '_links' => ['checkout' => ['href' => "https://mollie.test/{$id}"]]], 201);
        });

        $resultaat = $this->tegelijk(array_fill(0, 10, fn () => app(OpwaardeerService::class)->start($ik, $evenement, 10, 'persoonlijk', $sleutel)->checkout_url));

        $this->assertSame([], $resultaat['fouten']);
        $this->assertCount(1, array_unique($resultaat['gelukt']), 'Elke klik hoort dezelfde betaalpagina te krijgen.');
        $this->assertDatabaseCount('opwaarderingen', 1);
        $this->assertSame($resultaat['gelukt'][0], Opwaardering::sole()->checkout_url);
    }

    /** With and without MariaDB's own safety net: our lock has to be enough. */
    #[TestWith([true])]
    #[TestWith([false])]
    public function test_dezelfde_webhook_tien_keer_tegelijk(bool $vangnet): void
    {
        $evenement = $this->evenement();
        $ik = $this->deelnemer($evenement);
        $this->opwaardering($ik, $evenement, 'tr_1');
        $this->mollieZegt('paid');

        $resultaat = $this->tegelijk(array_fill(0, 10, fn () => app(BetalingVerwerker::class)->verwerk('tr_1')), $vangnet);

        $this->assertSame([], $resultaat['fouten']);
        $this->assertDatabaseCount('transacties', 1);
        $this->assertSaldo(10, $ik, $evenement);
    }

    public function test_webhook_en_geplande_controle_tegelijk(): void
    {
        $evenement = $this->evenement();
        $ik = $this->deelnemer($evenement);
        $this->opwaardering($ik, $evenement, 'tr_1');
        $this->mollieZegt('paid');

        $resultaat = $this->tegelijk([
            ...array_fill(0, 4, fn () => app(BetalingVerwerker::class)->verwerk('tr_1')),
            ...array_fill(0, 4, fn () => app(BetaalControleService::class)->controleerOpenstaande()),
        ]);

        $this->assertSame([], $resultaat['fouten']);
        $this->assertDatabaseCount('transacties', 1);
        $this->assertSaldo(10, $ik, $evenement);
    }

    public function test_betaald_en_mislukt_tegelijk_is_nooit_half(): void
    {
        $evenement = $this->evenement();
        $ik = $this->deelnemer($evenement);
        $opwaardering = $this->opwaardering($ik, $evenement, 'tr_1');
        $verwerk = fn (string $status) => function () use ($status) {
            $this->mollieZegt($status);
            app(BetalingVerwerker::class)->verwerk('tr_1');
        };

        $resultaat = $this->tegelijk([...array_fill(0, 5, $verwerk('paid')), ...array_fill(0, 5, $verwerk('failed'))]);

        // Whoever is first wins; the status and the munten always agree.
        $this->assertSame([], $resultaat['fouten']);
        $betaald = $opwaardering->refresh()->status->value === 'paid';
        $this->assertDatabaseCount('transacties', $betaald ? 1 : 0);
        $this->assertSame($betaald, $opwaardering->bijgeschreven_op !== null);
    }

    public function test_verschillende_betalingen_op_een_nieuwe_wallet(): void
    {
        $evenement = $this->evenement();
        $ik = $this->deelnemer($evenement);
        $ids = ['tr_1', 'tr_2', 'tr_3', 'tr_4', 'tr_5', 'tr_6', 'tr_7', 'tr_8'];
        foreach ($ids as $id) {
            $this->opwaardering($ik, $evenement, $id);
        }
        $this->mollieZegt('paid');

        $resultaat = $this->tegelijk(array_map(fn (string $id) => fn () => app(BetalingVerwerker::class)->verwerk($id), $ids));

        $this->assertSame([], $resultaat['fouten']);
        $this->assertSaldo(80, $ik, $evenement);
    }

    public function test_opwaarderen_en_uitgeven_tegelijk(): void
    {
        $evenement = $this->evenement();
        $ik = $this->deelnemer($evenement, munten: 50);
        $this->opwaardering($ik, $evenement, 'tr_1');
        $this->mollieZegt('paid');

        $resultaat = $this->tegelijk([
            fn () => app(BetalingVerwerker::class)->verwerk('tr_1'),
            ...array_fill(0, 9, fn () => app(PortemonneeService::class)->boek($ik, $evenement, null, 'uitgave', 4)->id),
        ]);

        $this->assertSame([], $resultaat['fouten']);
        $this->assertSaldo(50 + 10 - 9 * 4, $ik, $evenement);
    }
}
