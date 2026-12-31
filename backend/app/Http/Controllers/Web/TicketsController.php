<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Http\Requests\TicketsKopenRequest;
use App\Models\Evenement;
use App\Services\Mobiel\BetaalService;
use App\Services\Mobiel\DeelnameService;
use App\Services\Mobiel\Exceptions\DeelnameGeweigerd;
use App\Services\Mobiel\TicketOverzichtService;
use App\Services\Mobiel\ToegangService;
use App\Services\Mobiel\WachtrijService;
use App\Services\Mobiel\Weergave;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

/**
 * Buying tickets on the website, for people without the app. Only buying: the bought tickets (QR codes) are
 * only shown in the app, and the session ends right after buying (see kopen()). Uses the same services as the app's API
 * (DeelnameService::bekijk, TicketOverzichtService, BetaalService::koopTickets), so the rules, prices,
 * capaciteit and the tickets bought are exactly the same; only the answer is a page instead of JSON.
 */
class TicketsController extends Controller
{
    public function __construct(
        protected DeelnameService $deelname,
        protected TicketOverzichtService $ticketOverzicht,
        protected BetaalService $betaal,
        protected ToegangService $toegang,
        protected Weergave $weergave,
        protected WachtrijService $wachtrij,
    ) {}

    /** The shared evenement link: tries to open the app, otherwise on to buying tickets here. */
    public function link(string $code)
    {
        $evenement = Evenement::metCode($code)->firstOrFail();

        return Inertia::render('Web/EvenementLink', [
            'evenement'      => $this->weergave->evenementBasis($evenement),
            'appLink'        => config('lagapay.app_scheme') . '://e/' . $code,
            'androidPackage' => config('lagapay.android_package'),
            'ticketsUrl'     => route('web.tickets', $code),
        ]);
    }

    /** Like opening the link in the app: remembers the view, then the tickets screen (buying only, no QR codes). */
    public function tickets(Request $request, string $code)
    {
        $gebruiker = $request->user();
        $appLink = config('lagapay.app_scheme') . '://e/' . $code;

        try {
            $bekeken = $this->deelname->bekijk($gebruiker, $code);
        } catch (ModelNotFoundException) {
            abort(404);
        } catch (DeelnameGeweigerd $e) {
            return Inertia::render('Web/Tickets', [
                'evenement' => $this->weergave->evenementBasis(Evenement::metCode($code)->firstOrFail()),
                'geweigerd' => $e->getMessage(),
                'appLink'   => $appLink,
            ])->toResponse($request)->setStatusCode(403);
        }

        $evenement = Evenement::metCode($code)->firstOrFail();

        try {
            $tekoop = $this->ticketOverzicht->evenementTickets($gebruiker, $evenement);
        } catch (\DomainException $e) {
            $tekoop = null;
        }

        return Inertia::render('Web/Tickets', [
            'evenement'      => $bekeken['evenement'],
            'deelname'       => $bekeken['deelname'],
            'tickets'        => $tekoop['tickets'] ?? null,
            'verkoopStart'   => $tekoop['verkoop_start'] ?? null,
            'wachtrij'       => $tekoop['wachtrij'] ?? null,
            'verkoopAfgelopen' => $tekoop['verkoop_afgelopen'] ?? false,
            'appLink'        => $appLink,
            'kopenUrl'       => route('web.tickets.kopen', $code),
            'wachtrijUrl'    => route('web.wachtrij', $code),
        ]);
    }

    /** My place in the queue, as JSON: the page asks for it every few seconds, which is also what keeps my place. */
    public function wachtrij(Request $request, string $code)
    {
        return response()->json(['wachtrij' => $this->wachtrij->status($request->user(), $this->zichtbaarEvenement($request, $code))]);
    }

    public function sluitAan(Request $request, string $code)
    {
        try {
            $this->wachtrij->sluitAan($request->user(), $this->zichtbaarEvenement($request, $code));
        } catch (\DomainException $e) {
            return back()->withErrors(['tickets' => $e->getMessage()]);
        }

        return redirect()->route('web.tickets', $code);
    }

    public function verlaat(Request $request, string $code)
    {
        $this->wachtrij->verlaat($request->user(), $this->zichtbaarEvenement($request, $code));

        return redirect()->route('web.tickets', $code);
    }

    public function kopen(TicketsKopenRequest $request, string $code)
    {
        $evenement = $this->zichtbaarEvenement($request, $code);
        $bestelling = $request->bestelling();

        try {
            $this->betaal->koopTickets($request->user(), $evenement, $bestelling);
        } catch (ModelNotFoundException) {
            return back()->withErrors(['tickets' => 'Ticket niet gevonden.']);
        } catch (\DomainException $e) {
            return back()->withErrors(['tickets' => $e->getMessage()]);
        }

        // Bought: the session ends here and I land on the thank-you page. The tickets (QR codes) are never
        // shown on the website, only in the app, so people get the app to get in.
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('web.bedankt')->with('bedankt', [
            'evenement' => $evenement->naam,
            'code'      => $code,
            'aantal'    => array_sum(array_column($bestelling, 'aantal')),
        ]);
    }

    /** Thanks for buying: points to the app, where the tickets are. Only right after kopen(), otherwise home. */
    public function bedankt(Request $request)
    {
        $bedankt = $request->session()->get('bedankt');

        if (! is_array($bedankt)) {
            return redirect()->route('landing');
        }

        return Inertia::render('Web/Bedankt', [
            'evenement'      => $bedankt['evenement'],
            'aantal'         => $bedankt['aantal'],
            'appLink'        => config('lagapay.app_scheme') . '://e/' . $bedankt['code'],
            'androidPackage' => config('lagapay.android_package'),
        ]);
    }

    /**
     * The evenement when I may see its tickets, otherwise 404. Same rule as the app's EvenementZichtbaar
     * middleware: a deelnemer, someone with a ticket or who opened the link, and not blocked.
     */
    protected function zichtbaarEvenement(Request $request, string $code): Evenement
    {
        $evenementId = Evenement::metCode($code)->value('id');
        $evenement = $evenementId ? $this->toegang->zichtbaarEvenement($request->user(), $evenementId) : null;

        if (! $evenement) {
            abort(404);
        }

        return $evenement;
    }
}
