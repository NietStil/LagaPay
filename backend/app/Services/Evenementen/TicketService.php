<?php

namespace App\Services\Evenementen;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Ticket;
use Illuminate\Support\Facades\DB;

class TicketService {
    public function addTicket($evenementId, array $data) {
        Evenement::findOrFail($evenementId);

        return Ticket::create([
            'evenement_id'  => $evenementId,
            'naam'          => $data['naam'],
            'prijs'         => $data['prijs'] ?? 0.00,
            'munten'        => $data['munten'] ?? null,
            'capaciteit'    => $data['capaciteit'] ?? null,
            'verkoop_start' => $data['verkoop_start'] ?? null,
        ]);
    }

    /**
     * Sets how many of a ticket type of this evenement can be sold in total (null = onbeperkt) and from when (null =
     * straight away). Always possible, also while they're being sold, but never fewer than there are sold already.
     *
     * @throws \DomainException the capaciteit is lower than what's sold
     */
    public function wijzigVerkoop($evenementId, $ticketId, ?int $capaciteit, ?string $verkoopStart): Ticket {
        return DB::transaction(function () use ($evenementId, $ticketId, $capaciteit, $verkoopStart) {
            // Same lock as buying (BetaalService): nobody buys one between counting and saving.
            $ticket = Ticket::where('evenement_id', $evenementId)->lockForUpdate()->findOrFail($ticketId);
            $verkocht = $ticket->gebruikers()->count();

            if ($capaciteit !== null && $capaciteit < $verkocht) {
                throw new \DomainException("Er zijn er al {$verkocht} verkocht. Het maximum kan niet lager zijn.");
            }

            $ticket->update(['capaciteit' => $capaciteit, 'verkoop_start' => $verkoopStart]);

            return $ticket;
        });
    }

    public function koopTicket($ticketId, $gebruikerId) {
        DB::transaction(function () use ($ticketId, $gebruikerId) {
            $ticket = Ticket::findOrFail($ticketId);

            app(DeelnemersService::class)->deelnemerToevoegen($ticket->evenement_id, $gebruikerId);

            Gebruiker::findOrFail($gebruikerId)->tickets()->syncWithoutDetaching([$ticket->id]);
        });
    }

    /** Only a ticket type of this evenement: the organisator is checked for the evenement, not for the ticket. */
    public function removeTicket($evenementId, $ticketId) {
        $ticket = Ticket::where('evenement_id', $evenementId)->findOrFail($ticketId);
        return $ticket->delete();
    }
}
