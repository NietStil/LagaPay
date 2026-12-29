<?php

use App\Http\Controllers\MollieWebhookController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Webhooks
|--------------------------------------------------------------------------
| Called by other services, not by our app or website. Not bound to a domain, so it also works through a tunnel (ngrok).
| No login: the caller is never trusted, see BetalingVerwerker.
*/

Route::post('/webhooks/mollie', MollieWebhookController::class)->middleware('throttle:600,1')->name('webhooks.mollie');
