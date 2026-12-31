<?php

namespace App\Services\Mobiel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\GekochtTicket;
use App\Models\Ticket;
use App\Services\Mobiel\Exceptions\BestellingGeweigerd;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * Tickets kopen WITHOUT a real payment (test betaling), until that goes through Mollie too: booked straight away.
 * Only works while config('lagapay.is_local') is on.
 */
class BetaalService {
    public function __construct(
        protected WachtrijService $wachtrij,
    ) {}

    /**
     * Buys several tickets in one go. $bestelling is [ticket id => ['aantal' => n]]. Every ticket is its own row with
     * its own QR code (a link to give it to a friend is made when the holder shares it). The included munten go to the holder when
     * the ticket is scanned, so nothing is credited here.
     *
     * Only when it's my turn in the wachtrij, and at most the tickets held for me there: those are never sold to someone
     * else. Afterwards my turn is over and what I didn't buy is free again.
     *
     * @throws \DomainException nothing for sale (WachtrijService::controleerVerkoop)
     * @throws BestellingGeweigerd not my turn (any more), or more than is held for me
     * @throws ModelNotFoundException a ticket that isn't of this evenement
     */
    public function koopTickets(Gebruiker $gebruiker, Evenement $evenement, array $bestelling): void {
        $this->wachtrij->controleerVerkoop($evenement);

        DB::transaction(function () use ($gebruiker, $evenement, $bestelling) {
            $tickets = $this->wachtrij->vergrendel($evenement->id);

            if (array_diff(array_keys($bestelling), $tickets->keys()->all()) !== []) {
                throw (new ModelNotFoundException())->setModel(Ticket::class);
            }

            $plek = $this->wachtrij->beurt($gebruiker, $evenement) ?? throw BestellingGeweigerd::nietAanDeBeurt();
            $max = $plek->reserveringen->pluck('aantal', 'ticket_id');

            foreach ($bestelling as $ticketId => $regel) {
                if ($regel['aantal'] > ($max[$ticketId] ?? 0)) {
                    throw BestellingGeweigerd::teVeel($tickets[$ticketId]->naam, $max[$ticketId] ?? 0);
                }
            }

            foreach ($bestelling as $ticketId => $regel) {
                for ($i = 0; $i < $regel['aantal']; $i++) {
                    GekochtTicket::create([
                        'gebruiker_id' => $gebruiker->id,
                        'ticket_id'    => $ticketId,
                        'gekocht_door' => $gebruiker->id,
                        'code'         => GekochtTicket::nieuweCode(),
                        // No link for a friend yet: the holder makes one when giving it away (TicketOverdrachtService::deelLink()).
                    ]);
                }
            }

            // The included munten are credited when each ticket is scanned (TicketMuntenService), not now.
            $plek->delete();
        }, attempts: 5);
    }
}
