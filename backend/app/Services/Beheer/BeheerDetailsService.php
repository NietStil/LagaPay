<?php

namespace App\Services\Beheer;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\GekochtTicket;
use App\Models\Groep;
use App\Models\Munt;
use App\Models\Ticket;
use App\Models\Transactie;
use App\Services\Evenementen\TransactieService;
use App\Services\Mobiel\GroepService;
use App\Services\Mobiel\Weergave;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The details behind the expandable rows of Beheer (Gebruikers, Groepen, Evenementen), loaded when a row opens.
 * Munten follow the app: a persoonlijke saldo, and a groep's saldo shared out by munten gekocht (GroepService).
 */
class BeheerDetailsService
{
    /** Transacties per page ("Meer laden"). */
    public const PER_PAGINA = 25;

    public function __construct(
        protected GroepService $groepService,
        protected Weergave $weergave,
    ) {}

    /** Every evenement the gebruiker is or was part of, with groepen, tickets, munten and the first transacties. */
    public function gebruiker(Gebruiker $gebruiker): array
    {
        $deelnames = DB::table('gebruiker_evenement')->where('gebruiker_id', $gebruiker->id)->pluck('geblokkeerd', 'evenement_id');

        $ids = $deelnames->keys()
            ->merge(Ticket::whereIn('id', GekochtTicket::where('gebruiker_id', $gebruiker->id)->select('ticket_id'))->pluck('evenement_id'))
            ->merge(Transactie::where('gebruiker_id', $gebruiker->id)->distinct()->pluck('evenement_id'))
            ->unique()
            ->values();

        $evenementen = Evenement::whereIn('id', $ids)->orderByDesc('start_datum')->get();

        $tickets = GekochtTicket::with('ticket:id,naam,evenement_id')
            ->where('gebruiker_id', $gebruiker->id)
            ->get()
            ->groupBy(fn (GekochtTicket $gekocht) => $gekocht->ticket?->evenement_id);

        $groepen = $gebruiker->groepen()->get(['groepen.id', 'groepen.naam', 'groepen.evenement_id'])->groupBy('evenement_id');

        return [
            'geblokkeerd_op' => $gebruiker->geblokkeerd_op,
            'evenementen'    => $evenementen->map(function (Evenement $evenement) use ($gebruiker, $deelnames, $tickets, $groepen) {
                $groep = $groepen->get($evenement->id)?->first();

                return [
                    'id'          => $evenement->id,
                    'naam'        => $evenement->naam,
                    'open'        => (bool) $evenement->open,
                    'start_datum' => $evenement->start_datum,
                    'eind_datum'  => $evenement->eind_datum,
                    'deelnemer'   => $deelnames->has($evenement->id),
                    'geblokkeerd' => (bool) $deelnames->get($evenement->id),
                    'groep'       => $groep ? ['id' => $groep->id, 'naam' => $groep->naam] : null,
                    'tickets'     => $this->ticketsSamengevat($tickets->get($evenement->id, collect())),
                    'munten'      => [
                        'persoonlijk' => (int) Munt::where('evenement_id', $evenement->id)->where('gebruiker_id', $gebruiker->id)->whereNull('groep_id')->sum('hoeveelheid'),
                        'groep'       => $groep ? ($this->groepLeden($groep)->firstWhere('id', $gebruiker->id)['aandeel'] ?? 0) : null,
                    ],
                    'transacties' => $this->transacties(
                        Transactie::where('gebruiker_id', $gebruiker->id)->where('evenement_id', $evenement->id),
                    ),
                ];
            })->values()->all(),
        ];
    }

    /** A groep's saldo, leden (with their share) and first transacties. */
    public function groep(Groep $groep): array
    {
        return [
            'saldo'       => $this->groepSaldo($groep),
            'leden'       => $this->groepLeden($groep)->values()->all(),
            'transacties' => $this->transacties(Transactie::where('groep_id', $groep->id), metGebruiker: true),
        ];
    }

    /** An evenement's ticket soorten with how many are sold and used. */
    public function evenementTickets(Evenement $evenement): array
    {
        $verkocht = GekochtTicket::whereIn('ticket_id', $evenement->tickets()->select('id'))
            ->selectRaw('ticket_id, count(*) as verkocht, sum(case when gebruikt then 1 else 0 end) as gebruikt')
            ->groupBy('ticket_id')
            ->get()
            ->keyBy('ticket_id');

        return $evenement->tickets()->orderBy('id')->get()->map(fn (Ticket $ticket) => [
            'id'         => $ticket->id,
            'naam'       => $ticket->naam,
            'prijs'      => $ticket->prijs,
            'munten'     => $ticket->munten,
            'capaciteit' => $ticket->capaciteit,
            'verkocht'   => (int) ($verkocht->get($ticket->id)->verkocht ?? 0),
            'gebruikt'   => (int) ($verkocht->get($ticket->id)->gebruikt ?? 0),
        ])->all();
    }

