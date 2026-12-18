import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import BeheerLayout from '../Layouts/BeheerLayout';
import { Chevron, Laden, LegeRij, OpenSchakelaar, UitklapPaneel, Zoekveld, datum, euro, getal, kaart, td, th, useDetails, volledigeNaam } from '../../Components/Beheer/BeheerOnderdelen';
import { StatusBadge, evenementStatus } from '../../Components/Evenementen/EvenementStatus';
import type { BeheerEvenement } from './types';

type Sorteer = 'status' | 'organisator' | 'datum';

interface Props {
    evenementen: BeheerEvenement[];
    filters: { zoek: string; sorteer: Sorteer };
}

interface TicketSoort {
    id: number;
    naam: string;
    prijs: string | number;
    munten: number | null;
    capaciteit: number | null;
    verkocht: number;
    gebruikt: number;
}

const KOLOMMEN = 8;

export default function Evenementen({ evenementen, filters }: Props) {
    const [openId, setOpenId] = useState<number | null>(null);

    const sorteer = (waarde: string) =>
        router.get('/beheer/evenementen', { zoek: filters.zoek || undefined, sorteer: waarde === 'status' ? undefined : waarde }, { preserveState: true, replace: true });

    return (
        <BeheerLayout
            titel="Alle evenementen"
            acties={
                <div className="flex flex-wrap gap-2">
                    <Zoekveld pad="/beheer/evenementen" waarde={filters.zoek} filters={{ sorteer: filters.sorteer === 'status' ? undefined : filters.sorteer }} placeholder="Zoek op naam…" />
                    <select
                        value={filters.sorteer}
                        onChange={(e) => sorteer(e.target.value)}
                        className="bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-zinc-200 px-3 py-2 focus:outline-none focus:border-purple-500"
                        aria-label="Sorteer"
                    >
                        <option value="status">Sorteer: open eerst</option>
                        <option value="organisator">Sorteer: organisator</option>
                        <option value="datum">Sorteer: datum</option>
                    </select>
                </div>
            }
        >
            <div className={`${kaart} overflow-hidden`}>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="border-b border-zinc-800">
                            <tr>
                                <th className={th}>Open</th>
                                <th className={th}>Evenement</th>
                                <th className={th}>Organisator</th>
                                <th className={th}>Datum</th>
                                <th className={th}>Deelnemers</th>
                                <th className={th}>Groepen</th>
                                <th className={th}>Transacties</th>
                                <th className={th}>Opgewaardeerd</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70">
                            {evenementen.length === 0 && <LegeRij kolommen={KOLOMMEN} tekst="Geen evenementen gevonden." />}
                            {evenementen.map((e) => (
                                <EvenementRij key={e.id} evenement={e} open={openId === e.id} wissel={() => setOpenId(openId === e.id ? null : e.id)} />
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </BeheerLayout>
    );
}

function EvenementRij({ evenement: e, open, wissel }: { evenement: BeheerEvenement; open: boolean; wissel: () => void }) {
    const details = useDetails<{ tickets: TicketSoort[] }>(open ? `/beheer/evenementen/${e.id}/tickets` : null);

    return (
        <>
            <tr onClick={wissel} className={`cursor-pointer select-none transition-colors ${open ? 'bg-zinc-900/90 border-l-4 border-l-purple-500' : 'hover:bg-zinc-800/30'}`}>
                <td className={td} onClick={(ev) => ev.stopPropagation()}>
                    <OpenSchakelaar evenement={e} />
                </td>
                <td className={td}>
                    <span className="flex items-center gap-2">
                        <Chevron open={open} />
                        <span className="font-semibold text-white">{e.naam}</span>
                        <StatusBadge status={evenementStatus(e)} />
                    </span>
                </td>
                <td className={td}>
                    {e.organisator ? <span className={e.organisator.verwijderd_op ? 'text-zinc-500 line-through' : ''}>{volledigeNaam(e.organisator)}</span> : '—'}
                </td>
                <td className={`${td} text-zinc-400 whitespace-nowrap`}>
                    {datum(e.start_datum)} – {datum(e.eind_datum)}
                </td>
                <td className={td}>{getal(e.deelnemers_count)}</td>
                <td className={td}>{getal(e.groepen_count)}</td>
                <td className={td}>{getal(e.transacties_count)}</td>
                <td className={td}>{euro(e.opgewaardeerd)}</td>
            </tr>

            {open && (
                <UitklapPaneel kolommen={KOLOMMEN}>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">Tickets</p>
                    {!details.data ? (
                        <Laden fout={details.fout} />
                    ) : details.data.tickets.length === 0 ? (
                        <p className="text-xs text-zinc-500 py-2">Dit evenement heeft geen tickets.</p>
                    ) : (
                        <ul className="divide-y divide-zinc-800/70 max-w-2xl">
                            {details.data.tickets.map((t) => (
                                <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                                    <span className="text-zinc-200">
                                        <span className="font-semibold text-white">{t.naam}</span> · {euro(t.prijs)}
                                        {t.munten ? <span className="text-zinc-400"> · {getal(t.munten)} munten</span> : null}
                                    </span>
                                    <span className="text-zinc-400 whitespace-nowrap">
                                        {getal(t.verkocht)}
                                        {t.capaciteit ? ` / ${getal(t.capaciteit)}` : ''} verkocht · {getal(t.gebruikt)} gebruikt
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </UitklapPaneel>
            )}
        </>
    );
}
