<?php

namespace App\Services\Mobiel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Services\Evenementen\EvenementService;
use App\Services\Mobiel\Exceptions\DeelnameGeweigerd;
use Illuminate\Support\Facades\DB;

/**
 * Who may become deelnemer of an evenement. Without tickets: anyone with the link while the evenement is open,
 * from its start_datum on.
 * With tickets: only once one of my tickets was scanned at the entrance (TicketScanService then makes me a
 * deelnemer right away). Until then, opening the link shows the tickets and is remembered in bekeken_evenementen
 * ("Recent bekeken" on the Tickets tab).
 */
class DeelnameService {
    public function __construct(
        protected Weergave $weergave,
        protected EvenementService $evenementService,
        protected TicketMuntenService $ticketMunten,
    ) {}

    /**
     * Opening an evenement link: the evenement and my deelname status. Doesn't make me a deelnemer.
     *
     * @throws \Illuminate\Database\Eloquent\ModelNotFoundException unknown code
     * @throws DeelnameGeweigerd gesloten, geblokkeerd or (without tickets) not started, and I'm not a deelnemer
     */
    public function bekijk(Gebruiker $gebruiker, string $code): array {
        $evenement = Evenement::metCode($code)->firstOrFail();
        $feiten = $this->feiten($gebruiker->id, $evenement);

        // A deelnemer may still open a gesloten evenement (e.g. to terugstorten); others get the join answer.
        if (! $feiten['is_deelnemer']) {
            $reden = $this->reden($evenement, $feiten);
            // The other redenen are solved on the tickets screen, which the app opens then.
            if (in_array($reden, [DeelnameGeweigerd::GESLOTEN, DeelnameGeweigerd::GEBLOKKEERD, DeelnameGeweigerd::NIET_GESTART], true)) {
                throw $this->geweigerd($reden, $evenement);
            }
            $this->onthoudBekeken($gebruiker->id, $evenement->id);
        }

        return [
            'evenement' => $this->weergave->evenementBasis($evenement),
            'deelname'  => $this->status($evenement, $feiten),
        ];
    }

    /**
     * Makes me a deelnemer (nothing to do when I already am one) and credits the munten included with my tickets.
     *
     * @throws DeelnameGeweigerd
     */
    public function deelnemen(Gebruiker $gebruiker, Evenement $evenement): void {
        if (! $this->controleer($gebruiker, $evenement)) {
            $this->evenementService->joinByCode($evenement->code, $gebruiker->id);
        }

        $this->ticketMunten->uitkeren($gebruiker, $evenement);
    }

    /**
     * Checks that I am, or may become, a deelnemer. Returns true when I already am one. When a ticket is
     * missing or wasn't scanned yet, the view is remembered so the app can show the tickets.
     *
     * @throws DeelnameGeweigerd
     */
    public function controleer(Gebruiker $gebruiker, Evenement $evenement): bool {
        $feiten = $this->feiten($gebruiker->id, $evenement);

        if ($feiten['is_deelnemer']) {
            return true;
        }

        $reden = $this->reden($evenement, $feiten);

        if ($reden !== null) {
            $geweigerd = $this->geweigerd($reden, $evenement);
            if ($geweigerd->viaTickets()) {
                $this->onthoudBekeken($gebruiker->id, $evenement->id);
            }
            throw $geweigerd;
        }

        return false;
    }

    /** The "deelname" object of the API (see API.md). */
    public function deelname(Gebruiker $gebruiker, Evenement $evenement): array {
        return $this->status($evenement, $this->feiten($gebruiker->id, $evenement));
    }

    protected function status(Evenement $evenement, array $feiten): array {
        return [
            'is_deelnemer'   => $feiten['is_deelnemer'],
            'heeft_ticket'   => $feiten['heeft_ticket'],
            'ticket_gescand' => $feiten['ticket_gescand'],
            'gestart'        => $this->gestart($evenement),
            'kan_deelnemen'  => ! $feiten['is_deelnemer'] && $this->reden($evenement, $feiten) === null,
        ];
    }

    /** Why I can't become deelnemer (a DeelnameGeweigerd reden), or null when I can. */
    protected function reden(Evenement $evenement, array $feiten): ?string {
        if (! $evenement->open) {
            return DeelnameGeweigerd::GESLOTEN;
        }
        if ($feiten['geblokkeerd']) {
            return DeelnameGeweigerd::GEBLOKKEERD;
        }
        if ($evenement->heeft_tickets && ! $feiten['ticket_gescand']) {
            return $feiten['heeft_ticket'] ? DeelnameGeweigerd::NIET_GESCAND : DeelnameGeweigerd::TICKET_NODIG;
        }
        // With tickets the scan at the entrance decides, also before the start.
        if (! $evenement->heeft_tickets && ! $this->gestart($evenement)) {
            return DeelnameGeweigerd::NIET_GESTART;
        }

        return null;
    }

    protected function geweigerd(string $reden, Evenement $evenement): DeelnameGeweigerd {
        return new DeelnameGeweigerd($reden, $evenement->id, $reden === DeelnameGeweigerd::NIET_GESTART
            ? 'Je kunt meedoen vanaf ' . $evenement->start_datum->format('d-m-Y \\o\\m H:i') . '.'
            : '');
    }

    protected function gestart(Evenement $evenement): bool {
        return $evenement->start_datum !== null && $evenement->start_datum->lte(now());
    }

    /** @return array{is_deelnemer: bool, geblokkeerd: bool, heeft_ticket: bool, ticket_gescand: bool} */
    protected function feiten(int $gebruikerId, Evenement $evenement): array {
        $geblokkeerd = DB::table('gebruiker_evenement')
            ->where('gebruiker_id', $gebruikerId)
            ->where('evenement_id', $evenement->id)
            ->value('geblokkeerd');

        // Scanned at the entrance.
        $gescand = DB::table('gebruiker_ticket')
            ->join('tickets', 'tickets.id', '=', 'gebruiker_ticket.ticket_id')
            ->where('gebruiker_ticket.gebruiker_id', $gebruikerId)
            ->where('gebruiker_ticket.gebruikt', true)
            ->where('tickets.evenement_id', $evenement->id)
            ->exists();

        return [
            // On the deelnemerslijst and not blocked, also when the evenement got tickets after I joined.
            'is_deelnemer' => $geblokkeerd !== null && ! $geblokkeerd,
            'geblokkeerd'  => (bool) $geblokkeerd,
            'heeft_ticket' => DB::table('gebruiker_ticket')
                ->join('tickets', 'tickets.id', '=', 'gebruiker_ticket.ticket_id')
                ->where('gebruiker_ticket.gebruiker_id', $gebruikerId)
                ->where('tickets.evenement_id', $evenement->id)
                ->exists(),
            'ticket_gescand' => $gescand,
        ];
    }

    protected function onthoudBekeken(int $gebruikerId, int $evenementId): void {
        $nu = now();

        DB::table('bekeken_evenementen')->upsert(
            [['gebruiker_id' => $gebruikerId, 'evenement_id' => $evenementId, 'created_at' => $nu, 'updated_at' => $nu]],
            ['gebruiker_id', 'evenement_id'],
            ['updated_at'],
        );
    }
}
