import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import BeheerLayout from '../Layouts/BeheerLayout';
import { bevestig } from '../../Components/Bevestig';
import {
    Bladeren,
    Chevron,
    Laden,
    LegeRij,
    Paginering,
    TransactieGeschiedenis,
    TransactiePagina,
    UitklapPaneel,
    Zoekveld,
    datum,
    getal,
    kaart,
    rodeKnop,
    td,
    th,
    useDetails,
} from '../../Components/Beheer/BeheerOnderdelen';

interface BeheerGroep {
    id: number;
    naam: string;
    code: string | null;
    created_at: string | null;
    evenement_id: number;
    evenement: { id: number; naam: string } | null;
    gebruikers_count: number;
    transacties_count: number;
    munten_sum_hoeveelheid: string | number | null;
}

interface GroepDetails {
    saldo: number;
    leden: { id: number; naam: string; email: string; geblokkeerd: boolean; munten_gekocht: number; aandeel: number }[];
    transacties: TransactiePagina;
}

interface Props {
    groepen: Paginering<BeheerGroep>;
    filters: { zoek: string };
}

const KOLOMMEN = 7;

export default function Groepen({ groepen, filters }: Props) {
    const [openId, setOpenId] = useState<number | null>(null);

    return (
        <BeheerLayout titel="Groepen" acties={<Zoekveld pad="/beheer/groepen" waarde={filters.zoek} placeholder="Zoek op groep, evenement of persoon…" />}>
            <div className={`${kaart} overflow-hidden`}>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="border-b border-zinc-800">
                            <tr>
                                <th className={th}>Groep</th>
                                <th className={th}>Evenement</th>
                                <th className={th}>Code</th>
                                <th className={th}>Leden</th>
                                <th className={th}>Transacties</th>
                                <th className={th}>Munten</th>
                                <th className={th}>Aangemaakt</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70">
                            {groepen.data.length === 0 && <LegeRij kolommen={KOLOMMEN} tekst="Geen groepen gevonden." />}
                            {groepen.data.map((g) => (
                                <GroepRij key={g.id} groep={g} open={openId === g.id} wissel={() => setOpenId(openId === g.id ? null : g.id)} />
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <Bladeren pagina={groepen} />
        </BeheerLayout>
    );
}

function GroepRij({ groep: g, open, wissel }: { groep: BeheerGroep; open: boolean; wissel: () => void }) {
    const details = useDetails<GroepDetails>(open ? `/beheer/groepen/${g.id}/details` : null);

    const uitGroep = async (lid: GroepDetails['leden'][number]) => {
        const ok = await bevestig('Uit groep halen', `${lid.naam} gaat uit ${g.naam}. De munten die al in de groep zitten blijven daar.`, { bevestigLabel: 'Uit groep halen', destructief: true });
        if (ok) router.delete(`/beheer/groepen/${g.id}/leden/${lid.id}`, { preserveScroll: true, preserveState: true, onSuccess: () => details.herlaad() });
    };

    return (
        <>
            <tr onClick={wissel} className={`cursor-pointer select-none transition-colors ${open ? 'bg-zinc-900/90 border-l-4 border-l-purple-500' : 'hover:bg-zinc-800/30'}`}>
                <td className={td}>
                    <span className="flex items-center gap-2 font-semibold text-white">
                        <Chevron open={open} />
                        {g.naam}
                    </span>
                </td>
                <td className={td}>{g.evenement?.naam ?? '—'}</td>
                <td className={`${td} font-mono text-xs text-zinc-400`}>{g.code ?? '—'}</td>
                <td className={td}>{getal(g.gebruikers_count)}</td>
                <td className={td}>{getal(g.transacties_count)}</td>
                <td className={`${td} font-semibold text-emerald-400`}>{getal(g.munten_sum_hoeveelheid)}</td>
                <td className={`${td} text-zinc-500`}>{datum(g.created_at)}</td>
            </tr>

            {open && (
                <UitklapPaneel kolommen={KOLOMMEN}>
                    {!details.data ? (
                        <Laden fout={details.fout} />
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                            <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                                    Leden · saldo groep <span className="text-emerald-400">{getal(details.data.saldo)} munten</span>
                                </p>
                                {details.data.leden.length === 0 ? (
                                    <p className="text-xs text-zinc-500 py-2">Deze groep heeft geen leden meer.</p>
                                ) : (
                                    <ul className="divide-y divide-zinc-800/70">
                                        {details.data.leden.map((lid) => (
                                            <li key={lid.id} className="flex items-center justify-between gap-3 py-2">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-white truncate">
                                                        {lid.naam}
                                                        {lid.geblokkeerd && <span className="ml-2 px-1.5 py-0.5 rounded bg-red-950 text-rose-300 border border-red-900 text-[10px]">Account geblokkeerd</span>}
                                                    </p>
                                                    <p className="text-xs text-zinc-500 truncate">{lid.email}</p>
                                                </div>
                                                <div className="text-right text-xs whitespace-nowrap">
                                                    <p className="font-bold text-emerald-400">{getal(lid.aandeel)} munten</p>
                                                    <p className="text-zinc-500">{getal(lid.munten_gekocht)} gekocht</p>
                                                </div>
                                                <button type="button" className={rodeKnop} onClick={() => uitGroep(lid)}>
                                                    Uit groep
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                            <TransactieGeschiedenis
                                eerste={details.data.transacties}
                                leegTekst="Nog geen transacties in deze groep."
                                meerUrl={(voorId) => `/beheer/groepen/${g.id}/transacties?voor_id=${voorId}`}
                            />
                        </div>
                    )}
                </UitklapPaneel>
            )}
        </>
    );
}
