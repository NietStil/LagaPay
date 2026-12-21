<?php

namespace App\Http\Controllers\Dashboard;

use App\Http\Controllers\Controller;
use App\Models\Gebruiker;
use App\Services\Mobiel\ProfielService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Account (/dashboard/account): an organisator's gegevens and wachtwoord, with the same rules as the app
 * (Api\ProfielController, ProfielService). The abonnement (paying for an organisator account) comes later, with Mollie.
 */
class AccountController extends Controller
{
    public function __construct(protected ProfielService $profielService) {}

    public function index(Request $request): Response
    {
        $gebruiker = $request->user();

        return Inertia::render('Dashboard/Account', [
            'gegevens' => $gebruiker->only(['voornaam', 'tussenvoegsels', 'achternaam', 'email', 'rol', 'created_at']),
            'heeftWachtwoord' => $this->profielService->heeftWachtwoord($gebruiker),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        if (is_string($request->input('email'))) {
            $request->merge(['email' => strtolower(trim($request->input('email')))]);
        }

        $validated = $request->validate([
            'voornaam'       => ['required', 'string', 'max:255'],
            'tussenvoegsels' => ['nullable', 'string', 'max:255'],
            'achternaam'     => ['required', 'string', 'max:255'],
            'email'          => ['required', 'string', 'email', 'max:255', Rule::unique(Gebruiker::class, 'email')->ignore($request->user()->id)],
        ], [
            'email.unique' => 'Dit e-mailadres is al in gebruik.',
        ]);

        $this->profielService->updateProfiel($request->user(), $validated);

        return back()->with('status', 'Je gegevens zijn opgeslagen.');
    }

    public function wachtwoord(Request $request): RedirectResponse
    {
        $gebruiker = $request->user();

        $validated = $request->validate([
            'huidig_wachtwoord' => [Rule::requiredIf(fn () => $this->profielService->heeftWachtwoord($gebruiker)), 'nullable', 'string'],
            'wachtwoord'        => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'huidig_wachtwoord.required' => 'Vul je huidige wachtwoord in.',
        ]);

        $this->profielService->updateWachtwoord($gebruiker, $validated['huidig_wachtwoord'] ?? null, $validated['wachtwoord']);

        return back()->with('status', 'Je wachtwoord is gewijzigd.');
    }
}
