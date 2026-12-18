import React from 'react';
import { Link } from '@inertiajs/react';
import DashboardLayout from '../Layouts/DashboardLayout';
import { datum, euro, getal, kaart } from '../../Components/Beheer/BeheerOnderdelen';
import { STATUS_LABEL, STATUS_TEKST, groepeerOpStatus } from '../../Components/Evenementen/EvenementStatus';

interface Props {
    totalen: {
        evenementen: number;
        evenementen_open: number;
        evenementen_gepland: number;
        deelnemers: number;
        opgewaardeerd: number;
        uitgegeven: number;
    };
    evenementen: {
        id: number;
        naam: string;
        open: boolean;
        start_datum: string | null;
        eind_datum: string | null;
        deelnemers_count: number;
        opgewaardeerd: string | number | null;
    }[];
}

/** A totals tile; with href the whole tile is a link. */
function Tegel({ label, waarde, onder, href }: { label: string; waarde: string; onder: string; href?: string }) {
    const inhoud = (
        <>
            <p className="text-xs font-semibold text-zinc-400">{label}</p>
            <p className="text-2xl font-bold text-white mt-1">{waarde}</p>
            <p className="text-xs text-zinc-500 mt-1">{onder}</p>
        </>
    );

    return href ? (
        <Link href={href} className={`${kaart} p-5 block hover:border-purple-800/60 transition-colors`}>
            {inhoud}
        </Link>
    ) : (
        <div className={`${kaart} p-5`}>{inhoud}</div>
    );
}

/** Overzicht (/dashboard): an organisator's start page with totals across their own evenementen. */
export default function Overzicht({ totalen, evenementen }: Props) {
    const groepen = groepeerOpStatus(evenementen);

    return (
        <DashboardLayout>
            <div className="w-full lg:px-[10%] space-y-6">
                <div className="pb-4 border-b border-zinc-800/80">
                    <h2 className="text-xl font-bold text-white tracking-tight">Overzicht</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <Tegel
                        label="Evenementen"
                        waarde={getal(totalen.evenementen)}
                        onder={`${getal(totalen.evenementen_open)} open · ${getal(totalen.evenementen_gepland)} gepland`}
                        href="/dashboard/evenementen"
                    />
                    <Tegel label="Deelnemers" waarde={getal(totalen.deelnemers)} onder="alle evenementen samen" />
                    <Tegel label="Opgewaardeerd" waarde={euro(totalen.opgewaardeerd)} onder="betaalde opwaarderingen" />
                    <Tegel label="Uitgegeven" waarde={getal(totalen.uitgegeven)} onder="munten aan de bar" />
                </div>

                <div className={`${kaart} p-5`}>
                    <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-bold text-white">Je evenementen</h3>
                        <Link href="/dashboard/evenementen" className="text-xs font-semibold text-purple-300 hover:text-purple-200">
                            Alle evenementen
                        </Link>
                    </div>

                    {evenementen.length === 0 ? (
                        <div className="py-8 text-center space-y-3">
                            <p className="text-sm text-zinc-400">Maak je eerste evenement om deelnemers, munten en verkopen te volgen.</p>
                            <Link href="/dashboard/evenementen" className="inline-block px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-sm font-semibold text-white">
                                Evenement maken
                            </Link>
                        </div>
                    ) : (
                        // One group per status (open, gepland, gesloten), with a line between the groups.
                        <div className="divide-y divide-zinc-700">
                            {groepen.map(({ status, lijst }) => (
                                <section key={status} className="py-3 first:pt-0 last:pb-0">
                                    <h4 className={`flex items-center gap-2 text-base font-bold mb-1 ${STATUS_TEKST[status].tekst}`}>
                                        {STATUS_LABEL[status]}
                                        <span className="px-1.5 py-0.5 rounded-md bg-zinc-800 text-[11px] font-semibold text-zinc-300">{lijst.length}</span>
                                    </h4>
                                    <ul className="divide-y divide-zinc-800/70">
                                        {lijst.map((e) => (
                                            <li key={e.id}>
                                                <Link href={`/dashboard/evenementen/${e.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 group">
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-semibold text-white truncate group-hover:text-purple-300">{e.naam}</p>
                                                        <p className="text-xs text-zinc-500 mt-1">
                                                            {datum(e.start_datum)} – {datum(e.eind_datum)}
                                                        </p>
                                                    </div>
                                                    <p className="text-sm text-zinc-400">
                                                        {getal(e.deelnemers_count)} deelnemers · {euro(e.opgewaardeerd)}
                                                    </p>
                                                </Link>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </DashboardLayout>
    );
}
