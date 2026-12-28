<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Opwaardering;
use App\Services\Betalen\BetalingVerwerker;
use App\Services\Betalen\MollieFout;
use App\Services\Betalen\OpwaardeerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Buying munten through Mollie. */
class OpwaarderingController extends Controller
{
    public function __construct(
        protected OpwaardeerService $opwaardeerService,
        protected BetalingVerwerker $verwerker,
    ) {}

    /** { munten, voor, idempotency_key } → { opwaardering }, see antwoord() */
    public function start(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'munten'          => ['required', 'integer', 'min:1', 'max:500'],
            'voor'            => ['required', 'string', Rule::in(['persoonlijk', 'groep'])],
            'idempotency_key' => ['required', 'uuid'],
        ]);

        try {
            $opwaardering = $this->opwaardeerService->start(
                $request->user(),
                $request->attributes->get('evenement'),
                (int) $validated['munten'],
                $validated['voor'],
                strtolower($validated['idempotency_key']),
            );
        } catch (\DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        } catch (MollieFout $e) {
            return $e->geweigerd
                ? response()->json(['message' => 'Deze betaling kan niet worden gestart.'], 502)
                : response()->json(['message' => 'De betaling starten lukt nu niet. Probeer het opnieuw.'], 503);
        }

        return $this->antwoord($opwaardering);
    }

    /** Development only (config lagapay.is_local, otherwise 404): { munten, voor } → munten without paying. */
    public function dev(Request $request): JsonResponse
    {
        if (! config('lagapay.is_local')) {
            return response()->json(['message' => 'Niet gevonden.'], 404);
        }

        $validated = $request->validate([
            'munten' => ['required', 'integer', 'min:1', 'max:500'],
            'voor'   => ['required', 'string', Rule::in(['persoonlijk', 'groep'])],
        ]);

        try {
            return $this->antwoord($this->opwaardeerService->dev(
                $request->user(),
                $request->attributes->get('evenement'),
                (int) $validated['munten'],
                $validated['voor'],
            ));
        } catch (\DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    /** How one of my opwaarderingen is doing; the app calls this every few seconds while it shows "processing". */
    public function show(Request $request, int $opwaardering): JsonResponse
    {
        $gevonden = Opwaardering::where('gebruiker_id', $request->user()->id)->find($opwaardering);

        if (! $gevonden) {
            return response()->json(['message' => 'Betaling niet gevonden.'], 404);
        }

        return $this->antwoord($this->verwerker->werkBij($gevonden));
    }

    private function antwoord(Opwaardering $opwaardering): JsonResponse
    {
        return response()->json(['opwaardering' => [
            'id'           => $opwaardering->id,
            'status'       => $opwaardering->status->value,
            'munten'       => $opwaardering->munten,
            'bedrag'       => $opwaardering->amount,
            'voor'         => $opwaardering->groep_id ? 'groep' : 'persoonlijk',
            'evenement_id' => $opwaardering->evenement_id,
            // Nothing left to pay once it's finished.
            'checkout_url' => $opwaardering->status->isDefinitief() ? null : $opwaardering->checkout_url,
        ]]);
    }
}
