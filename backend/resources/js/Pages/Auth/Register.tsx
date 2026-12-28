import React, { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import AuthLayout, { Spinner, hoofdKnop, link, veld, veldFout, veldLabel } from '../../Components/Auth/AuthLayout';

export default function Register() {
    const { errors } = usePage().props as { errors: Record<string, string> };

    const [voornaam, setVoornaam] = useState('');
    const [achternaam, setAchternaam] = useState('');
    const [email, setEmail] = useState('');
    const [wachtwoord, setWachtwoord] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        router.post('/register', {
            voornaam,
            achternaam,
            email,
            wachtwoord,
        }, {
            onFinish: () => setIsLoading(false),
        });
    };

    return (
        <AuthLayout title="Account aanmaken" kop="Account aanmaken" onderkop="Vul je gegevens in om een LagaPay account aan te maken">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <label>
                    <span className={veldLabel}>Voornaam</span>
                    <input type="text" autoComplete="given-name" value={voornaam} onChange={(e) => setVoornaam(e.target.value)} className={veld} />
                    {errors.voornaam && <span className={veldFout}>{errors.voornaam}</span>}
                </label>

                <label>
                    <span className={veldLabel}>Achternaam</span>
                    <input type="text" autoComplete="family-name" value={achternaam} onChange={(e) => setAchternaam(e.target.value)} className={veld} />
                    {errors.achternaam && <span className={veldFout}>{errors.achternaam}</span>}
                </label>

                <label>
                    <span className={veldLabel}>E-mailadres</span>
                    <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={veld} />
                    {errors.email && <span className={veldFout}>{errors.email}</span>}
                </label>

                <label>
                    <span className={veldLabel}>Wachtwoord</span>
                    <input type="password" autoComplete="new-password" value={wachtwoord} onChange={(e) => setWachtwoord(e.target.value)} className={veld} />
                    {errors.wachtwoord && <span className={veldFout}>{errors.wachtwoord}</span>}
                </label>

                <button type="submit" disabled={isLoading} className={hoofdKnop}>
                    {isLoading ? <Spinner /> : 'Account aanmaken'}
                </button>
            </form>

            <p className="text-center text-ocean-zacht">
                Al een account? <a href="/login" className={link}>Inloggen</a>
            </p>
        </AuthLayout>
    );
}
