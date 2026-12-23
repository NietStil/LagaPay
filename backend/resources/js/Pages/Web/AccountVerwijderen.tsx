import React, { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import WebLayout, { Melding } from '../../Components/Web/WebLayout';
import { bevestig } from '../../Components/Bevestig';

interface AccountVerwijderenProps {
    /** Google-only accounts have none, so they don't confirm with it. */
    heeftWachtwoord: boolean;
}

const GEVOLGEN = [
    'Je naam en e-mailadres worden gewist.',
    'Je munten die je nog hebt, ben je kwijt.',
    'Je kaarten werken niet meer en je verlaat al je evenementen en groepen.',
    'Links die je hebt gedeeld voor tickets of munten werken niet meer.',
];

/** Deleting my account on the website, like the app's Account verwijderen screen (frontend/src/app/account-verwijderen.tsx). */
export default function AccountVerwijderen({ heeftWachtwoord }: AccountVerwijderenProps) {
    const { errors } = usePage().props as { errors: Record<string, string> };
    const [wachtwoord, setWachtwoord] = useState('');
    const [bezig, setBezig] = useState(false);

    const verwijder = async (e: React.FormEvent) => {
        e.preventDefault();
        if (bezig || (heeftWachtwoord && !wachtwoord)) return;
        const zeker = await bevestig('Account verwijderen', 'Weet je het zeker? Dit kan niet ongedaan worden gemaakt.', { bevestigLabel: 'Verwijderen', destructief: true });
        if (!zeker) return;

        setBezig(true);
        router.delete('/account', {
            data: heeftWachtwoord ? { wachtwoord } : {},
            onFinish: () => setBezig(false),
        });
    };

    const fout = errors?.account ?? null;

    return (
        <WebLayout title="Account verwijderen">
            <div className="space-y-6">
                <h1 className="text-3xl font-extrabold tracking-tight text-ocean-tekst">Account verwijderen</h1>

                {fout && <Melding soort="fout">{fout}</Melding>}

                <div className="rounded-2xl border border-ocean-lijn bg-ocean-vlak p-5">
                    <p className="font-semibold text-ocean-tekst">Wat er gebeurt</p>
                    <ul className="mt-3 space-y-2 text-sm text-ocean-tekst">
                        {GEVOLGEN.map((regel) => (
                            <li key={regel} className="flex gap-2">
                                <span className="text-rose-300">•</span>
                                <span>{regel}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <form onSubmit={verwijder} className="space-y-4">
                    {heeftWachtwoord && (
                        <div>
                            <label htmlFor="wachtwoord" className="block text-xs font-semibold uppercase tracking-wider text-ocean-tekst mb-2.5">
                                Wachtwoord
                            </label>
                            <input
                                id="wachtwoord"
                                type="password"
                                autoComplete="current-password"
                                value={wachtwoord}
                                onChange={(e) => setWachtwoord(e.target.value)}
                                placeholder="••••••••"
                                className={`w-full px-4 py-4 bg-ocean-bg/60 border rounded-2xl text-ocean-tekst placeholder-ocean-zacht text-base focus:outline-none focus:border-ocean-accent transition-all ${errors?.wachtwoord ? 'border-rose-300/50' : 'border-ocean-rand'}`}
                            />
                            <p className={`mt-2 text-sm ${errors?.wachtwoord ? 'text-rose-300' : 'text-ocean-zacht'}`}>
                                {errors?.wachtwoord ?? 'Vul je wachtwoord in om te bevestigen.'}
                            </p>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={bezig || (heeftWachtwoord && !wachtwoord)}
                        className="w-full py-4 rounded-2xl bg-ocean-rood border border-ocean-rood text-ocean-tekst font-semibold transition-all hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {bezig ? 'Bezig…' : 'Account definitief verwijderen'}
                    </button>
                </form>
            </div>
        </WebLayout>
    );
}
