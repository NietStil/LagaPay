import React from 'react';
import { useForm, usePage } from '@inertiajs/react';
import DashboardLayout from '../Layouts/DashboardLayout';
import { datum, invoer, kaart } from '../../Components/Beheer/BeheerOnderdelen';

interface Props {
    gegevens: {
        voornaam: string;
        tussenvoegsels: string | null;
        achternaam: string;
        email: string;
        rol: string;
        created_at: string | null;
    };
    /** False for a Google account without a wachtwoord: then no huidig wachtwoord is asked. */
    heeftWachtwoord: boolean;
}

function Veld({ label, fout, children }: { label: string; fout?: string; children: React.ReactNode }) {
    return (
        <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ocean-zacht">{label}</span>
            {children}
            {fout && <span className="block text-xs text-rose-300">{fout}</span>}
        </label>
    );
}

const knop = 'px-4 py-2 rounded-xl bg-ocean-accent hover:bg-ocean-accent/85 text-sm font-semibold text-ocean-bg disabled:opacity-50';

/** Account (/dashboard/account): an organisator's status, abonnement (placeholder until Mollie), gegevens and wachtwoord. */
export default function Account({ gegevens, heeftWachtwoord }: Props) {
    const status = (usePage().props as { status?: string | null }).status;

    const profiel = useForm({
        voornaam: gegevens.voornaam,
        tussenvoegsels: gegevens.tussenvoegsels ?? '',
        achternaam: gegevens.achternaam,
        email: gegevens.email,
    });

    const wachtwoord = useForm({ huidig_wachtwoord: '', wachtwoord: '', wachtwoord_confirmation: '' });

    const slaProfielOp = (e: React.FormEvent) => {
        e.preventDefault();
        profiel.put('/dashboard/account', { preserveScroll: true });
    };

    const wijzigWachtwoord = (e: React.FormEvent) => {
        e.preventDefault();
        wachtwoord.put('/dashboard/account/wachtwoord', { preserveScroll: true, onSuccess: () => wachtwoord.reset() });
    };

    return (
        <DashboardLayout>
            <div className="w-full lg:px-[10%] space-y-6">
                <div className="pb-4 border-b border-ocean-lijn/80">
                    <h2 className="text-xl font-bold text-ocean-tekst tracking-tight">Account</h2>
                </div>

                {status && <div className="rounded-xl border border-ocean-accent/60 bg-ocean-accent/15 px-4 py-3 text-sm text-ocean-tekst">{status}</div>}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                    <section className={`${kaart} p-5 space-y-3 lg:col-start-1 lg:row-start-1`}>
                        <h3 className="text-sm font-bold text-ocean-tekst">Organisator-account</h3>
                        <dl className="divide-y divide-ocean-lijn/70 text-sm">
                            <div className="flex justify-between gap-3 py-2.5">
                                <dt className="text-ocean-zacht">Status</dt>
                                <dd>
                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-ocean-accent/15 text-ocean-accent border-ocean-accent">Organisator actief</span>
                                </dd>
                            </div>
                            <div className="flex justify-between gap-3 py-2.5">
                                <dt className="text-ocean-zacht">Lid sinds</dt>
                                {/* Accounts made before created_at was kept have no date. */}
                                <dd className="text-ocean-tekst">{gegevens.created_at ? datum(gegevens.created_at) : <span className="text-ocean-zacht">Onbekend</span>}</dd>
                            </div>
                        </dl>
                    </section>

                    <section id="abonnement" className={`${kaart} p-5 space-y-3 lg:col-start-1 lg:row-start-2`}>
                        <div className="flex items-center justify-between gap-3">
                            <h3 className="text-sm font-bold text-ocean-tekst">Mijn abonnement</h3>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full border text-ocean-zacht border-ocean-rand">Binnenkort</span>
                        </div>
                        <dl className="divide-y divide-ocean-lijn/70 text-sm">
                            <div className="flex justify-between gap-3 py-2.5">
                                <dt className="text-ocean-zacht">Huidig abonnement</dt>
                                <dd className="text-ocean-tekst text-right">Geen, je account is door LagaPay geactiveerd</dd>
                            </div>
                            <div className="flex justify-between gap-3 py-2.5">
                                <dt className="text-ocean-zacht">Volgende betaling</dt>
                                <dd className="text-ocean-zacht">—</dd>
                            </div>
                            <div className="flex justify-between gap-3 py-2.5">
                                <dt className="text-ocean-zacht">Facturen</dt>
                                <dd className="text-ocean-zacht">Nog geen facturen</dd>
                            </div>
                        </dl>
                        <p className="text-xs text-ocean-zacht">Straks kies en betaal je hier je abonnement, en vind je je facturen terug.</p>
                    </section>

                    <section className={`${kaart} p-5 lg:col-start-2 lg:row-start-1`}>
                        <form onSubmit={slaProfielOp} className="space-y-4">
                            <h3 className="text-sm font-bold text-ocean-tekst">Gegevens</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <Veld label="Voornaam" fout={profiel.errors.voornaam}>
                                    <input value={profiel.data.voornaam} onChange={(e) => profiel.setData('voornaam', e.target.value)} className={invoer} required />
                                </Veld>
                                <Veld label="Tussenvoegsels" fout={profiel.errors.tussenvoegsels}>
                                    <input value={profiel.data.tussenvoegsels} onChange={(e) => profiel.setData('tussenvoegsels', e.target.value)} className={invoer} />
                                </Veld>
                                <Veld label="Achternaam" fout={profiel.errors.achternaam}>
                                    <input value={profiel.data.achternaam} onChange={(e) => profiel.setData('achternaam', e.target.value)} className={invoer} required />
                                </Veld>
                            </div>
                            <Veld label="E-mailadres" fout={profiel.errors.email}>
                                <input type="email" value={profiel.data.email} onChange={(e) => profiel.setData('email', e.target.value)} className={invoer} required />
                            </Veld>
                            <button type="submit" disabled={profiel.processing} className={knop}>
                                Opslaan
                            </button>
                        </form>
                    </section>

                    <section className={`${kaart} p-5 lg:col-start-2 lg:row-start-2`}>
                        <form onSubmit={wijzigWachtwoord} className="space-y-4">
                            <h3 className="text-sm font-bold text-ocean-tekst">{heeftWachtwoord ? 'Wachtwoord wijzigen' : 'Wachtwoord instellen'}</h3>
                            {heeftWachtwoord && (
                                <Veld label="Huidig wachtwoord" fout={wachtwoord.errors.huidig_wachtwoord}>
                                    <input
                                        type="password"
                                        autoComplete="current-password"
                                        value={wachtwoord.data.huidig_wachtwoord}
                                        onChange={(e) => wachtwoord.setData('huidig_wachtwoord', e.target.value)}
                                        className={invoer}
                                    />
                                </Veld>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <Veld label="Nieuw wachtwoord" fout={wachtwoord.errors.wachtwoord}>
                                    <input
                                        type="password"
                                        autoComplete="new-password"
                                        value={wachtwoord.data.wachtwoord}
                                        onChange={(e) => wachtwoord.setData('wachtwoord', e.target.value)}
                                        className={invoer}
                                        minLength={8}
                                        required
                                    />
                                </Veld>
                                <Veld label="Herhaal nieuw wachtwoord">
                                    <input
                                        type="password"
                                        autoComplete="new-password"
                                        value={wachtwoord.data.wachtwoord_confirmation}
                                        onChange={(e) => wachtwoord.setData('wachtwoord_confirmation', e.target.value)}
                                        className={invoer}
                                        required
                                    />
                                </Veld>
                            </div>
                            <button type="submit" disabled={wachtwoord.processing} className={knop}>
                                {heeftWachtwoord ? 'Wachtwoord wijzigen' : 'Wachtwoord instellen'}
                            </button>
                        </form>
                    </section>
                </div>
            </div>
        </DashboardLayout>
    );
}
