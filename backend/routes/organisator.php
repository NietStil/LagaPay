<?php

use App\Http\Controllers\Dashboard\EvenementController;
use Illuminate\Support\Facades\Route;

use App\Http\Controllers\Auth\AuthController;
//use App\Http\Controllers\Auth\RegisterController;
use App\Http\Controllers\Dashboard\ProductenController;
use App\Http\Controllers\Dashboard\DeelnemersController;
use App\Http\Controllers\Dashboard\TicketsController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\Auth\SocialiteController;
use App\Http\Controllers\Auth\WachtwoordController;
use App\Http\Controllers\Dashboard\DashboardController;
use App\Http\Controllers\Beheer\BeheerController;
use App\Http\Middleware\AlleenAdmin;
use App\Http\Middleware\AlleenOrganisator;
use App\Http\Controllers\Dashboard\AccountController;
use App\Http\Middleware\EvenementOrganisator;
use App\Http\Middleware\HeeftWebToegang;
use App\Http\Middleware\StuurOrganisatorNaarDashboard;

/*
|--------------------------------------------------------------------------
| Organisator Routes (organisator.lagapay.test or organisator.localhost)
|--------------------------------------------------------------------------
| The dashboard for organisatoren. Registered in bootstrap/app.php with the web middleware.
*/

Route::get('/', [HomeController::class, 'organiserPage'])->middleware(StuurOrganisatorNaarDashboard::class)->name('home');

