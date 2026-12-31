<?php

namespace App\Services\Mobiel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\GekochtTicket;
use App\Models\Ticket;
use App\Models\TicketReservering;
use App\Models\WachtrijPlek;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The queue for buying tickets: one per evenement, shared by the app and the website. Tickets are held for you before
 * you choose, so sold + held is never more than the capaciteit of a type and nobody can buy a ticket that isn't there.
 *
 * The first in line gets their turn when every type that is on sale and not sold out has at least one ticket free.
 * Then max_per_bestelling of every type is held for them, or what is left when that's less. Everything stays held until
 * they have bought (BetaalService) or KIES_MINUTEN are over. So the type with the fewest turns left decides how many
 * people can choose at once; once it's sold out it doesn't count any more. A type without a capaciteit never does.
 *
 * Nothing runs in the background: whoever asks for their place (every few seconds) also lets the next ones in. Everything
 * that changes how many tickets are free first locks the ticket types of the evenement (vergrendel).
 *
 * To keep a long queue light, people further back ask less often (vraagOver) and everyone who waits shares one look at
 * the tickets for a moment (stand). That look only decides whether it's worth locking; under the lock it's counted again.
 */
class WachtrijService {
    /** How long my turn takes: choosing and paying together. */
    public const KIES_MINUTEN = 10;

    /** Waiting, but not seen for this long (app closed, phone locked): my place is gone. */
    public const WEG_MINUTEN = 10;

    /** How often the app and website ask for my place: the first VOORAAN often, the rest less. */
    public const VOORAAN = 50;

    public const VRAAG_VOORAAN_SECONDEN = 5;

    public const VRAAG_ACHTERAAN_SECONDEN = 15;

    /** This much later than asked for = away: skipped, but I keep my place. */
    public const SPELING_SECONDEN = 15;

    /** How long everyone who waits shares one look at the tickets. */
    private const STAND_SECONDEN = 2;

    /** The most people let in by one request; the next request goes on. */
    private const PER_KEER = 200;

    /**
     * Whether tickets of this evenement can be bought at all now.
     *
     * @throws \DomainException test betalingen off, evenement gesloten, ended or without tickets, no ticket sales started yet
     */
    public function controleerVerkoop(Evenement $evenement): void {
        // Until tickets are paid through Mollie they're booked without a payment, so only locally.
        if (! config('lagapay.is_local')) {
            throw new \DomainException('Betalen is nog niet beschikbaar.');
        }
        if (! $evenement->open) {
            throw new \DomainException('Dit evenement is gesloten.');
        }
        if (! $evenement->heeft_tickets) {
            throw new \DomainException('Dit evenement heeft geen tickets.');
        }
        if ($evenement->ticketverkoopAfgelopen()) {
            throw new \DomainException('De ticketverkoop is afgelopen.');
        }
        if ($evenement->tickets()->get()->every(fn (Ticket $ticket) => ! $ticket->verkoopGestart())) {
            throw new \DomainException('De ticketverkoop is nog niet gestart.');
        }
    }

    /**
     * Joins the back of the queue, or keeps the place I have. Answers like status(): with enough tickets free it's my
     * turn straight away.
     *
     * @throws \DomainException nothing for sale (controleerVerkoop), or everything is sold out
     */
    public function sluitAan(Gebruiker $gebruiker, Evenement $evenement): ?array {
        $this->controleerVerkoop($evenement);

        if ($this->nieuweStand($evenement) === 'uitverkocht') {
            throw new \DomainException('Alle tickets zijn uitverkocht.');
        }

        $this->schrijf(fn () => $this->mijnPlek($gebruiker, $evenement)->vervallen(now(), $this->gezienVoor())->delete());
        // Ignored when I have a place already (unique index), also when two taps come in at once.
        $this->schrijf(fn () => WachtrijPlek::insertOrIgnore([
            'evenement_id' => $evenement->id, 'gebruiker_id' => $gebruiker->id,
            'laatst_gezien' => now(), 'aanwezig_tot' => now()->addSeconds(self::VRAAG_VOORAAN_SECONDEN + self::SPELING_SECONDEN),
            'created_at' => now(), 'updated_at' => now(),
        ]));

        return $this->status($gebruiker, $evenement);
    }

