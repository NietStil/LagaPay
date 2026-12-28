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
    ROLLEN,
    RolKiezer,
    TransactieGeschiedenis,
    TransactiePagina,
    UitklapPaneel,
    VerwijderdBadge,
    Zoekveld,
    datum,
    getal,
    grijzeKnop,
    groeneKnop,
    kaart,
    rodeKnop,
    td,
    th,
    useDetails,
    volledigeNaam,
} from '../../Components/Beheer/BeheerOnderdelen';
import { StatusBadge, evenementStatus } from '../../Components/Evenementen/EvenementStatus';
import type { BeheerGebruiker } from './types';

interface Props {
    gebruikers: Paginering<BeheerGebruiker>;
    filters: { zoek: string; rol: string | null; status: string | null };
}

interface GebruikerEvenement {
    id: number;
    naam: string;
    open: boolean;
    start_datum: string | null;
    eind_datum: string | null;
    deelnemer: boolean;
    geblokkeerd: boolean;
    groep: { id: number; naam: string } | null;
    tickets: { naam: string; aantal: number; gebruikt: number }[];
    munten: { persoonlijk: number; groep: number | null };
    transacties: TransactiePagina;
}

interface GebruikerDetails {
    geblokkeerd_op: string | null;
    evenementen: GebruikerEvenement[];
}

const KOLOMMEN = 8;

