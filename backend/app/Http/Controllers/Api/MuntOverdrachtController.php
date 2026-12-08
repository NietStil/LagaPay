<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\BeperktLinkPogingen;
use App\Http\Controllers\Controller;
use App\Services\Mobiel\Exceptions\MuntOverdrachtFout;
use App\Services\Mobiel\MuntOverdrachtService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MuntOverdrachtController extends Controller
{
    use BeperktLinkPogingen;

    public function __construct(
        protected MuntOverdrachtService $overdrachtService,
    ) {}

    /** A link for { hoeveelheid } of my persoonlijke munten (1 up to my saldo minus what's in my active links). */
    public function delen(Request $request): JsonResponse
    {
        $evenement = $request->attributes->get('evenement');
        // My saldo minus the munten in my active links.
        $beschikbaar = $this->overdrachtService->beschikbaar($request->user()->id, $evenement->id);

        $validated = $request->validate([
            'hoeveelheid' => ['required', 'integer', 'min:1', 'max:' . max(1, $beschikbaar)],
        ], [
            'hoeveelheid.max' => 'Je hebt niet genoeg munten.',
        ]);

        try {
            return response()->json($this->overdrachtService->maak($request->user(), $evenement, (int) $validated['hoeveelheid']));
        } catch (MuntOverdrachtFout $e) {
            return response()->json($e->body(), $e->status);
        }
    }

    /** Claiming the munten of a munten link ({ code } in the body), as a deelnemer of its evenement. */
    public function ophalen(Request $request): JsonResponse
    {
        return $this->beperkt($request, 'munt', 'ontvangen', function () use ($request) {
            $code = $this->linkCode($request);
            try {
                return response()->json($this->overdrachtService->accepteer($request->user(), $code));
            } catch (ModelNotFoundException) {
                return response()->json(['message' => 'Deze link werkt niet (meer).'], 404);
            } catch (MuntOverdrachtFout $e) {
                return response()->json($e->body(), $e->status);
            }
        });
    }
}
