<?php

namespace App\Http\Controllers\Beheer;

use App\Http\Controllers\Controller;
use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Opwaardering;
use App\Models\Transactie;
use App\Services\Beheer\BeheerDetailsService;
use App\Services\Evenementen\DeelnemersService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * The beheer pages on organisator.*\/beheer (AlleenAdmin middleware): statistieken, gebruikers, groepen, evenementen
 * (all of them, not only your own) and instellingen (gebruikersrollen, evenementen open/dicht).
 */
class BeheerController extends Controller
{
    public function __construct(
        protected BeheerDetailsService $details,
        protected DeelnemersService $deelnemers,
    ) {}

    /** Opwaarderingen with this status are paid (BetaalService); only those count as money. */
    private const BETAALD = 'paid';

    public function statistieken(): Response
    {
        $betaald = Opwaardering::where('status', self::BETAALD);
        $sinds7 = now()->subDays(7);
        $sinds30 = now()->subDays(30);

        $rollen = Gebruiker::whereNull('verwijderd_op')->selectRaw('rol, count(*) as aantal')->groupBy('rol')->pluck('aantal', 'rol');

        return Inertia::render('Beheer/Statistieken', [
            'totalen' => [
                'gebruikers'            => Gebruiker::whereNull('verwijderd_op')->count(),
                'organisatoren'         => (int) ($rollen['organizator'] ?? 0),
                'admins'                => (int) ($rollen['admin'] ?? 0),
                'verwijderd'            => Gebruiker::whereNotNull('verwijderd_op')->count(),
                'evenementen'           => Evenement::count(),
                'evenementen_open'      => Evenement::nuOpen()->count(),
                'evenementen_gepland'   => Evenement::gepland()->count(),
                'groepen'               => Groep::count(),
                'transacties'           => Transactie::count(),
                'opwaarderingen'        => (clone $betaald)->count(),
                'opgewaardeerd_euro'    => (float) (clone $betaald)->sum('amount'),
            ],
            'recent' => [
                'gebruikers_7'          => Gebruiker::where('created_at', '>=', $sinds7)->count(),
                'gebruikers_30'         => Gebruiker::where('created_at', '>=', $sinds30)->count(),
                'transacties_7'         => Transactie::where('created_at', '>=', $sinds7)->count(),
                'transacties_30'        => Transactie::where('created_at', '>=', $sinds30)->count(),
                'opgewaardeerd_7'       => (float) (clone $betaald)->where('created_at', '>=', $sinds7)->sum('amount'),
                'opgewaardeerd_30'      => (float) (clone $betaald)->where('created_at', '>=', $sinds30)->sum('amount'),
            ],
            'perEvenement' => $this->evenementenMetCijfers()->get(),
        ]);
    }

    public function gebruikers(Request $request): Response
    {
        $zoek = trim((string) $request->query('zoek', ''));
        $rol = $request->query('rol');
        $status = $request->query('status');

        $gebruikers = Gebruiker::query()
            ->select(['id', 'voornaam', 'tussenvoegsels', 'achternaam', 'email', 'rol', 'created_at', 'verwijderd_op', 'geblokkeerd_op'])
            ->withCount(['evenementen', 'groepen', 'transacties'])
            ->when($zoek !== '', fn ($q) => $q->where(function ($q) use ($zoek) {
                $q->where('email', 'like', "%{$zoek}%")
                    ->orWhere('voornaam', 'like', "%{$zoek}%")
                    ->orWhere('achternaam', 'like', "%{$zoek}%");
                if (ctype_digit($zoek)) {
                    $q->orWhere('id', (int) $zoek);
                }
            }))
            ->when(in_array($rol, Gebruiker::ROLLEN, true), fn ($q) => $q->where('rol', $rol))
            ->when($status === 'actief', fn ($q) => $q->whereNull('verwijderd_op')->whereNull('geblokkeerd_op'))
            ->when($status === 'geblokkeerd', fn ($q) => $q->whereNotNull('geblokkeerd_op'))
            ->when($status === 'verwijderd', fn ($q) => $q->whereNotNull('verwijderd_op'))
            ->orderByDesc('id')
            ->paginate(50)
            ->withQueryString();

        return Inertia::render('Beheer/Gebruikers', [
            'gebruikers' => $gebruikers,
            'filters'    => ['zoek' => $zoek, 'rol' => $rol, 'status' => $status],
        ]);
    }

    public function groepen(Request $request): Response
    {
        $zoek = trim((string) $request->query('zoek', ''));

        $groepen = Groep::query()
            ->with('evenement:id,naam')
            ->withCount(['gebruikers', 'transacties'])
            ->withSum('munten', 'hoeveelheid')
            ->when($zoek !== '', fn ($q) => $q->where(function ($q) use ($zoek) {
                $q->where('naam', 'like', "%{$zoek}%")
                    ->orWhereHas('evenement', fn ($q) => $q->where('naam', 'like', "%{$zoek}%"))
                    ->orWhereHas('link', fn ($q) => $q->where('code', $zoek))
                    // A person in the groep, by name or e-mail.
                    ->orWhereHas('gebruikers', fn ($q) => $q->where(function ($q) use ($zoek) {
                        $q->where('email', 'like', "%{$zoek}%")
                            ->orWhere('voornaam', 'like', "%{$zoek}%")
                            ->orWhere('achternaam', 'like', "%{$zoek}%");
                    }));
            }))
            ->orderByDesc('id')
            ->paginate(50)
            ->withQueryString();

        return Inertia::render('Beheer/Groepen', [
            'groepen' => $groepen,
            'filters' => ['zoek' => $zoek],
        ]);
    }

