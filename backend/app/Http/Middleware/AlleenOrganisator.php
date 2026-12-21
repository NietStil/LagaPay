<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The commercial side of organisator.* (Overzicht, Mijn evenementen, Account) is for organisatoren only. An admin
 * manages the app on /beheer instead: a page visit is sent there, anything else (making an evenement) gets 403.
 * An admin doesn't get into anyone's evenement either (EvenementOrganisator): Beheer only opens or closes them.
 */
class AlleenOrganisator
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->isAdmin()) {
            if ($request->isMethod('GET')) {
                return redirect()->route('beheer.home');
            }
            abort(403, 'Admins maken geen evenementen; beheer ze via /beheer.');
        }

        return $next($request);
    }
}
