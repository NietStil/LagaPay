<?php

namespace App\Http\Controllers\Dashboard;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\Auth;
use App\Models\Evenement;
use App\Models\Opwaardering;
use App\Models\Transactie;
use Inertia\Inertia;

class DashboardController extends Controller
{
    /** Opwaarderingen with this status are paid (BetaalService); only those count as money. */
    private const BETAALD = 'paid';

    /** Overzicht (/dashboard): an organisator's totals across their own evenementen. */
    public function overzicht()
    {
        $evenementen = Evenement::where('gebruiker', Auth::id())
            ->withCount('deelnemers')
            ->withSum(['opwaarderingen as opgewaardeerd' => fn ($q) => $q->where('status', self::BETAALD)], 'amount')
            ->orderByDesc('open')
            ->orderByDesc('id')
            ->get(['id', 'naam', 'open', 'start_datum', 'eind_datum', 'link_id', 'terminal_link_id']);

        $ids = $evenementen->pluck('id');

        return Inertia::render('Dashboard/Overzicht', [
            'totalen' => [
                'evenementen'      => $evenementen->count(),
                // Open = open and started; gepland = open, but the start_datum is still to come.
                'evenementen_open'    => $evenementen->filter(fn ($e) => $e->open && $e->start_datum <= now())->count(),
                'evenementen_gepland' => $evenementen->filter(fn ($e) => $e->open && $e->start_datum > now())->count(),
                'deelnemers'       => (int) $evenementen->sum('deelnemers_count'),
                'opgewaardeerd'    => (float) Opwaardering::whereIn('evenement_id', $ids)->where('status', self::BETAALD)->sum('amount'),
                'uitgegeven'       => (int) Transactie::whereIn('evenement_id', $ids)->where('type', 'uitgave')->sum('hoeveelheid'),
            ],
            'evenementen' => $evenementen,
        ]);
    }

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
