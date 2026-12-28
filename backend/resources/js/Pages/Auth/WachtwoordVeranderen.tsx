import React, { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import AuthLayout, { FormMelding, Spinner, hoofdKnop, link, veld, veldFout, veldLabel } from '../../Components/Auth/AuthLayout';

interface WachtwoordVeranderenProps {
    token: string;
    email: string;
}

export default function WachtwoordVeranderen({ token, email }: WachtwoordVeranderenProps) {
    const { errors } = usePage().props as { errors: Record<string, string> };

    const [wachtwoord, setWachtwoord] = useState('');
    const [bevestiging, setBevestiging] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        router.post('/wachtwoord-veranderen', {
            token,
            email,
            wachtwoord,
            wachtwoord_confirmation: bevestiging,
        }, {
            onFinish: () => setIsLoading(false),
        });
    };

    const soort = showPassword ? 'text' : 'password';

    return (
        <AuthLayout
            title="Nieuw wachtwoord"
            kop="Nieuw wachtwoord"
            onderkop={<>Kies een nieuw wachtwoord voor <span className="font-semibold text-ocean-tekst break-all">{email}</span></>}
        >
            {/* Invalid or expired link */}
            {errors.email && (
                <FormMelding fout>
                    {errors.email}{' '}
                    <a href="/wachtwoord-vergeten" className="underline">Vraag een nieuwe link aan</a>
                </FormMelding>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-[18px]">
                <div>
                    <label htmlFor="wachtwoord" className={veldLabel}>Nieuw wachtwoord</label>
                    <div className="relative">
                        <input
                            id="wachtwoord"
                            type={soort}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            value={wachtwoord}
                            onChange={(e) => setWachtwoord(e.target.value)}
                            placeholder="Minimaal 8 tekens"
                            className={`${veld} pr-20`}
                        />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 px-4 text-sm text-ocean-zacht hover:text-ocean-tekst">
                            {showPassword ? 'Verberg' : 'Toon'}
                        </button>
                    </div>
                    {errors.wachtwoord && <span className={veldFout}>{errors.wachtwoord}</span>}
                </div>

                <label>
                    <span className={veldLabel}>Bevestig wachtwoord</span>
                    <input type={soort} required autoComplete="new-password" value={bevestiging} onChange={(e) => setBevestiging(e.target.value)} placeholder="Herhaal je nieuwe wachtwoord" className={veld} />
                </label>

                <button type="submit" disabled={isLoading} className={hoofdKnop}>
                    {isLoading ? <Spinner /> : 'Wachtwoord opslaan'}
                </button>
            </form>

            <p className="text-center text-ocean-zacht">
                Weet je je wachtwoord weer? <a href="/login" className={link}>Inloggen</a>
            </p>
        </AuthLayout>
    );
}
