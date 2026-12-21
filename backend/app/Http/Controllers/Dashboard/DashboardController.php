<?php

namespace App\Http\Controllers\Dashboard;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\Auth;
use App\Models\Evenement;
use Inertia\Inertia;

class DashboardController extends Controller
{
    /** /dashboard: the start page is now Mijn evenementen (its lijst/kalender switch replaced the Overzicht). */
    public function overzicht()
    {
        return redirect()->route('evenementen');
    }

    /** Mijn evenementen (/dashboard/evenementen): my evenementen as a lijst or a kalender. */
    public function index()
    {
        $evenementen = Evenement::where('gebruiker', Auth::id())
            ->withCount(['groepen', 'transacties'])
            ->orderBy('id', 'desc')
            ->get();

        return Inertia::render('Dashboard/Evenementen/index', [
            'evenementen' => $evenementen,
        ]);
    }
}