// Routes for guests only (unauthenticated users)
Route::middleware('guest')->group(function () {
    //Route::get('/register', [RegisterController::class, 'index'])->name('register');
    //Route::post('/register', [RegisterController::class, 'create'])->middleware('throttle:6,1')->name('register.store');

    Route::get('/login', [AuthController::class, 'index'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:6,1')->name('login.perform');
    Route::get('/wachtwoord-vergeten', [WachtwoordController::class, 'wachtwoordVergeten'])->name('wachtwoord.vergeten');
    Route::post('/wachtwoord-vergeten', [WachtwoordController::class, 'wachtwoordVeranderenAanvraag'])->middleware('throttle:6,1')->name('wachtwoord.vergeten.perform');
    Route::get('/wachtwoord-veranderen/{token}', [WachtwoordController::class, 'wachtwoordVeranderen'])->name('wachtwoord.veranderen');
    Route::post('/wachtwoord-veranderen', [WachtwoordController::class, 'wachtwoordVeranderenOpslaan'])->middleware('throttle:6,1')->name('wachtwoord.veranderen.perform');

//    Route::get('/auth/google', [SocialiteController::class, 'redirectToGoogle'])->name('google.login');
//    Route::get('/auth/google/callback', [SocialiteController::class, 'handleGoogleCallback'])->name('google.callback');
});

// Routes for authenticated users
Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthController::class, 'destroy'])->name('logout');

    Route::middleware(HeeftWebToegang::class)->group(function() {
        // The commercial side, organisatoren only (an admin is sent to /beheer): Mijn evenementen (lijst or kalender; /dashboard leads there), Account.
        Route::middleware(AlleenOrganisator::class)->group(function () {
            Route::get('/dashboard', [DashboardController::class, 'overzicht'])->name('dashboard');
            Route::get('/dashboard/evenementen', [DashboardController::class, 'index'])->name('evenementen');
            Route::post('/dashboard/evenementen', [EvenementController::class, 'create'])->name('store');
            Route::get('/dashboard/account', [AccountController::class, 'index'])->name('account');
            Route::put('/dashboard/account', [AccountController::class, 'update'])->name('account.update');
            Route::put('/dashboard/account/wachtwoord', [AccountController::class, 'wachtwoord'])->name('account.wachtwoord');
        });

        // One evenement's own pages: only its organisator (EvenementOrganisator), not even an admin.
        Route::prefix('dashboard/evenementen')->group(function () {
            Route::middleware(EvenementOrganisator::class)->group(function () {
                Route::get('/{id}', [EvenementController::class, 'show'])->name('show');
                Route::delete('/{id}', [EvenementController::class, 'destroy'])->name('destroy');
            });

            Route::prefix('/{evenement_id}')->middleware(EvenementOrganisator::class)->group(function () {
                Route::post('/categorieen', [ProductenController::class, 'createCategorie'])->name('categorie.store');
                Route::put('/categorieen/{id}', [ProductenController::class, 'updateCategorie'])->name('categorie.update');
                Route::delete('/categorieen/{id}', [ProductenController::class, 'deleteCategorie'])->name('categorie.destroy');
                Route::post('/categorieen/{categorie_id}/producten', [ProductenController::class, 'create'])->name('product.store');
                Route::put('/producten/{id}', [ProductenController::class, 'update'])->name('product.update');
                Route::delete('/producten/{id}', [ProductenController::class, 'delete'])->name('product.destroy');

                Route::delete('/deelnemers/{gebruiker_id}', [DeelnemersController::class, 'delete'])->name('deelnemers.kick');
                Route::post('/deelnemers/{gebruiker_id}/deblokkeren', [DeelnemersController::class, 'deblokkeren'])->name('deelnemers.unblock');
                Route::post('/deelnemers/{gebruiker_id}/disable-kaarten', [DeelnemersController::class, 'kaartenDeactiveren'])->name('deelnemers.disable-kaarten');
                Route::post('/deelnemers/{gebruiker_id}/kick-groepen', [DeelnemersController::class, 'DeelnemerUitGroep'])->name('deelnemers.kick-groepen');

                Route::post('/tickets', [TicketsController::class, 'create'])->name('ticket.add');
                Route::post('/tickets/{id}/capaciteit', [TicketsController::class, 'capaciteitToevoegen'])->name('ticket.capaciteit');
                Route::delete('/tickets/{id}', [TicketsController::class, 'delete'])->name('ticket.destroy');
            });
        })->name('evenementen.');

        // Beheer pages (only rol 'admin', others 403): statistieken, gebruikers, groepen, alle evenementen, instellingen.
        Route::prefix('beheer')->name('beheer.')->middleware(AlleenAdmin::class)->group(function () {
            Route::redirect('/', '/beheer/statistieken')->name('home');
            Route::get('/statistieken', [BeheerController::class, 'statistieken'])->name('statistieken');
            Route::get('/gebruikers', [BeheerController::class, 'gebruikers'])->name('gebruikers');
            Route::get('/groepen', [BeheerController::class, 'groepen'])->name('groepen');
            Route::get('/evenementen', [BeheerController::class, 'evenementen'])->name('evenementen');
            Route::get('/instellingen', [BeheerController::class, 'instellingen'])->name('instellingen');

            Route::put('/gebruikers/{gebruiker}/rol', [BeheerController::class, 'rolWijzigen'])->name('gebruikers.rol');
            Route::post('/rollen', [BeheerController::class, 'rolGeven'])->name('rollen.geven');
            Route::put('/evenementen/{evenement}/open', [BeheerController::class, 'openWijzigen'])->name('evenementen.open');

            // Expandable rows: details are loaded as JSON when a row opens.
            Route::get('/gebruikers/{gebruiker}/details', [BeheerController::class, 'gebruikerDetails'])->name('gebruikers.details');
            Route::get('/gebruikers/{gebruiker}/transacties', [BeheerController::class, 'gebruikerTransacties'])->name('gebruikers.transacties');
            Route::post('/gebruikers/{gebruiker}/blokkeren', [BeheerController::class, 'accountBlokkeren'])->name('gebruikers.blokkeren');
            Route::post('/gebruikers/{gebruiker}/deblokkeren', [BeheerController::class, 'accountDeblokkeren'])->name('gebruikers.deblokkeren');
            Route::post('/evenementen/{evenement}/deelnemers/{gebruiker}/blokkeren', [BeheerController::class, 'deelnemerBlokkeren'])->name('deelnemers.blokkeren');
            Route::post('/evenementen/{evenement}/deelnemers/{gebruiker}/deblokkeren', [BeheerController::class, 'deelnemerDeblokkeren'])->name('deelnemers.deblokkeren');
            Route::get('/groepen/{groep}/details', [BeheerController::class, 'groepDetails'])->name('groepen.details');
            Route::get('/groepen/{groep}/transacties', [BeheerController::class, 'groepTransacties'])->name('groepen.transacties');
            Route::delete('/groepen/{groep}/leden/{gebruiker}', [BeheerController::class, 'lidVerwijderen'])->name('groepen.leden.verwijderen');
            Route::get('/evenementen/{evenement}/tickets', [BeheerController::class, 'evenementTickets'])->name('evenementen.tickets');
        });
    });
});
