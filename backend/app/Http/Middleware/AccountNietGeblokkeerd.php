<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * A blocked account (gebruikers.geblokkeerd_op, set in Beheer) can't use LagaPay anywhere. Runs on every web and api
 * request, so it covers every way in (wachtwoord, Google, app tokens): the app gets 401 (and logs out, see
 * frontend/src/lib/api/client.ts), the website is logged out and sent back to its login page.
 */
class AccountNietGeblokkeerd
{
    public const MELDING = 'Dit account is geblokkeerd. Neem contact op met LagaPay.';

    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        // Website session: log out and back to the login page (JSON callers get 401).
        if (Auth::guard('web')->user()?->isGeblokkeerd()) {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            return $request->expectsJson()
                ? response()->json(['message' => self::MELDING], 401)
                : redirect('/login')->withErrors(['email' => self::MELDING]);
        }

        // App token: the token is removed and the app logs out on the 401.
        $gebruiker = $request->bearerToken() ? Auth::guard('sanctum')->user() : null;
        if ($gebruiker?->isGeblokkeerd()) {
            $token = $gebruiker->currentAccessToken();
            if ($token instanceof PersonalAccessToken) {
                $token->delete();
            }

            return response()->json(['message' => self::MELDING], 401);
        }

        return $next($request);
    }
}