    /**
     * My place, and the sign that I'm still there. Null: not in the queue (any more).
     *
     * @return array{status: 'wacht', plaats: int, vraag_over: int}|array{status: 'kiest', seconden_over: int, tickets: list<array{id: int, max: int}>}|null
     */
    public function status(Gebruiker $gebruiker, Evenement $evenement): ?array {
        $plek = $this->mijnPlek($gebruiker, $evenement)->first();

        if (! $plek) {
            return null;
        }

        try {
            $this->controleerVerkoop($evenement);
        } catch (\DomainException) {
            $this->verlaat($gebruiker, $evenement);

            return null;
        }

        if ($this->schrijf(fn () => WachtrijPlek::whereKey($plek->id)->vervallen(now(), $this->gezienVoor())->delete())) {
            return null;
        }

        if ($plek->kiest_tot === null) {
            $plaats = $this->plaats($plek);
            $this->schrijf(fn () => WachtrijPlek::whereKey($plek->id)->update([
                'laatst_gezien' => now(),
                'aanwezig_tot'  => now()->addSeconds($this->vraagOver($plaats) + self::SPELING_SECONDEN),
            ]));

            $stand = $this->stand($evenement);

            // Sold out while I was waiting. Looked at again first: the organisator may just have added tickets.
            if ($stand === 'uitverkocht' && $this->nieuweStand($evenement) === 'uitverkocht') {
                $this->verlaat($gebruiker, $evenement);

                return null;
            }

            // Nobody can go in: my place can't have become my turn (unless just now; then the next time tells me).
            if ($stand === 'vol') {
                return $this->wacht($plaats);
            }

            $this->laatBinnen($evenement);
            $plek = $plek->fresh();
        }

        return $plek ? $this->weergave($plek) : null;
    }

    /** Leaves the queue; tickets held for me are free again. */
    public function verlaat(Gebruiker $gebruiker, Evenement $evenement): void {
        $this->schrijf(fn () => $this->mijnPlek($gebruiker, $evenement)->delete());
        $this->vergeetStand($evenement->id);
    }

    /**
     * Locks the ticket types of the evenement, always in the same order. First thing in the transaction of everything that
     * changes what is free: later reads then see what the previous one did. Afterwards the tickets are looked at again.
     *
     * @return Collection<int, Ticket> by id
     */
    public function vergrendel(int $evenementId): Collection {
        DB::afterCommit(fn () => $this->vergeetStand($evenementId));

        return Ticket::where('evenement_id', $evenementId)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
    }

    /** My place while it's my turn, otherwise null. Only certain after vergrendel(). */
    public function beurt(Gebruiker $gebruiker, Evenement $evenement): ?WachtrijPlek {
        $plek = $this->mijnPlek($gebruiker, $evenement)->lockForUpdate()->with('reserveringen')->first();

        return $plek?->kiest_tot?->gt(now()) ? $plek : null;
    }

    /** How many tickets of this type are held for people whose turn it is. */
    public function gereserveerd(int $ticketId): int {
        return (int) ($this->gereserveerdPerTicket([$ticketId], now())[$ticketId] ?? 0);
    }

    /** Gives the first in line their turn, as long as every type on sale has a ticket free. */
    protected function laatBinnen(Evenement $evenement): void {
        // What is over doesn't count any more, so this only tidies up. By id: a range would also lock out new people.
        $over = WachtrijPlek::where('evenement_id', $evenement->id)->vervallen(now(), $this->gezienVoor())->pluck('id');
        if ($over->isNotEmpty()) {
            $this->schrijf(fn () => WachtrijPlek::whereKey($over)->vervallen(now(), $this->gezienVoor())->delete());
        }

        $this->schrijf(function () use ($evenement) {
            $tickets = $this->vergrendel($evenement->id);
            // After the lock: waiting for it can take a while.
            $nu = now();

            $eersten = WachtrijPlek::where('evenement_id', $evenement->id)
                ->wachtend()
                ->where('aanwezig_tot', '>', $nu)
                ->limit(self::PER_KEER)
                ->pluck('id');
            // Someone may have left since.
            $plekken = WachtrijPlek::whereKey($eersten)->wachtend()->lockForUpdate()->pluck('id');
            $voorraad = $this->teKoop($this->voorraad($tickets, $nu));

            $vrij = $voorraad->pluck('vrij', 'ticket.id')->all();
            $binnen = [];
            $reserveringen = [];

            foreach ($plekken as $plekId) {
                if ($voorraad->isEmpty() || in_array(0, $vrij, true)) {
                    break;
                }

                foreach ($voorraad as ['ticket' => $ticket]) {
                    $aantal = min($ticket->max_per_bestelling, $vrij[$ticket->id] ?? PHP_INT_MAX);
                    $reserveringen[] = ['plek_id' => $plekId, 'ticket_id' => $ticket->id, 'aantal' => $aantal];

                    if ($vrij[$ticket->id] !== null) {
                        $vrij[$ticket->id] -= $aantal;
                    }
                }
                $binnen[] = $plekId;
            }

            WachtrijPlek::whereIn('id', $binnen)->update(['kiest_tot' => $nu->copy()->addMinutes(self::KIES_MINUTEN)]);

            foreach (array_chunk($reserveringen, 500) as $deel) {
                TicketReservering::insert($deel);
            }
        });
    }

