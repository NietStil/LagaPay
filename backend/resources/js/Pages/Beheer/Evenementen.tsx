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
                        className="bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst px-3 py-2 focus:outline-none focus:border-ocean-accent"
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
                        <thead className="border-b border-ocean-lijn">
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
                        <tbody className="divide-y divide-ocean-lijn/70">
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
            <tr onClick={wissel} className={`cursor-pointer select-none transition-colors ${open ? 'bg-ocean-vlak/90 border-l-4 border-l-ocean-accent' : 'hover:bg-ocean-lijn/30'}`}>
                <td className={td} onClick={(ev) => ev.stopPropagation()}>
                    <OpenSchakelaar evenement={e} />
                </td>
                <td className={td}>
                    <span className="flex items-center gap-2">
                        <Chevron open={open} />
                        <span className="font-semibold text-ocean-tekst">{e.naam}</span>
                        <StatusBadge status={evenementStatus(e)} />
                    </span>
                </td>
                <td className={td}>
                    {e.organisator ? <span className={e.organisator.verwijderd_op ? 'text-ocean-zacht line-through' : ''}>{volledigeNaam(e.organisator)}</span> : '—'}
                </td>
                <td className={`${td} text-ocean-zacht whitespace-nowrap`}>
                    {datum(e.start_datum)} – {datum(e.eind_datum)}
                </td>
                <td className={td}>{getal(e.deelnemers_count)}</td>
                <td className={td}>{getal(e.groepen_count)}</td>
                <td className={td}>{getal(e.transacties_count)}</td>
                <td className={td}>{euro(e.opgewaardeerd)}</td>
            </tr>

            {open && (
                <UitklapPaneel kolommen={KOLOMMEN}>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ocean-zacht mb-1">Tickets</p>
                    {!details.data ? (
                        <Laden fout={details.fout} />
                    ) : details.data.tickets.length === 0 ? (
                        <p className="text-xs text-ocean-zacht py-2">Dit evenement heeft geen tickets.</p>
                    ) : (
                        <ul className="divide-y divide-ocean-lijn/70 max-w-2xl">
                            {details.data.tickets.map((t) => (
                                <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                                    <span className="text-ocean-tekst">
                                        <span className="font-semibold text-ocean-tekst">{t.naam}</span> · {euro(t.prijs)}
                                        {t.munten ? <span className="text-ocean-zacht"> · {getal(t.munten)} munten</span> : null}
                                    </span>
                                    <span className="text-ocean-zacht whitespace-nowrap">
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
