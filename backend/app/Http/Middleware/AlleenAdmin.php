<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Guards the beheer pages (/beheer/* on organisator.*): only gebruikers with rol 'admin' get through, others 403.
 * Runs after `auth` and HeeftWebToegang, so a guest is sent to the login page first.
 */
class AlleenAdmin
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()?->isAdmin()) {
            abort(403, 'Alleen admins hebben toegang tot deze pagina.');
        }

        return $next($request);
    }
}