    public function evenementen(Request $request): Response
    {
        $zoek = trim((string) $request->query('zoek', ''));
        $sorteer = in_array($request->query('sorteer'), ['status', 'organisator', 'datum'], true) ? $request->query('sorteer') : 'status';

        $evenementen = $this->evenementenMetCijfers($sorteer)
            ->when($zoek !== '', fn ($q) => $q->where(function ($q) use ($zoek) {
                $q->where('naam', 'like', "%{$zoek}%")
                    ->orWhereHas('link', fn ($q) => $q->where('code', $zoek));
            }))
            ->get();

        return Inertia::render('Beheer/Evenementen', [
            'evenementen' => $evenementen,
            'filters'     => ['zoek' => $zoek, 'sorteer' => $sorteer],
        ]);
    }

    public function instellingen(): Response
    {
        return Inertia::render('Beheer/Instellingen', [
            // Everyone with a role other than gebruiker; ordinary gebruikers are found by e-mail on the page.
            'beheerders' => Gebruiker::query()
                ->select(['id', 'voornaam', 'tussenvoegsels', 'achternaam', 'email', 'rol'])
                ->whereNull('verwijderd_op')
                ->whereIn('rol', ['organizator', 'admin'])
                ->orderByRaw("case when rol = 'admin' then 0 else 1 end")
                ->orderBy('voornaam')
                ->get(),
            'evenementen' => Evenement::query()
                ->select(['id', 'naam', 'open', 'start_datum', 'eind_datum', 'link_id', 'terminal_link_id'])
                ->opStatus()
                ->orderByDesc('start_datum')
                ->get(),
            'rollen' => Gebruiker::ROLLEN,
        ]);
    }

    /** PUT /beheer/gebruikers/{gebruiker}/rol. */
    public function rolWijzigen(Request $request, Gebruiker $gebruiker): RedirectResponse
    {
        $data = $request->validate(['rol' => ['required', Rule::in(Gebruiker::ROLLEN)]]);

        $this->zetRol($request, $gebruiker, $data['rol']);

        return back()->with('status', "Rol van {$gebruiker->name} is nu {$data['rol']}.");
    }

