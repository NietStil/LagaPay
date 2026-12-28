import React from 'react';
import BeheerLayout from '../Layouts/BeheerLayout';
import { StatusBadge, evenementStatus } from '../../Components/Evenementen/EvenementStatus';
import { euro, getal, kaart, th, td, LegeRij, volledigeNaam } from '../../Components/Beheer/BeheerOnderdelen';
import type { BeheerEvenement } from './types';

interface Props {
    totalen: {
        gebruikers: number;
        organisatoren: number;
        admins: number;
        verwijderd: number;
        evenementen: number;
        evenementen_open: number;
        evenementen_gepland: number;
        groepen: number;
        transacties: number;
        opwaarderingen: number;
        opgewaardeerd_euro: number;
    };
    recent: {
        gebruikers_7: number;
        gebruikers_30: number;
        transacties_7: number;
        transacties_30: number;
        opgewaardeerd_7: number;
        opgewaardeerd_30: number;
    };
    perEvenement: BeheerEvenement[];
}

function Tegel({ label, waarde, onder }: { label: string; waarde: string; onder: string }) {
    return (
        <div className={`${kaart} p-5`}>
            <p className="text-xs font-semibold text-ocean-zacht">{label}</p>
            <p className="text-2xl font-bold text-ocean-tekst mt-1">{waarde}</p>
            <p className="text-xs text-ocean-zacht mt-1">{onder}</p>
        </div>
    );
}

export default function Statistieken({ totalen, recent, perEvenement }: Props) {
    return (
        <BeheerLayout titel="Statistieken">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <Tegel
                    label="Gebruikers"
                    waarde={getal(totalen.gebruikers)}
                    onder={`${getal(totalen.organisatoren)} organisatoren · ${getal(totalen.admins)} admins · ${getal(totalen.verwijderd)} verwijderd`}
                />
                <Tegel
                    label="Evenementen"
                    waarde={getal(totalen.evenementen)}
                    onder={`${getal(totalen.evenementen_open)} open · ${getal(totalen.evenementen_gepland)} gepland · ${getal(totalen.evenementen - totalen.evenementen_open - totalen.evenementen_gepland)} gesloten`}
                />
                <Tegel label="Opgewaardeerd" waarde={euro(totalen.opgewaardeerd_euro)} onder={`${getal(totalen.opwaarderingen)} betaalde opwaarderingen`} />
                <Tegel label="Transacties" waarde={getal(totalen.transacties)} onder={`${getal(recent.transacties_30)} in de laatste 30 dagen`} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className={`${kaart} overflow-hidden lg:col-span-2`}>
                    <h3 className="px-5 pt-4 pb-2 text-sm font-bold text-ocean-tekst">Per evenement</h3>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="border-b border-ocean-lijn">
                                <tr>
                                    <th className={th}>Evenement</th>
                                    <th className={th}>Deelnemers</th>
                                    <th className={th}>Transacties</th>
                                    <th className={th}>Opgewaardeerd</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-ocean-lijn/70">
                                {perEvenement.length === 0 && <LegeRij kolommen={4} tekst="Er zijn nog geen evenementen." />}
                                {perEvenement.map((e) => (
                                    <tr key={e.id} className="hover:bg-ocean-lijn/30">
                                        <td className={td}>
                                            <span className="font-semibold text-ocean-tekst">{e.naam}</span>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <StatusBadge status={evenementStatus(e)} />
                                                <span className="text-xs text-ocean-zacht">{e.organisator ? volledigeNaam(e.organisator) : '—'}</span>
                                            </div>
                                        </td>
                                        <td className={td}>{getal(e.deelnemers_count)}</td>
                                        <td className={td}>{getal(e.transacties_count)}</td>
                                        <td className={td}>{euro(e.opgewaardeerd)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className={`${kaart} p-5 h-fit`}>
                    <h3 className="text-sm font-bold text-ocean-tekst mb-3">Recent</h3>
                    <dl className="divide-y divide-ocean-lijn/70 text-sm">
                        {[
                            ['Nieuwe gebruikers', getal(recent.gebruikers_7), getal(recent.gebruikers_30)],
                            ['Transacties', getal(recent.transacties_7), getal(recent.transacties_30)],
                            ['Opgewaardeerd', euro(recent.opgewaardeerd_7), euro(recent.opgewaardeerd_30)],
                        ].map(([label, zeven, dertig]) => (
                            <div key={label} className="py-2.5">
                                <dt className="text-ocean-zacht">{label}</dt>
                                <dd className="flex justify-between mt-0.5 text-ocean-tekst">
                                    <span>
                                        {zeven} <span className="text-ocean-zacht text-xs">7 dagen</span>
                                    </span>
                                    <span>
                                        {dertig} <span className="text-ocean-zacht text-xs">30 dagen</span>
                                    </span>
                                </dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </div>
        </BeheerLayout>
    );
}
