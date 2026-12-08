<?php

namespace App\Http\Controllers\Api\Concerns;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Share links (tickets, munten) are limited per gebruiker: after MAX_MISLUKT failed attempts (unknown link, refused
 * claim) on the preview or the claim, both answer 429 until BLOKKADE_SECONDEN after the first failure. A successful
 * claim (`resultaat` $gelukt) clears the count.
 */
trait BeperktLinkPogingen
{
    /** Failed link attempts per gebruiker before 429. */
    protected int $maxMislukt = 3;

    /** How long that lasts, counted from the first failure. */
    protected int $blokkadeSeconden = 600;

    /**
     * The link code from the request body. Codes go in the body, not the URL, so they don't end up in access logs.
     * A missing or malformed code counts as a failed attempt (an unknown link).
     */
    protected function linkCode(Request $request): string
    {
        $code = $request->input('code');

        return is_string($code) && preg_match('/^[A-Za-z0-9_-]{1,64}$/', $code) ? $code : '';
    }

    /** @param  callable(): JsonResponse  $poging */
    protected function beperkt(Request $request, string $soort, string $gelukt, callable $poging): JsonResponse
    {
        $sleutel = $soort . '-link:' . $request->user()->id;

        if (RateLimiter::tooManyAttempts($sleutel, $this->maxMislukt)) {
            $seconden = RateLimiter::availableIn($sleutel);
            $minuten = max(1, (int) ceil($seconden / 60));

            return response()
                ->json(['message' => 'Te veel mislukte pogingen. Probeer het over ' . $minuten . ' ' . ($minuten === 1 ? 'minuut' : 'minuten') . ' opnieuw.'], 429)
                ->header('Retry-After', (string) $seconden);
        }

        $response = $poging();

        if ($response->getStatusCode() >= 400) {
            RateLimiter::hit($sleutel, $this->blokkadeSeconden);
        } elseif (($response->getData(true)['resultaat'] ?? null) === $gelukt) {
            RateLimiter::clear($sleutel);
        }

        return $response;
    }
}
