<?php

use App\Http\Controllers\Auth\SocialiteController;
use App\Http\Controllers\Auth\WachtwoordController;
use App\Http\Controllers\Web\AccountController;
use App\Http\Controllers\Web\AppLinksController;
use App\Http\Controllers\Web\TicketsController;
use App\Http\Middleware\AlleenVanuitKopen;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

/*
|--------------------------------------------------------------------------
| Main domain (lagapay.test or localhost)
|--------------------------------------------------------------------------
| The public landing page and buying tickets without the app (seeing them is app-only). The dashboard lives on organisator.*
| (routes/organisator.php), the app's API on api.* (routes/api.php). Bound to the main host so these routes
| don't also answer on the subdomains.
*/

Route::domain(parse_url(config('app.url'), PHP_URL_HOST))->group(function () {
    // The landing page links to the organisator dashboard's login (organisator.*).
    Route::get('/', fn () => Inertia::render('Landing', ['organisatorUrl' => route('login')]))->name('landing');

    // Universal Links (iOS) / App Links (Android): proves to the phone that lagapay.nl/e/... etc. may open the app.
    Route::get('/.well-known/apple-app-site-association', [AppLinksController::class, 'apple'])->name('applinks.apple');
    Route::get('/.well-known/assetlinks.json', [AppLinksController::class, 'android'])->name('applinks.android');

    // The redirect URI registered with Google for every flow: handles the website's own login and forwards
    // the app's and the dashboard's to their subdomain.
    Route::get('/auth/google/callback', [SocialiteController::class, 'forwardGoogleCallback'])->name('google.callback.forward');

    // Accounts for buying tickets on the website (any gebruiker, the same accounts as in the app). Only reachable
    // from buying (AlleenVanuitKopen): the website is no place to just log in, my tickets live in the app.
    Route::middleware('guest')->group(function () {
        Route::get('/auth/google', [SocialiteController::class, 'redirectToWebGoogle'])->middleware(AlleenVanuitKopen::class)->name('web.google');
        Route::get('/login', [AccountController::class, 'loginForm'])->middleware(AlleenVanuitKopen::class)->name('web.login');
        Route::post('/login', [AccountController::class, 'login'])->middleware('throttle:6,1')->name('web.login.perform');
        Route::get('/wachtwoord-vergeten', [WachtwoordController::class, 'wachtwoordVergeten'])->name('web.wachtwoord.vergeten');
        Route::post('/wachtwoord-vergeten', [WachtwoordController::class, 'wachtwoordVeranderenAanvraag'])->middleware('throttle:6,1')->name('web.wachtwoord.vergeten.perform');
        Route::get('/wachtwoord-veranderen/{token}', [WachtwoordController::class, 'wachtwoordVeranderen'])->name('web.wachtwoord.veranderen');
        Route::post('/wachtwoord-veranderen', [WachtwoordController::class, 'wachtwoordVeranderenOpslaan'])->middleware('throttle:6,1')->name('web.wachtwoord.veranderen.perform');
        Route::get('/register', [AccountController::class, 'registerForm'])->middleware(AlleenVanuitKopen::class)->name('web.register');
        Route::post('/register', [AccountController::class, 'register'])->middleware('throttle:6,1')->name('web.register.perform');
    });
    Route::middleware('auth')->group(function () {
        Route::post('/logout', [AccountController::class, 'logout'])->name('web.logout');
        Route::get('/account/verwijderen', [AccountController::class, 'verwijderForm'])->name('web.account.verwijderen');
        Route::delete('/account', [AccountController::class, 'verwijder'])->middleware('throttle:6,1')->name('web.account.verwijder');
    });

    // The evenement link ({link_url}/e/{code}) that organisatoren share: opens the app when it's installed,
    // otherwise buying tickets here (login first).
    Route::prefix('/e/{code}')->where(['code' => '[A-Za-z0-9_-]{15}'])->group(function () {
        Route::get('/', [TicketsController::class, 'link'])->name('web.evenement');

        Route::middleware('auth')->group(function () {
            Route::get('/tickets', [TicketsController::class, 'tickets'])->name('web.tickets');
            Route::post('/tickets', [TicketsController::class, 'kopen'])->middleware('throttle:20,1,tickets-kopen')->name('web.tickets.kopen');
            // Asked every 5 to 15 seconds while waiting, so it has its own prefix: throttled routes without one count together.
            Route::get('/wachtrij', [TicketsController::class, 'wachtrij'])->middleware('throttle:60,1,wachtrij-status')->name('web.wachtrij');
            Route::post('/wachtrij', [TicketsController::class, 'sluitAan'])->middleware('throttle:20,1,wachtrij')->name('web.wachtrij.aansluiten');
            Route::delete('/wachtrij', [TicketsController::class, 'verlaat'])->name('web.wachtrij.verlaten');
        });
    });

    // Mollie's redirectUrl after buying munten in the app (MollieService): back to the app, which shows the result.
    Route::get('/betaald/{id}', fn (string $id) => Inertia::render('Web/Betaald', [
        'appLink'        => config('lagapay.app_scheme') . '://betaald/' . $id,
        'androidPackage' => config('lagapay.android_package'),
    ]))->whereNumber('id')->name('web.betaald');

    // After buying I'm logged out and land here: the tickets (QR codes) are only in the app, never on the website.
    Route::get('/bedankt', [TicketsController::class, 'bedankt'])->name('web.bedankt');
});