    /**
     * One page of transacties, newest first. $voorId continues after the last one shown ("Meer laden").
     *
     * @return array{items: array, meer: bool, totaal: int}
     */
    public function transacties(Builder $query, ?int $voorId = null, bool $metGebruiker = false): array
    {
        $totaal = (clone $query)->count();

        $rijen = $query
            ->with(['groep:id,naam', 'gebruiker:id,voornaam,tussenvoegsels,achternaam'])
            ->when($voorId, fn ($q) => $q->where('id', '<', $voorId))
            ->orderByDesc('id')
            ->limit(self::PER_PAGINA + 1)
            ->get();

        return [
            // array_merge: our groep and gebruiker (full name) replace Weergave's. bericht and soort feed the
            // timeline, worded like the organisator's (TransactieService): "Lisa heeft 6 munten uitgegeven".
            'items' => $rijen->take(self::PER_PAGINA)->map(fn (Transactie $transactie) => array_merge($this->weergave->transactie($transactie), [
                'groep'     => $transactie->groep?->naam,
                'gebruiker' => $metGebruiker ? $transactie->gebruiker?->name : null,
                'bericht'   => ($transactie->gebruiker?->voornaam ?? 'Deelnemer') . ' heeft ' . abs((int) $transactie->hoeveelheid) . ' munten '
                    . TransactieService::actie($transactie->type)
                    . (! $metGebruiker && $transactie->groep ? " (groep {$transactie->groep->naam})" : ''),
                'soort'     => $this->soort($transactie->type),
            ]))->values()->all(),
            'meer'   => $rijen->count() > self::PER_PAGINA,
            'totaal' => $totaal,
        ];
    }

    /** Leden with munten gekocht in the groep and their share of its saldo (same as the app, GroepService). */
    protected function groepLeden(Groep $groep): Collection
    {
        $leden = $groep->gebruikers()
            ->select('gebruikers.id', 'gebruikers.voornaam', 'gebruikers.tussenvoegsels', 'gebruikers.achternaam', 'gebruikers.email', 'gebruikers.geblokkeerd_op')
            ->withSum(['transacties as munten_gekocht' => fn (Builder $query) => $query
                ->where('transacties.groep_id', $groep->id)
                ->whereIn('transacties.type', Weergave::GEKOCHT_TYPES)], 'hoeveelheid')
            ->orderBy('gebruikers.voornaam')
            ->get();

        $aandelen = $this->groepService->verdeelSaldo(
            $this->groepSaldo($groep),
            $leden->mapWithKeys(fn (Gebruiker $lid) => [$lid->id => (int) $lid->munten_gekocht])->all(),
        );

        return $leden->map(fn (Gebruiker $lid) => [
            'id'             => $lid->id,
            'naam'           => $lid->name,
            'email'          => $lid->email,
            'geblokkeerd'    => $lid->geblokkeerd_op !== null,
            'munten_gekocht' => (int) $lid->munten_gekocht,
            'aandeel'        => $aandelen[$lid->id] ?? 0,
        ]);
    }

    protected function groepSaldo(Groep $groep): int
    {
        return (int) Munt::where('groep_id', $groep->id)->sum('hoeveelheid');
    }

    /** The timeline dot, as in the organisator's timeline: af (red, uitgegeven), bij (green, gekocht), anders (purple). */
    protected function soort(?string $type): string
    {
        return match (true) {
            $type === 'uitgave'                            => 'af',
            in_array($type, Weergave::GEKOCHT_TYPES, true) => 'bij',
            default                                        => 'anders',
        };
    }

    /** Bought tickets per soort: "2× Dagticket (1 gebruikt)". */
    protected function ticketsSamengevat(Collection $gekocht): array
    {
        return $gekocht->groupBy('ticket_id')->map(fn (Collection $rijen) => [
            'naam'     => $rijen->first()->ticket?->naam ?? 'Ticket',
            'aantal'   => $rijen->count(),
            'gebruikt' => $rijen->where('gebruikt', true)->count(),
        ])->values()->all();
    }
}
