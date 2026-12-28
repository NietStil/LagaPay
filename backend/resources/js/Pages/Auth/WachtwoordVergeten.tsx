import React, { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import AuthLayout, { Spinner, hoofdKnop, link, veld, veldFout, veldLabel } from '../../Components/Auth/AuthLayout';

export default function WachtwoordVergeten() {
    const { errors } = usePage().props as { errors: Record<string, string> };

    const [email, setEmail] = useState('');
    const [isVerstuurd, setIsVerstuurd] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        router.post('/wachtwoord-vergeten', { email }, {
            preserveState: true,
            onSuccess: () => setIsVerstuurd(true),
            onFinish: () => setIsLoading(false),
        });
    };

    return (
        <AuthLayout title="Wachtwoord vergeten" kop="Wachtwoord vergeten" onderkop="Vul je e-mailadres in en we sturen je een link om je wachtwoord te herstellen">
            {isVerstuurd ? (
                <div className="flex flex-col items-start gap-3">
                    <h2 className="text-2xl font-bold [font-stretch:78%]">Controleer je inbox</h2>
                    <p className="text-ocean-zacht">
                        Als er een account bestaat voor <span className="font-semibold text-ocean-tekst break-all">{email}</span>, ontvang je binnen enkele
                        minuten een e-mail met een link om je wachtwoord te herstellen.
                    </p>
                    <button type="button" onClick={() => setIsVerstuurd(false)} className={link}>
                        Ander e-mailadres gebruiken
                    </button>
                </div>
            ) : (
                <form onSubmit={handleSubmit} className="flex flex-col gap-[18px]">
                    <label>
                        <span className={veldLabel}>E-mailadres</span>
                        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="naam@voorbeeld.nl" className={veld} />
                        {errors.email && <span className={veldFout}>{errors.email}</span>}
                    </label>

                    <button type="submit" disabled={isLoading} className={hoofdKnop}>
                        {isLoading ? <Spinner /> : 'Herstellink versturen'}
                    </button>
                </form>
            )}

            <p className="text-center text-ocean-zacht">
                Weet je je wachtwoord weer? <a href="/login" className={link}>Inloggen</a>
            </p>
        </AuthLayout>
    );
}
