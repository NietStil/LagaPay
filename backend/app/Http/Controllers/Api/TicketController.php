<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\BeperktLinkPogingen;
use App\Http\Controllers\Controller;
use App\Services\Mobiel\Exceptions\DeelnameGeweigerd;
use App\Services\Mobiel\Exceptions\TicketOverdrachtFout;
use App\Services\Mobiel\Exceptions\TicketScanFout;
use App\Services\Mobiel\TicketOverdrachtService;
use App\Services\Mobiel\TicketOverzichtService;
use App\Services\Mobiel\TicketScanService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TicketController extends Controller
{
    use BeperktLinkPogingen;

    public function __construct(
        protected TicketOverzichtService $ticketService,
        protected TicketScanService $scanService,
        protected TicketOverdrachtService $overdrachtService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return response()->json($this->ticketService->mijnTickets($request->user()));
    }

    public function evenement(Request $request): JsonResponse
    {
        try {
            $tickets = $this->ticketService->evenementTickets($request->user(), $request->attributes->get('evenement'));
        } catch (\DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }

        return response()->json($tickets);
    }

    /** My bought tickets of this evenement with their QR codes. */
    public function mijnTickets(Request $request): JsonResponse
    {
        return response()->json($this->ticketService->mijnEvenementTickets($request->user(), $request->attributes->get('evenement')));
    }

    /**
     * A new link that gives one of my tickets of this evenement to a friend: { link }. Only shown now (it goes in the
     * message); the previous link of that ticket stops working.
     */
    public function delen(Request $request, int $id, int $ticket): JsonResponse
    {
        try {
            $link = $this->overdrachtService->deelLink($request->user(), $request->attributes->get('evenement'), $ticket);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Ticket niet gevonden.'], 404);
        } catch (TicketOverdrachtFout $e) {
            return response()->json($e->body(), $e->status);
        }

        return response()->json(['link' => $link]);
    }

    /** Opening a ticket link ({ code } in the body), before claiming: which ticket, from whom, and whether I can claim it. */
    public function uitnodiging(Request $request): JsonResponse
    {
        return $this->beperkt($request, 'ticket', 'gekregen', function () use ($request) {
            $code = $this->linkCode($request);
            try {
                return response()->json($this->overdrachtService->voorbeeld($request->user(), $code));
            } catch (ModelNotFoundException) {
                return response()->json(['message' => 'Deze link werkt niet (meer).'], 404);
            }
        });
    }

    /** Claiming the ticket of a ticket link ({ code } in the body), and joining the evenement when allowed. */
    public function accepteer(Request $request): JsonResponse
    {
        return $this->beperkt($request, 'ticket', 'gekregen', function () use ($request) {
            $code = $this->linkCode($request);
            try {
                return response()->json($this->overdrachtService->accepteer($request->user(), $code));
            } catch (ModelNotFoundException) {
                return response()->json(['message' => 'Deze link werkt niet (meer).'], 404);
            } catch (DeelnameGeweigerd $e) {
                return response()->json($e->body(), 403);
            } catch (TicketOverdrachtFout $e) {
                return response()->json($e->body(), $e->status);
            }
        });
    }

    /** Development only (config lagapay.dev_scan): scans one of my own tickets. Answers like mijn-tickets. */
    public function devScan(Request $request, int $id, int $ticket): JsonResponse
    {
        if (! config('lagapay.dev_scan')) {
            return response()->json(['message' => 'Niet gevonden.'], 404);
        }

        $evenement = $request->attributes->get('evenement');

        try {
            $this->scanService->devScan($request->user(), $evenement, $ticket);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Ticket niet gevonden.'], 404);
        } catch (TicketScanFout $e) {
            return response()->json($e->body(), $e->status);
        }

        return response()->json($this->ticketService->mijnEvenementTickets($request->user(), $evenement));
    }

    /** Scanning a ticket at the entrance (organiser): { code, evenement_id? } → the ticket, now marked as used. */
    public function scan(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code'         => ['required', 'string', 'max:255'],
            'evenement_id' => ['nullable', 'integer'],
        ]);

        try {
            $ticket = $this->scanService->scan(
                $request->user(),
                $validated['code'],
                isset($validated['evenement_id']) ? (int) $validated['evenement_id'] : null,
            );
        } catch (TicketScanFout $e) {
            return response()->json($e->body(), $e->status);
        }

        return response()->json(['ticket' => $ticket]);
    }
}
