<?php

namespace App\Services\Mobiel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\GekochtTicket;
use App\Models\Ticket;
use App\Services\Mobiel\Exceptions\TicketsUitverkocht;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * Tickets kopen WITHOUT a real payment (test betaling), until that goes through Mollie too: booked straight away.
 * Only works while config('lagapay.is_local') is on.
 */
class BetaalService {
    /**
     * Buys several tickets in one go. $bestelling is [ticket id => ['aantal' => n]]. Every ticket is its own row with
     * its own QR code (a link to give it to a friend is made when the holder shares it). The included munten go to the holder when
     * the ticket is scanned, so nothing is credited here.
     *
     * A ticket type with a capaciteit sells at most that many (counted under a lock, so two buyers can't both get
     * the last ones).
     *
     * @throws \DomainException test betalingen off, evenement gesloten, ended or without tickets, ticket sales not started yet
     * @throws TicketsUitverkocht more tickets asked than are left of a type
     * @throws ModelNotFoundException a ticket that isn't of this evenement
     */
    public function koopTickets(Gebruiker $gebruiker, Evenement $evenement, array $bestelling): void {
        $this->testBetalingenAan();

        if (! $evenement->open) {
            throw new \DomainException('Dit evenement is gesloten.');
        }
        if (! $evenement->heeft_tickets) {
            throw new \DomainException('Dit evenement heeft geen tickets.');
        }
        if ($evenement->ticketverkoopAfgelopen()) {
            throw new \DomainException('De ticketverkoop is afgelopen.');
        }

        $tickets = Ticket::where('evenement_id', $evenement->id)->whereIn('id', array_keys($bestelling))->get()->keyBy('id');

        if ($tickets->count() !== count($bestelling)) {
            throw (new ModelNotFoundException())->setModel(Ticket::class);
        }

        DB::transaction(function () use ($gebruiker, $evenement, $bestelling, $tickets) {
            // Lock the ticket types (in id order, so concurrent orders can't deadlock) before counting what's left.
            $vergrendeld = Ticket::whereIn('id', array_keys($bestelling))->orderBy('id')->lockForUpdate()->get();

            foreach ($vergrendeld as $ticket) {
                if (! $ticket->verkoopGestart()) {
                    throw new \DomainException("De verkoop van {$ticket->naam} start op {$ticket->verkoop_start->format('d-m-Y \\o\\m H:i')}.");
                }

                $over = $ticket->beschikbaar();

                if ($over !== null && $bestelling[$ticket->id]['aantal'] > $over) {
                    throw TicketsUitverkocht::voor($ticket->naam, $over);
                }
            }

            foreach ($bestelling as $ticketId => $regel) {
                for ($i = 0; $i < $regel['aantal']; $i++) {
                    GekochtTicket::create([
                        'gebruiker_id' => $gebruiker->id,
                        'ticket_id'    => $tickets[$ticketId]->id,
                        'gekocht_door' => $gebruiker->id,
                        'code'         => GekochtTicket::nieuweCode(),
                        // No link for a friend yet: the holder makes one when giving it away (TicketOverdrachtService::deelLink()).
                    ]);
                }
            }

            // The included munten are credited when each ticket is scanned (TicketMuntenService), not now.
        });
    }

    protected function testBetalingenAan(): void {
        if (! config('lagapay.is_local')) {
            throw new \DomainException('Betalen is nog niet beschikbaar.');
        }
    }
}
