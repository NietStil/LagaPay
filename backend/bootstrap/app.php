<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        then: function () {
            // Register the API Subdomain
            Route::middleware('api')
                ->domain('api.' . parse_url(config('app.url'), PHP_URL_HOST))
                ->group(__DIR__.'/../routes/api.php');

            // Register the Organisator Subdomain (dashboard)
            Route::middleware('web')
                ->domain('organisator.' . parse_url(config('app.url'), PHP_URL_HOST))
                ->group(__DIR__.'/../routes/organisator.php');

            Route::group([], __DIR__.'/../routes/webhooks.php');
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->web(append: [
            \App\Http\Middleware\HandleInertiaRequests::class,
            \App\Http\Middleware\AccountNietGeblokkeerd::class,
        ]);
        $middleware->api(append: [
            \App\Http\Middleware\AccountNietGeblokkeerd::class,
        ]);

        // The main domain (ticket buyers) and organisator.* each have their own login page and home.
        $hoofddomein = fn (Request $request) => $request->getHost() === parse_url(config('app.url'), PHP_URL_HOST);
        $middleware->redirectGuestsTo(fn (Request $request) => route($hoofddomein($request) ? 'web.login' : 'login'));
        $middleware->redirectUsersTo(fn (Request $request) => route($hoofddomein($request) ? 'landing' : 'home'));
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson() || $request->getHost() === 'api.' . parse_url(config('app.url'), PHP_URL_HOST),
        );

        $exceptions->dontFlash([
            'wachtwoord',
        ]);
    })->create();