    /** POST /beheer/rollen: give a role to the gebruiker with this e-mail address (from Instellingen). */
    public function rolGeven(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'rol'   => ['required', Rule::in(Gebruiker::ROLLEN)],
        ]);

        $gebruiker = Gebruiker::where('email', $data['email'])->whereNull('verwijderd_op')->first();
        if (! $gebruiker) {
            throw ValidationException::withMessages(['email' => 'Er is geen gebruiker met dit e-mailadres.']);
        }

        $this->zetRol($request, $gebruiker, $data['rol']);

        return back()->with('status', "Rol van {$gebruiker->name} is nu {$data['rol']}.");
    }

    /** PUT /beheer/evenementen/{evenement}/open. Closing logs every terminal out (Evenement::booted). */
    public function openWijzigen(Request $request, Evenement $evenement): RedirectResponse
    {
        $data = $request->validate(['open' => ['required', 'boolean']]);

        $evenement->update(['open' => (bool) $data['open']]);

        return back()->with('status', "{$evenement->naam} is nu " . ($evenement->open ? 'open' : 'dicht') . '.');
    }

    /** Admins can't change their own role (no locking yourself out), nor that of a deleted account. */
    private function zetRol(Request $request, Gebruiker $gebruiker, string $rol): void
    {
        if ($gebruiker->id === $request->user()->id) {
            throw ValidationException::withMessages(['rol' => 'Je kunt je eigen rol niet wijzigen.']);
        }
        if ($gebruiker->verwijderd_op !== null) {
            throw ValidationException::withMessages(['rol' => 'Een verwijderd account krijgt geen rol.']);
        }

        $gebruiker->forceFill(['rol' => $rol])->save();
    }

    /**
     * All evenementen with their organisator and the numbers shown on Statistieken and Evenementen.
     * Sorted by status (open first), organisator (name) or datum (newest start first).
     */
    private function evenementenMetCijfers(string $sorteer = 'status')
    {
        $query = Evenement::query()
            ->select('evenementen.*')
            ->withCount(['deelnemers', 'groepen', 'transacties'])
            ->withSum(['opwaarderingen as opgewaardeerd' => fn ($q) => $q->where('status', self::BETAALD)], 'amount')
            ->with('organisator:id,voornaam,tussenvoegsels,achternaam,verwijderd_op');

        return match ($sorteer) {
            'organisator' => $query
                ->orderBy(Gebruiker::select('voornaam')->whereColumn('gebruikers.id', 'evenementen.gebruiker')->limit(1))
                ->orderBy(Gebruiker::select('achternaam')->whereColumn('gebruikers.id', 'evenementen.gebruiker')->limit(1))
                ->orderByDesc('start_datum'),
            'datum'       => $query->orderByDesc('start_datum'),
            default       => $query->opStatus()->orderByDesc('start_datum'),
        };
    }

    /** GET /beheer/gebruikers/{gebruiker}/details (JSON): their evenementen, groepen, tickets, munten, transacties. */
    public function gebruikerDetails(Gebruiker $gebruiker): JsonResponse
    {
        return response()->json($this->details->gebruiker($gebruiker));
    }

    /** GET /beheer/gebruikers/{gebruiker}/transacties?evenement_id=&voor_id= (JSON): the next page. */
    public function gebruikerTransacties(Request $request, Gebruiker $gebruiker): JsonResponse
    {
        $data = $request->validate(['evenement_id' => ['required', 'integer'], 'voor_id' => ['nullable', 'integer']]);

        return response()->json($this->details->transacties(
            Transactie::where('gebruiker_id', $gebruiker->id)->where('evenement_id', $data['evenement_id']),
            $data['voor_id'] ?? null,
        ));
    }

    /** POST /beheer/gebruikers/{gebruiker}/blokkeren: no login anywhere (AccountNietGeblokkeerd), kaarten stop working. */
    public function accountBlokkeren(Request $request, Gebruiker $gebruiker): RedirectResponse
    {
        if ($gebruiker->id === $request->user()->id || $gebruiker->isAdmin()) {
            throw ValidationException::withMessages(['account' => 'Je kunt jezelf of een andere admin niet blokkeren. Verlaag eerst de rol.']);
        }
        if ($gebruiker->verwijderd_op !== null) {
            throw ValidationException::withMessages(['account' => 'Dit account is al verwijderd.']);
        }

        DB::transaction(function () use ($gebruiker) {
            $gebruiker->forceFill(['geblokkeerd_op' => now(), 'remember_token' => null])->save();
            // Logged out everywhere straight away: app tokens and website sessions.
            $gebruiker->tokens()->delete();
            DB::table('sessions')->where('user_id', $gebruiker->id)->delete();
        });

        return back()->with('status', "{$gebruiker->name} is geblokkeerd en overal uitgelogd.");
    }

    /** POST /beheer/gebruikers/{gebruiker}/deblokkeren. */
    public function accountDeblokkeren(Gebruiker $gebruiker): RedirectResponse
    {
        $gebruiker->forceFill(['geblokkeerd_op' => null])->save();

        return back()->with('status', "{$gebruiker->name} kan weer inloggen.");
    }

    /**
     * POST /beheer/evenementen/{evenement}/deelnemers/{gebruiker}/blokkeren: the organisator's "Blokkeer uit
     * evenement" (DeelnemersService): blocked, kaart of this evenement off, out of its groepen, no terminal.
     */
    public function deelnemerBlokkeren(Evenement $evenement, Gebruiker $gebruiker): RedirectResponse
    {
        $this->deelnemers->deelnemerVerwijderen($evenement->id, $gebruiker->id);

        return back()->with('status', "{$gebruiker->name} is geblokkeerd voor {$evenement->naam}.");
    }

    /** POST /beheer/evenementen/{evenement}/deelnemers/{gebruiker}/deblokkeren. */
    public function deelnemerDeblokkeren(Evenement $evenement, Gebruiker $gebruiker): RedirectResponse
    {
        $this->deelnemers->deelnemerDeblokkeren($evenement->id, $gebruiker->id);

        return back()->with('status', "{$gebruiker->name} mag weer meedoen aan {$evenement->naam}.");
    }

    /** GET /beheer/groepen/{groep}/details (JSON): saldo, leden with their share, transacties. */
    public function groepDetails(Groep $groep): JsonResponse
    {
        return response()->json($this->details->groep($groep));
    }

    /** GET /beheer/groepen/{groep}/transacties?voor_id= (JSON): the next page. */
    public function groepTransacties(Request $request, Groep $groep): JsonResponse
    {
        $data = $request->validate(['voor_id' => ['nullable', 'integer']]);

        return response()->json($this->details->transacties(Transactie::where('groep_id', $groep->id), $data['voor_id'] ?? null, metGebruiker: true));
    }

    /** DELETE /beheer/groepen/{groep}/leden/{gebruiker}: out of this groep; munten already in the groep stay there. */
    public function lidVerwijderen(Groep $groep, Gebruiker $gebruiker): RedirectResponse
    {
        $groep->gebruikers()->detach($gebruiker->id);

        return back()->with('status', "{$gebruiker->name} is uit {$groep->naam} gehaald.");
    }

    /** GET /beheer/evenementen/{evenement}/tickets (JSON): ticket soorten with sold and used. */
    public function evenementTickets(Evenement $evenement): JsonResponse
    {
        return response()->json(['tickets' => $this->details->evenementTickets($evenement)]);
    }
}