export default function Gebruikers({ gebruikers, filters }: Props) {
    const [openId, setOpenId] = useState<number | null>(null);

    const filter = (sleutel: 'rol' | 'status', waarde: string) =>
        router.get('/beheer/gebruikers', { ...filters, [sleutel]: waarde || undefined, zoek: filters.zoek || undefined }, { preserveState: true, replace: true });

    const keuze = 'bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst px-3 py-2 focus:outline-none focus:border-ocean-accent';

    return (
        <BeheerLayout titel="Gebruikers">
            <div className="flex flex-wrap gap-3">
                <Zoekveld pad="/beheer/gebruikers" waarde={filters.zoek} filters={{ rol: filters.rol ?? undefined, status: filters.status ?? undefined }} placeholder="Zoek op naam, e-mail of id…" />
                <select value={filters.rol ?? ''} onChange={(e) => filter('rol', e.target.value)} className={keuze} aria-label="Filter op rol">
                    <option value="">Alle rollen</option>
                    {ROLLEN.map((r) => (
                        <option key={r} value={r}>
                            {r}
                        </option>
                    ))}
                </select>
                <select value={filters.status ?? ''} onChange={(e) => filter('status', e.target.value)} className={keuze} aria-label="Filter op status">
                    <option value="">Alle accounts</option>
                    <option value="actief">Alleen actief</option>
                    <option value="geblokkeerd">Alleen geblokkeerd</option>
                    <option value="verwijderd">Alleen verwijderd</option>
                </select>
            </div>

            <div className={`${kaart} overflow-hidden`}>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="border-b border-ocean-lijn">
                            <tr>
                                <th className={th}>Naam</th>
                                <th className={th}>E-mail</th>
                                <th className={th}>Rol</th>
                                <th className={th}>Evenementen</th>
                                <th className={th}>Groepen</th>
                                <th className={th}>Transacties</th>
                                <th className={th}>Aangemaakt</th>
                                <th className={`${th} text-right`}>Account</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-ocean-lijn/70">
                            {gebruikers.data.length === 0 && <LegeRij kolommen={KOLOMMEN} tekst="Geen gebruikers gevonden." />}
                            {gebruikers.data.map((g) => (
                                <GebruikerRij key={g.id} gebruiker={g} open={openId === g.id} wissel={() => setOpenId(openId === g.id ? null : g.id)} />
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <Bladeren pagina={gebruikers} />
        </BeheerLayout>
    );
}

function GebruikerRij({ gebruiker: g, open, wissel }: { gebruiker: BeheerGebruiker; open: boolean; wissel: () => void }) {
    const verwijderd = !!g.verwijderd_op;
    const geblokkeerd = !!g.geblokkeerd_op;
    const details = useDetails<GebruikerDetails>(open ? `/beheer/gebruikers/${g.id}/details` : null);

    // After an action the page props reload; the open panel fetches its details again.
    const actie = (methode: 'post' | 'delete', url: string) => router[methode](url, {}, { preserveScroll: true, preserveState: true, onSuccess: () => details.herlaad() });

    const blokkeerAccount = async () => {
        const ok = await bevestig(
            'Account blokkeren',
            `${volledigeNaam(g)} kan nergens meer inloggen (app en website) en wordt overal uitgelogd. Kaarten werken niet meer. Munten, tickets en transacties blijven bewaard.`,
            { bevestigLabel: 'Blokkeren', destructief: true },
        );
        if (ok) actie('post', `/beheer/gebruikers/${g.id}/blokkeren`);
    };

    return (
        <>
            <tr onClick={wissel} className={`cursor-pointer select-none transition-colors ${open ? 'bg-ocean-vlak/90 border-l-4 border-l-ocean-accent' : verwijderd ? 'bg-rose-300/10' : 'hover:bg-ocean-lijn/30'}`}>
                <td className={td}>
                    <span className="flex items-center gap-2">
                        <Chevron open={open} />
                        <span className={verwijderd ? 'text-ocean-zacht line-through' : 'font-semibold text-ocean-tekst'}>{volledigeNaam(g)}</span>
                        {geblokkeerd && <span className="px-2 py-0.5 rounded bg-rose-300/10 text-rose-300 border border-rose-300/50 text-[10px] font-semibold">Account geblokkeerd</span>}
                    </span>
                </td>
                <td className={`${td} ${verwijderd ? 'text-ocean-zacht' : ''}`}>{verwijderd ? '—' : g.email}</td>
                <td className={td} onClick={(e) => e.stopPropagation()}>
                    {verwijderd ? <VerwijderdBadge op={g.verwijderd_op!} /> : <RolKiezer gebruiker={g} />}
                </td>
                <td className={td}>{getal(g.evenementen_count)}</td>
                <td className={td}>{getal(g.groepen_count)}</td>
                <td className={td}>{getal(g.transacties_count)}</td>
                <td className={`${td} text-ocean-zacht`}>{datum(g.created_at)}</td>
                <td className={`${td} text-right`} onClick={(e) => e.stopPropagation()}>
                    {verwijderd || g.rol === 'admin' ? null : geblokkeerd ? (
                        <button type="button" className={groeneKnop} onClick={() => actie('post', `/beheer/gebruikers/${g.id}/deblokkeren`)}>
                            Deblokkeren
                        </button>
                    ) : (
                        <button type="button" className={rodeKnop} onClick={blokkeerAccount}>
                            Account blokkeren
                        </button>
                    )}
                </td>
            </tr>

            {open && (
                <UitklapPaneel kolommen={KOLOMMEN}>
                    {!details.data ? (
                        <Laden fout={details.fout} />
                    ) : details.data.evenementen.length === 0 ? (
                        <p className="py-4 text-sm text-ocean-zacht">Doet (nog) niet mee aan een evenement.</p>
                    ) : (
                        // One collapsible block per evenement; only the first (most recent) starts open.
                        <div className="space-y-2">
                            {details.data.evenementen.map((e, index) => (
                                <EvenementBlok key={e.id} gebruiker={g} evenement={e} actie={actie} beginOpen={index === 0} />
                            ))}
                        </div>
                    )}
                </UitklapPaneel>
            )}
        </>
    );
}

function EvenementBlok({
    gebruiker: g,
    evenement: e,
    actie,
    beginOpen,
}: {
    gebruiker: BeheerGebruiker;
    evenement: GebruikerEvenement;
    actie: (methode: 'post' | 'delete', url: string) => void;
    beginOpen: boolean;
}) {
    const naam = volledigeNaam(g);
    const [open, setOpen] = useState(beginOpen);

    const uitGroep = async () => {
        if (!e.groep) return;
        const ok = await bevestig('Uit groep halen', `${naam} gaat uit ${e.groep.naam}. De munten die al in de groep zitten blijven daar.`, { bevestigLabel: 'Uit groep halen', destructief: true });
        if (ok) actie('delete', `/beheer/groepen/${e.groep.id}/leden/${g.id}`);
    };

    const blokkeer = async () => {
        const ok = await bevestig(
            'Blokkeren uit evenement',
            `${naam} kan niet meer meedoen aan ${e.naam}: de kaart werkt daar niet meer en ${naam} gaat uit de groep.`,
            { bevestigLabel: 'Blokkeren', destructief: true },
        );
        if (ok) actie('post', `/beheer/evenementen/${e.id}/deelnemers/${g.id}/blokkeren`);
    };

    return (
        <section className="rounded-xl border border-ocean-lijn bg-ocean-bg/40">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-2 text-left min-w-0">
                    <Chevron open={open} />
                    <h4 className="text-sm font-bold text-ocean-tekst truncate">{e.naam}</h4>
                    <StatusBadge status={evenementStatus(e)} />
                    {e.geblokkeerd && <span className="px-2 py-0.5 rounded bg-rose-300/10 text-rose-300 border border-rose-300/50 text-[10px] font-semibold">Geblokkeerd voor dit evenement</span>}
                    {!open && <span className="text-xs text-ocean-zacht">· {getal(e.transacties.totaal)} transacties</span>}
                </button>
                <div className="flex gap-2">
                    {e.groep && (
                        <button type="button" className={grijzeKnop} onClick={uitGroep}>
                            Uit groep halen
                        </button>
                    )}
                    {e.geblokkeerd ? (
                        <button type="button" className={groeneKnop} onClick={() => actie('post', `/beheer/evenementen/${e.id}/deelnemers/${g.id}/deblokkeren`)}>
                            Deblokkeren
                        </button>
                    ) : (
                        e.deelnemer && (
                            <button type="button" className={rodeKnop} onClick={blokkeer}>
                                Blokkeer uit evenement
                            </button>
                        )
                    )}
                </div>
            </div>

            {open && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 px-4 pb-4 pt-3 border-t border-ocean-lijn/80 items-start">
                    <div className="grid grid-cols-1 gap-3">
                        <Vak label="Groep">{e.groep?.naam ?? <span className="text-ocean-zacht">Geen groep</span>}</Vak>
                        <Vak label="Tickets">
                            {e.tickets.length === 0 ? (
                                <span className="text-ocean-zacht">Geen tickets</span>
                            ) : (
                                e.tickets.map((t) => (
                                    <div key={t.naam}>
                                        {t.aantal}× {t.naam} <span className="text-ocean-zacht">({t.gebruikt} gebruikt)</span>
                                    </div>
                                ))
                            )}
                        </Vak>
                        <Vak label="Munten">
                            <div className="font-bold text-ocean-tekst">{getal(e.munten.persoonlijk)} persoonlijk</div>
                            {e.munten.groep !== null && <div className="text-ocean-zacht">{getal(e.munten.groep)} aandeel in groep</div>}
                        </Vak>
                    </div>

                    <TransactieGeschiedenis
                        eerste={e.transacties}
                        leegTekst="Geen transacties bij dit evenement."
                        meerUrl={(voorId) => `/beheer/gebruikers/${g.id}/transacties?evenement_id=${e.id}&voor_id=${voorId}`}
                    />
                </div>
            )}
        </section>
    );
}

function Vak({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="rounded-xl border border-ocean-lijn bg-ocean-bg p-3 text-sm text-ocean-tekst">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ocean-zacht mb-1">{label}</p>
            {children}
        </div>
    );
}
