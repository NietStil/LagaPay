<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Gebruiker;
use App\Services\Account\AccountVerwijderService;
use App\Services\Mobiel\ProfielService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ProfielController extends Controller
{
    public function __construct(
        protected ProfielService $profielService,
        protected AccountVerwijderService $verwijderService,
    ) {}

    public function update(Request $request): JsonResponse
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

        return response()->json([
            'user' => $this->profielService->updateProfiel($request->user(), $validated),
        ]);
    }

    public function wachtwoord(Request $request): JsonResponse
    {
        $gebruiker = $request->user();

        $validated = $request->validate([
            'huidig_wachtwoord' => [Rule::requiredIf(fn () => $this->profielService->heeftWachtwoord($gebruiker)), 'nullable', 'string'],
            'wachtwoord'        => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'huidig_wachtwoord.required' => 'Vul je huidige wachtwoord in.',
        ]);

        $this->profielService->updateWachtwoord($gebruiker, $validated['huidig_wachtwoord'] ?? null, $validated['wachtwoord']);

        return response()->json(['message' => 'Je wachtwoord is gewijzigd.']);
    }

    /**
     * Deletes my account (anonymised, see AccountVerwijderService). Asks for my wachtwoord when I have one
     * (Google-only accounts have none). 422 on `account` when it can't be deleted yet.
     */
    public function verwijder(Request $request): JsonResponse
    {
        $gebruiker = $request->user();

        $validated = $request->validate([
            'wachtwoord' => [Rule::requiredIf(fn () => $this->profielService->heeftWachtwoord($gebruiker)), 'nullable', 'string'],
        ], [
            'wachtwoord.required' => 'Vul je wachtwoord in.',
        ]);

        if ($this->profielService->heeftWachtwoord($gebruiker) && ! Hash::check((string) $validated['wachtwoord'], $gebruiker->getAuthPassword())) {
            throw ValidationException::withMessages(['wachtwoord' => ['Het wachtwoord is onjuist.']]);
        }

        $this->verwijderService->verwijder($gebruiker);

        return response()->json(['message' => 'Je account is verwijderd.']);
    }
}
