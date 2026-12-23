import React, { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import GoogleKnop from '../../Components/Auth/GoogleKnop';
import AuthLayout, { FormMelding, Spinner, hoofdKnop, link, veld, veldFout, veldLabel } from '../../Components/Auth/AuthLayout';

interface LoginProps {
    /** Main domain (buying tickets): a different subtitle, Google login and a link to register. Unset on organisator.* */
    ondertitel?: string;
    registrerenUrl?: string;
    googleUrl?: string;
}

export default function Login({ ondertitel, registrerenUrl, googleUrl }: LoginProps) {
    const { errors, status } = usePage().props as { errors: Record<string, string>; status?: string | null };

    const [email, setEmail] = useState('');
    const [wachtwoord, setWachtwoord] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        router.post('/login', {
            email,
            wachtwoord,
            remember: rememberMe,
        }, {
            onFinish: () => setIsLoading(false),
        });
    };

    return (
        <AuthLayout title="Inloggen" kop="Welkom terug" onderkop={ondertitel ?? 'Log in met je LagaPay-account'}>
            {status && <FormMelding>{status}</FormMelding>}
            {errors.email && <FormMelding fout>{errors.email}</FormMelding>}

            <form onSubmit={handleSubmit} className="flex flex-col gap-[18px]">
                <label>
                    <span className={veldLabel}>E-mailadres</span>
                    <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="naam@voorbeeld.nl" className={veld} />
                </label>

                <div>
                    <label htmlFor="wachtwoord" className={veldLabel}>Wachtwoord</label>
                    <div className="relative">
                        <input
                            id="wachtwoord"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={wachtwoord}
                            onChange={(e) => setWachtwoord(e.target.value)}
                            placeholder="••••••••"
                            className={`${veld} pr-20`}
                        />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 px-4 text-sm text-ocean-zacht hover:text-ocean-tekst">
                            {showPassword ? 'Verberg' : 'Toon'}
                        </button>
                    </div>
                    {errors.wachtwoord && <span className={veldFout}>{errors.wachtwoord}</span>}
                </div>

                <div className="flex flex-wrap justify-between gap-2.5">
                    <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="w-[18px] h-[18px] accent-ocean-accent" />
                        Onthoud mij
                    </label>
                    <a href="/wachtwoord-vergeten" className={link}>Wachtwoord vergeten?</a>
                </div>

                <button type="submit" disabled={isLoading} className={hoofdKnop}>
                    {isLoading ? <Spinner /> : 'Inloggen'}
                </button>
            </form>

            {googleUrl && <GoogleKnop href={googleUrl} />}

            {registrerenUrl && (
                <p className="text-center text-ocean-zacht">
                    Nog geen account? <a href={registrerenUrl} className={link}>Registreren</a>
                </p>
            )}
        </AuthLayout>
    );
}