    /**
     * Per ticket type: how many are free (null = onbeperkt) and whether it's definitely sold out. Tickets held for
     * someone aren't free, but not sold either.
     *
     * @param  Collection<int, Ticket>  $tickets
     * @return Collection<int, array{ticket: Ticket, vrij: ?int, uitverkocht: bool}>
     */
    protected function voorraad(Collection $tickets, Carbon $nu): Collection {
        $ids = $tickets->pluck('id')->all();
        $verkocht = GekochtTicket::whereIn('ticket_id', $ids)
            ->groupBy('ticket_id')
            ->selectRaw('ticket_id, count(*) as aantal')
            ->pluck('aantal', 'ticket_id');
        $gereserveerd = $this->gereserveerdPerTicket($ids, $nu);

        return $tickets
            ->filter(fn (Ticket $ticket) => $ticket->verkoopGestart())
            ->map(function (Ticket $ticket) use ($verkocht, $gereserveerd) {
                $over = $ticket->beschikbaar((int) ($verkocht[$ticket->id] ?? 0));

                return [
                    'ticket'      => $ticket,
                    'vrij'        => $over === null ? null : max(0, $over - (int) ($gereserveerd[$ticket->id] ?? 0)),
                    'uitverkocht' => $over === 0,
                ];
            })
            ->values();
    }

    /** The part of voorraad() that isn't sold out. */
    protected function teKoop(Collection $voorraad): Collection {
        return $voorraad->where('uitverkocht', false)->values();
    }

    /**
     * Whether the next one can go in, at most STAND_SECONDEN old: 'plaats', 'vol' (all free tickets are held) or
     * 'uitverkocht'. Without a lock, so a long queue doesn't keep the tickets locked all the time.
     */
    protected function stand(Evenement $evenement): string {
        return Cache::get($this->standSleutel($evenement->id)) ?? $this->nieuweStand($evenement);
    }

    protected function nieuweStand(Evenement $evenement): string {
        $teKoop = $this->teKoop($this->voorraad($this->tickets($evenement)->get(), now()));
        $stand = match (true) {
            $teKoop->isEmpty()                                            => 'uitverkocht',
            $teKoop->contains(fn (array $regel) => $regel['vrij'] === 0) => 'vol',
            default                                                       => 'plaats',
        };
        // Only a shortcut: when the cache fails the next one counts for itself.
        rescue(fn () => Cache::put($this->standSleutel($evenement->id), $stand, self::STAND_SECONDEN));

        return $stand;
    }

    protected function vergeetStand(int $evenementId): void {
        rescue(fn () => Cache::forget($this->standSleutel($evenementId)));
    }

    protected function standSleutel(int $evenementId): string {
        return "wachtrij-stand:{$evenementId}";
    }

    /** @return Collection<int, int|string> ticket id => number held */
    protected function gereserveerdPerTicket(array $ticketIds, Carbon $nu): Collection {
        return TicketReservering::query()
            ->join('wachtrij_plekken', 'wachtrij_plekken.id', '=', 'ticket_reserveringen.plek_id')
            ->whereIn('ticket_reserveringen.ticket_id', $ticketIds)
            ->where('wachtrij_plekken.kiest_tot', '>', $nu)
            ->groupBy('ticket_reserveringen.ticket_id')
            ->selectRaw('ticket_reserveringen.ticket_id, sum(ticket_reserveringen.aantal) as aantal')
            ->pluck('aantal', 'ticket_id');
    }

    /** 1 = first. People who are away for a moment count too: they keep their place. */
    protected function plaats(WachtrijPlek $plek): int {
        return 1 + WachtrijPlek::where('evenement_id', $plek->evenement_id)
            ->wachtend()
            ->where('id', '<', $plek->id)
            ->where('laatst_gezien', '>', $this->gezienVoor())
            ->count();
    }

    /** After how many seconds someone at this place asks again. */
    protected function vraagOver(int $plaats): int {
        return $plaats <= self::VOORAAN ? self::VRAAG_VOORAAN_SECONDEN : self::VRAAG_ACHTERAAN_SECONDEN;
    }

    protected function wacht(int $plaats): array {
        return ['status' => 'wacht', 'plaats' => $plaats, 'vraag_over' => $this->vraagOver($plaats)];
    }

    protected function weergave(WachtrijPlek $plek): array {
        if ($plek->kiest_tot === null) {
            return $this->wacht($this->plaats($plek));
        }

        return [
            'status'        => 'kiest',
            'seconden_over' => max(0, $plek->kiest_tot->getTimestamp() - now()->getTimestamp()),
            'tickets'       => $plek->reserveringen()->orderBy('ticket_id')->get()
                ->map(fn (TicketReservering $reservering) => ['id' => $reservering->ticket_id, 'max' => $reservering->aantal])
                ->all(),
        ];
    }

    /** In a transaction that is tried again when the database stops it for another one (deadlock). */
    protected function schrijf(\Closure $actie): mixed {
        return DB::transaction($actie, attempts: 5);
    }

    protected function mijnPlek(Gebruiker $gebruiker, Evenement $evenement) {
        return WachtrijPlek::where('evenement_id', $evenement->id)->where('gebruiker_id', $gebruiker->id);
    }

    protected function tickets(Evenement $evenement) {
        return Ticket::where('evenement_id', $evenement->id)->orderBy('id');
    }

    protected function gezienVoor(): Carbon {
        return now()->subMinutes(self::WEG_MINUTEN);
    }
}
