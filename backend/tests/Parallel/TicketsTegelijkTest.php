<?php

namespace Tests\Parallel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Ticket;
use App\Models\TicketReservering;
use App\Models\WachtrijPlek;
use App\Services\Evenementen\TicketService;
use App\Services\Mobiel\BetaalService;
use App\Services\Mobiel\WachtrijService;

/** Buying tickets through the wachtrij, all at the same moment: never more sold and held than there are. */
class TicketsTegelijkTest extends ParallelTestCase
{
    public function test_iedereen_sluit_tegelijk_aan(): void
    {
        config(['lagapay.is_local' => true]);

        foreach (range(1, 3) as $ronde) {
            [$evenement, $een, $twee] = $this->verkoop(20, 100);
            $mensen = Gebruiker::factory()->count(12)->create();

            $resultaat = $this->tegelijk($mensen->map(fn (Gebruiker $ik) => fn () => app(WachtrijService::class)->sluitAan($ik, $evenement)['status'])->all(), vangnet: $ronde % 2 === 0);
            $this->assertSame([], $resultaat['fouten']);
            // Everyone asks once more, like the app does every few seconds.
            $mensen->each(fn (Gebruiker $ik) => app(WachtrijService::class)->status($ik, $evenement));

            $this->assertSame(4, WachtrijPlek::where('evenement_id', $evenement->id)->whereNotNull('kiest_tot')->count());
            $this->assertSame(20, (int) TicketReservering::where('ticket_id', $een->id)->sum('aantal'));
            $this->assertSame(40, (int) TicketReservering::where('ticket_id', $twee->id)->sum('aantal'));
        }
    }

    public function test_iedereen_koopt_zoveel_mogelijk_tot_het_op_is(): void
    {
        // Shared between the processes, like on a server.
        config(['lagapay.is_local' => true, 'cache.default' => 'database']);
        [$evenement, $een, $twee] = $this->verkoop(23, 40);
        $mensen = Gebruiker::factory()->count(12)->create();

        // Everyone keeps asking for their turn and then buys all they can, also twice at once.
        $resultaat = $this->tegelijk($mensen->map(fn (Gebruiker $ik) => function () use ($ik, $evenement) {
            $wachtrij = app(WachtrijService::class);
            $mijn = $wachtrij->sluitAan($ik, $evenement);
            $einde = microtime(true) + 15;

            while ($mijn !== null && $mijn['status'] === 'wacht' && microtime(true) < $einde) {
                usleep(50_000);
                $mijn = $wachtrij->status($ik, $evenement);
            }
            if ($mijn === null) {
                return 0;
            }
            app(BetaalService::class)->koopTickets($ik, $evenement, collect($mijn['tickets'])->mapWithKeys(fn (array $t) => [$t['id'] => ['aantal' => $t['max']]])->all());

            return array_sum(array_column($mijn['tickets'], 'max'));
        })->all(), vangnet: false);

        // Whoever comes too late can only be told that everything is gone.
        foreach ($resultaat['fouten'] as $fout) {
            $this->assertStringContainsString('Alle tickets zijn uitverkocht', $fout);
        }
        $this->assertSame([23, 40], [$een->gebruikers()->count(), $twee->gebruikers()->count()]);
        $this->assertSame(63, array_sum($resultaat['gelukt']));
        $this->assertSame(0, TicketReservering::count());
    }

    public function test_dezelfde_beurt_twee_keer_gebruiken(): void
    {
        config(['lagapay.is_local' => true]);
        [$evenement, $een] = $this->verkoop(20, 100);
        $ik = Gebruiker::factory()->create();
        app(WachtrijService::class)->sluitAan($ik, $evenement);

        $koop = fn () => app(BetaalService::class)->koopTickets($ik, $evenement, [$een->id => ['aantal' => 5]]);
        $resultaat = $this->tegelijk([$koop, $koop, $koop], vangnet: false);

        $this->assertCount(1, $resultaat['gelukt']);
        $this->assertSame(5, $een->gebruikers()->count());
    }

    public function test_maximum_verlagen_terwijl_er_gekocht_wordt(): void
    {
        config(['lagapay.is_local' => true]);

        foreach (range(1, 5) as $ronde) {
            [$evenement, $een] = $this->verkoop(20, 100);
            $kopers = Gebruiker::factory()->count(6)->create();

            $jobs = $kopers->map(fn (Gebruiker $koper) => function () use ($koper, $evenement, $een) {
                if (app(WachtrijService::class)->sluitAan($koper, $evenement)['status'] === 'kiest') {
                    app(BetaalService::class)->koopTickets($koper, $evenement, [$een->id => ['aantal' => 1]]);
                }
            })->all();
            array_splice($jobs, 3, 0, [fn () => app(TicketService::class)->wijzigVerkoop($evenement->id, $een->id, 6, null, 5)->capaciteit]);
            $resultaat = $this->tegelijk($jobs, vangnet: false);

            $bezet = $een->gebruikers()->count() + app(WachtrijService::class)->gereserveerd($een->id);
            $this->assertLessThanOrEqual($een->fresh()->capaciteit, $bezet);
            foreach ($resultaat['fouten'] as $fout) {
                $this->assertStringContainsString('Het maximum kan niet lager zijn', $fout);
            }
            $this->assertGreaterThanOrEqual(1, $een->gebruikers()->count());
        }
    }

    /** @return array{0: Evenement, 1: Ticket, 2: Ticket} at most 5 of the first and 10 of the second per bestelling */
    private function verkoop(int $een, int $twee): array
    {
        $evenement = Evenement::factory()->create(['open' => true]);
        $tickets = [
            Ticket::factory()->create(['evenement_id' => $evenement->id, 'capaciteit' => $een, 'max_per_bestelling' => 5]),
            Ticket::factory()->create(['evenement_id' => $evenement->id, 'capaciteit' => $twee, 'max_per_bestelling' => 10]),
        ];

        return [$evenement->refresh(), ...$tickets];
    }
}
