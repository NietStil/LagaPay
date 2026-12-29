<?php

namespace App\Services\Mobiel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use Illuminate\Support\Facades\DB;

class ToegangService {
    /**
     * The evenement when the gebruiker is a non-blocked deelnemer of it, otherwise null.
     * Being on the deelnemerslijst is enough, also with tickets: you only get on it by joining before there were
     * tickets, or once yours was scanned at the entrance (DeelnameService).
     */
    public function deelnemerEvenement(Gebruiker $gebruiker, int $evenementId): ?Evenement {
        return $gebruiker->evenementen()
            ->wherePivot('geblokkeerd', false)
            ->where('evenementen.id', $evenementId)
            ->first();
    }

    /**
     * The evenement when the gebruiker may see its tickets: a non-blocked deelnemer, or (not blocked) someone who
     * has a ticket for it, gave one away or opened its link. Otherwise null. Used by the EvenementZichtbaar middleware.
     */
    public function zichtbaarEvenement(Gebruiker $gebruiker, int $evenementId): ?Evenement {
        $evenement = Evenement::find($evenementId);

        if (! $evenement) {
            return null;
        }

        $geblokkeerd = DB::table('gebruiker_evenement')
            ->where('gebruiker_id', $gebruiker->id)
            ->where('evenement_id', $evenementId)
            ->value('geblokkeerd');

        if ($geblokkeerd !== null) {
            return $geblokkeerd ? null : $evenement;
        }

        $bekeken = DB::table('bekeken_evenementen')
            ->where('gebruiker_id', $gebruiker->id)
            ->where('evenement_id', $evenementId)
            ->exists();

        if ($bekeken) {
            return $evenement;
        }

        $heeftTicket = DB::table('gebruiker_ticket')
            ->join('tickets', 'tickets.id', '=', 'gebruiker_ticket.ticket_id')
            ->where('gebruiker_ticket.gebruiker_id', $gebruiker->id)
            ->where('tickets.evenement_id', $evenementId)
            ->exists();

        if ($heeftTicket) {
            return $evenement;
        }

        // Gave a ticket for it to a friend (also one I had received): to see who has it.
        $gegeven = DB::table('ticket_overdrachten')
            ->join('gebruiker_ticket', 'gebruiker_ticket.id', '=', 'ticket_overdrachten.gekocht_ticket_id')
            ->join('tickets', 'tickets.id', '=', 'gebruiker_ticket.ticket_id')
            ->where('ticket_overdrachten.van_gebruiker_id', $gebruiker->id)
            ->where('tickets.evenement_id', $evenementId)
            ->exists();

        return $gegeven ? $evenement : null;
    }

    /**
     * "Mijn groep": the groep with the lowest id of this evenement that the gebruiker is a member of.
     */
    public function mijnGroep(int $gebruikerId, int $evenementId): ?Groep {
        return Groep::where('evenement_id', $evenementId)
            ->whereIn('id', DB::table('gebruiker_groep')->select('groep_id')->where('gebruiker_id', $gebruikerId))
            ->orderBy('id')
            ->first();
    }

    /**
     * The groep whose wallet my kaart pays from in this evenement: my groep when my betaalbron is that groep
     * (I last switched to the Groep page), otherwise null = my persoonlijk wallet.
     */
    public function betaalGroep(int $gebruikerId, int $evenementId): ?Groep {
        $groep = $this->mijnGroep($gebruikerId, $evenementId);

        if (! $groep) {
            return null;
        }

        $betaalbron = DB::table('gebruiker_evenement')
            ->where('gebruiker_id', $gebruikerId)
            ->where('evenement_id', $evenementId)
            ->value('betaalbron');

        return (int) $betaalbron === $groep->id ? $groep : null;
    }
}
