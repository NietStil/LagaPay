<?php

namespace Tests\Parallel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Ticket;
use App\Services\Evenementen\TicketService;
use App\Services\Mobiel\BetaalService;

/** Buying tickets while the organisator lowers the maximum: never more sold than the maximum that was saved. */
class TicketsTegelijkTest extends ParallelTestCase
{
    public function test_maximum_verlagen_terwijl_er_gekocht_wordt(): void
    {
        config(['lagapay.is_local' => true]);

        foreach (range(1, 5) as $ronde) {
            $evenement = Evenement::factory()->create(['open' => true]);
            $ticket = Ticket::factory()->create(['evenement_id' => $evenement->id, 'capaciteit' => 6]);
            $evenement->refresh();
            $kopers = Gebruiker::factory()->count(6)->create();

            $jobs = $kopers->map(fn (Gebruiker $koper) => fn () => app(BetaalService::class)->koopTickets($koper, $evenement, [$ticket->id => ['aantal' => 1]]))->all();
            array_splice($jobs, 3, 0, [fn () => app(TicketService::class)->wijzigVerkoop($evenement->id, $ticket->id, 3, null)->capaciteit]);
            $resultaat = $this->tegelijk($jobs, vangnet: false);

            $verkocht = $ticket->gebruikers()->count();
            $this->assertLessThanOrEqual($ticket->fresh()->capaciteit, $verkocht);
            // The only reasons to fail: uitverkocht, or more sold already than the new maximum.
            foreach ($resultaat['fouten'] as $fout) {
                $this->assertMatchesRegularExpression('/uitverkocht|Het maximum kan niet lager zijn/', $fout);
            }
            $this->assertGreaterThanOrEqual(3, $verkocht);
        }
    }
}
