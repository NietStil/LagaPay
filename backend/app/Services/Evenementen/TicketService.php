<?php

namespace App\Services\Evenementen;

use App\Models\Evenement;
use App\Models\Ticket;
use App\Services\Mobiel\WachtrijService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

class TicketService {
    public function __construct(
        protected WachtrijService $wachtrij,
    ) {}

    public function addTicket($evenementId, array $data) {
        Evenement::findOrFail($evenementId);

        return Ticket::create([
            'evenement_id'  => $evenementId,
            'naam'          => $data['naam'],
            'prijs'         => $data['prijs'] ?? 0.00,
            'munten'        => $data['munten'] ?? null,
            'capaciteit'    => $data['capaciteit'] ?? null,
            'verkoop_start' => $data['verkoop_start'] ?? null,
            'max_per_bestelling' => $data['max_per_bestelling'] ?? Ticket::STANDAARD_MAX_PER_BESTELLING,
        ]);
    }

    /**
     * Sets how many of a ticket type of this evenement can be sold in total (null = onbeperkt), how many per bestelling,
     * and from when (null = straight away). Always possible, also while they're being sold, but never fewer in total than
     * there are sold or held for someone who is buying. Whoever is choosing already keeps the numbers they got.
     *
     * @throws \DomainException the capaciteit is lower than what's sold and held
     */
    public function wijzigVerkoop($evenementId, $ticketId, ?int $capaciteit, ?string $verkoopStart, int $maxPerBestelling): Ticket {
        return DB::transaction(function () use ($evenementId, $ticketId, $capaciteit, $verkoopStart, $maxPerBestelling) {
            $ticket = $this->vergrendeld($evenementId, $ticketId);
            $verkocht = $ticket->gebruikers()->count();
            $gereserveerd = $this->wachtrij->gereserveerd($ticket->id);

            if ($capaciteit !== null && $capaciteit < $verkocht + $gereserveerd) {
                throw new \DomainException("Er zijn er al {$verkocht} verkocht"
                    . ($gereserveerd > 0 ? " en {$gereserveerd} gereserveerd voor mensen die nu kopen" : '')
                    . '. Het maximum kan niet lager zijn.');
            }

            $ticket->update([
                'capaciteit'         => $capaciteit,
                'verkoop_start'      => $verkoopStart,
                'max_per_bestelling' => $maxPerBestelling,
            ]);

            return $ticket;
        }, attempts: 5);
    }

    /**
     * Only a ticket type of this evenement: the organisator is checked for the evenement, not for the ticket.
     *
     * @throws \DomainException tickets are sold, or held for someone who is buying: deleting the type would delete them
     */
    public function removeTicket($evenementId, $ticketId) {
        return DB::transaction(function () use ($evenementId, $ticketId) {
            $ticket = $this->vergrendeld($evenementId, $ticketId);

            if ($ticket->gebruikers()->exists()) {
                throw new \DomainException("Van {$ticket->naam} zijn al tickets verkocht, dus je kunt het niet verwijderen.");
            }
            if ($this->wachtrij->gereserveerd($ticket->id) > 0) {
                throw new \DomainException("Iemand is nu tickets aan het kopen, dus je kunt {$ticket->naam} niet verwijderen. Probeer het later opnieuw.");
            }

            return $ticket->delete();
        }, attempts: 5);
    }

    /** Same lock as the wachtrij and buying: nothing is sold or held between counting and saving. */
    private function vergrendeld($evenementId, $ticketId): Ticket {
        return $this->wachtrij->vergrendel((int) $evenementId)->get((int) $ticketId)
            ?? throw (new ModelNotFoundException())->setModel(Ticket::class, $ticketId);
    }
}
