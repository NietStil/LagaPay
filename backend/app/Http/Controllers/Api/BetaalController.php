<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\TicketsKopenRequest;
use App\Services\Mobiel\BetaalService;
use App\Services\Mobiel\Exceptions\BestellingGeweigerd;
use App\Services\Mobiel\TicketOverzichtService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;

/** Tickets kopen as test betaling (no Mollie yet), see BetaalService. Munten: OpwaarderingController. */
class BetaalController extends Controller
{
    public function __construct(
        protected BetaalService $betaalService,
        protected TicketOverzichtService $ticketService,
    ) {}

    /**
     * Buys several tickets in one go, when it's my turn in the wachtrij: { tickets: [{ id, aantal }] }. Responds with the tickets screen data (GET /evenementen/{id}/tickets),
     * so the app can show the new state.
     */
    public function ticketsKopen(TicketsKopenRequest $request): JsonResponse
    {
        $evenement = $request->attributes->get('evenement');

        try {
            $this->betaalService->koopTickets($request->user(), $evenement, $request->bestelling());
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Ticket niet gevonden.'], 404);
        } catch (BestellingGeweigerd $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        } catch (\DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }

        return response()->json($this->ticketService->evenementTickets($request->user(), $evenement));
    }
}
