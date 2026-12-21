<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The website's login, register and Google pages only open on the way to something that needs an account
 * (buying tickets, or deleting my account): then the auth middleware has remembered where I was going
 * (url.intended). Just visiting /login sends me home: tickets are only shown in the app, so there is nothing
 * to log in for. A flashed status (wachtwoord veranderd, account verwijderd) is still shown.
 */
class AlleenVanuitKopen
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $sessie = $request->session();

        if (! $sessie->has('url.intended') && ! $sessie->has('status')) {
            return redirect()->route('landing');
        }

        return $next($request);
    }
}
