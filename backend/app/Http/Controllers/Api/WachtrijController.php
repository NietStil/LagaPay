<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Mobiel\WachtrijService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** My place in the queue for tickets, for the app. The website's is in Web\TicketsController. See WachtrijService. */
class WachtrijController extends Controller
{
    public function __construct(
        protected WachtrijService $wachtrij,
    ) {}

    /** Asked every few seconds while I wait: this is also what keeps my place. null = not in the queue (any more). */
    public function show(Request $request): JsonResponse
    {
        return response()->json(['wachtrij' => $this->wachtrij->status($request->user(), $request->attributes->get('evenement'))]);
    }

    public function sluitAan(Request $request): JsonResponse
    {
        try {
            $wachtrij = $this->wachtrij->sluitAan($request->user(), $request->attributes->get('evenement'));
        } catch (\DomainException $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }

        return response()->json(['wachtrij' => $wachtrij]);
    }

    public function verlaat(Request $request): JsonResponse
    {
        $this->wachtrij->verlaat($request->user(), $request->attributes->get('evenement'));

        return response()->json(['wachtrij' => null]);
    }
}
