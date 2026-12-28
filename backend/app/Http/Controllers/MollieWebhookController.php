<?php

namespace App\Http\Controllers;

use App\Services\Betalen\BetalingVerwerker;
use App\Services\Betalen\MollieFout;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Mollie calls this when a payment changes, with only its id. */
class MollieWebhookController extends Controller
{
    /**
     * 200 = handled, also for an id we don't know (so nobody can find out which exist). Anything else makes Mollie call
     * again later, up to 26 hours: also when an unexpected error rolls everything back.
     */
    public function __invoke(Request $request, BetalingVerwerker $verwerker): Response
    {
        $id = $request->input('id');

        if (is_string($id) && preg_match('/^tr_[A-Za-z0-9]{1,50}$/', $id)) {
            try {
                $verwerker->verwerk($id);
            } catch (MollieFout) {
                return response('', 503);
            }
        }

        return response('', 200);
    }
}
