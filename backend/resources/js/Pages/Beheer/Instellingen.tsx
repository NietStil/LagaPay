import React from 'react';
import { useForm } from '@inertiajs/react';
import BeheerLayout from '../Layouts/BeheerLayout';
import { StatusBadge, evenementStatus } from '../../Components/Evenementen/EvenementStatus';
import { OpenSchakelaar, Rol, RolKiezer, datum, invoer, kaart, volledigeNaam } from '../../Components/Beheer/BeheerOnderdelen';
import type { BeheerGebruiker } from './types';

interface Props {
    beheerders: BeheerGebruiker[];
    evenementen: { id: number; naam: string; open: boolean; start_datum: string | null; eind_datum: string | null }[];
    rollen: Rol[];
}

export default function Instellingen({ beheerders, evenementen, rollen }: Props) {
    const form = useForm<{ email: string; rol: Rol }>({ email: '', rol: 'organizator' });

    const geefRol = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/beheer/rollen', { preserveScroll: true, onSuccess: () => form.reset('email') });
    };

    return (
        <BeheerLayout titel="Instellingen">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                <section className={`${kaart} p-5 space-y-4`}>
                    <div>
                        <h3 className="text-sm font-bold text-ocean-tekst">Rollen</h3>
                        <p className="text-xs text-ocean-zacht mt-0.5">Organisatoren gebruiken het dashboard, admins ook deze pagina's. Je eigen rol staat vast.</p>
                    </div>

                    <form onSubmit={geefRol} className="flex flex-wrap gap-2">
                        <input
                            type="email"
                            required
                            value={form.data.email}
                            onChange={(e) => form.setData('email', e.target.value)}
                            placeholder="naam@voorbeeld.nl"
                            className={`${invoer} flex-1 min-w-[180px]`}
                            aria-label="E-mailadres"
                        />
                        <select
                            value={form.data.rol}
                            onChange={(e) => form.setData('rol', e.target.value as Rol)}
                            className="bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst px-3 py-2 focus:outline-none focus:border-ocean-accent"
                            aria-label="Rol"
                        >
                            {rollen.map((r) => (
                                <option key={r} value={r}>
                                    {r}
                                </option>
                            ))}
                        </select>
                        <button type="submit" disabled={form.processing} className="px-4 py-2 rounded-xl bg-ocean-accent hover:bg-ocean-accent/85 text-sm font-semibold text-ocean-bg disabled:opacity-50">
                            Rol geven
                        </button>
                    </form>
                    {form.errors.email && <p className="text-xs text-rose-300">{form.errors.email}</p>}

                    <ul className="divide-y divide-ocean-lijn/70">
                        {beheerders.map((g) => (
                            <li key={g.id} className="flex items-center justify-between gap-3 py-2.5">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-ocean-tekst truncate">{volledigeNaam(g)}</p>
                                    <p className="text-xs text-ocean-zacht truncate">{g.email}</p>
                                </div>
                                <RolKiezer gebruiker={g} />
                            </li>
                        ))}
                    </ul>
                </section>

                <section className={`${kaart} p-5 space-y-4`}>
                    <div>
                        <h3 className="text-sm font-bold text-ocean-tekst">Evenementen open/dicht</h3>
                        <p className="text-xs text-ocean-zacht mt-0.5">Sluiten logt alle terminals van het evenement uit.</p>
                    </div>
                    <ul className="divide-y divide-ocean-lijn/70">
                        {evenementen.length === 0 && <li className="py-6 text-center text-sm text-ocean-zacht">Er zijn nog geen evenementen.</li>}
                        {evenementen.map((e) => (
                            <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-ocean-tekst truncate">{e.naam}</p>
                                    <p className="text-xs text-ocean-zacht flex items-center gap-2">
                                        <StatusBadge status={evenementStatus(e)} />
                                        {datum(e.start_datum)} – {datum(e.eind_datum)}
                                    </p>
                                </div>
                                <OpenSchakelaar evenement={e} />
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </BeheerLayout>
    );
}
