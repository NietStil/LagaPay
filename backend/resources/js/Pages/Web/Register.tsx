import React, { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import GoogleKnop from '../../Components/Auth/GoogleKnop';
import AuthLayout, { FormMelding, Spinner, hoofdKnop, link, veld, veldLabel } from '../../Components/Auth/AuthLayout';

interface RegisterProps {
    /** Start of the website's Google login (an account is created on first use). */
    googleUrl: string;
}

/**
 * Registering on the website (main domain): a copy of the app's register screen (frontend/src/app/register.tsx),
 * with the same fields, checks and messages, plus registering with Google.
 */
export default function Register({ googleUrl }: RegisterProps) {
    const { errors } = usePage().props as { errors: Record<string, string> };

    const [voornaam, setVoornaam] = useState('');
    const [tussenvoegsels, setTussenvoegsels] = useState('');
    const [achternaam, setAchternaam] = useState('');
    const [email, setEmail] = useState('');
    const [wachtwoord, setWachtwoord] = useState('');
    const [wachtwoordConfirmation, setWachtwoordConfirmation] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Like the app: my own check first, otherwise the server's first validation error.
    const melding = error ?? Object.values(errors ?? {})[0] ?? null;

    const handleRegister = (e: React.FormEvent) => {
        e.preventDefault();

        if (!voornaam || !achternaam || !email || !wachtwoord || !wachtwoordConfirmation) {
            setError('Vul a.u.b. alle verplichte velden in.');
            return;
        }

        if (wachtwoord !== wachtwoordConfirmation) {
            setError('Wachtwoorden komen niet overeen.');
            return;
        }

        if (wachtwoord.length < 8) {
            setError('Het wachtwoord moet minimaal 8 tekens bevatten.');
            return;
        }

        setError(null);
        setIsSubmitting(true);

        // On success the server logs me in and sends me back to where I came from (e.g. the tickets).
        router.post('/register', {
            voornaam,
            tussenvoegsels: tussenvoegsels || undefined,
            achternaam,
            email,
            wachtwoord,
        }, {
            onFinish: () => setIsSubmitting(false),
        });
    };

    return (
        <AuthLayout title="Account aanmaken" kop="Account aanmaken" onderkop="Vul je gegevens in om je te registreren bij LagaPay">
            {melding && <FormMelding fout>{melding}</FormMelding>}

            <form onSubmit={handleRegister} className="flex flex-col gap-4" noValidate>
                <label>
                    <span className={veldLabel}>Voornaam *</span>
                    <input id="voornaam" type="text" className={veld} placeholder="Voornaam" value={voornaam} onChange={(e) => setVoornaam(e.target.value)} autoComplete="given-name" />
                </label>

                <label>
                    <span className={veldLabel}>Tussenvoegsel</span>
                    <input id="tussenvoegsels" type="text" className={veld} placeholder="Tussenvoegsel (bijv. van, de)" value={tussenvoegsels} onChange={(e) => setTussenvoegsels(e.target.value)} autoComplete="additional-name" />
                </label>

                <label>
                    <span className={veldLabel}>Achternaam *</span>
                    <input id="achternaam" type="text" className={veld} placeholder="Achternaam" value={achternaam} onChange={(e) => setAchternaam(e.target.value)} autoComplete="family-name" />
                </label>

                <label>
                    <span className={veldLabel}>E-mailadres *</span>
                    <input id="email" type="email" className={veld} placeholder="naam@voorbeeld.nl" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                </label>

                <div>
                    <label htmlFor="wachtwoord" className={veldLabel}>Wachtwoord *</label>
                    <div className="relative">
                        <input
                            id="wachtwoord"
                            type={showPassword ? 'text' : 'password'}
                            className={`${veld} pr-20`}
                            placeholder="••••••••"
                            value={wachtwoord}
                            onChange={(e) => setWachtwoord(e.target.value)}
                            autoComplete="new-password"
                        />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 px-4 text-sm text-ocean-zacht hover:text-ocean-tekst">
                            {showPassword ? 'Verberg' : 'Toon'}
                        </button>
                    </div>
                </div>

                <label>
                    <span className={veldLabel}>Bevestig wachtwoord *</span>
                    <input type={showPassword ? 'text' : 'password'} className={veld} placeholder="••••••••" value={wachtwoordConfirmation} onChange={(e) => setWachtwoordConfirmation(e.target.value)} autoComplete="new-password" />
                </label>

                <button type="submit" disabled={isSubmitting} className={hoofdKnop}>
                    {isSubmitting ? <Spinner /> : 'Account aanmaken'}
                </button>
            </form>

            <GoogleKnop href={googleUrl} label="Registreren met Google" />

            <p className="text-center text-ocean-zacht">
                Al een account? <a href="/login" className={link}>Inloggen</a>
            </p>
        </AuthLayout>
    );
}
