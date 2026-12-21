import React, { useEffect, useState } from 'react';
import { Link } from '@inertiajs/react';
import { STATUS_LABEL, evenementStatus, type EvenementStatus } from './EvenementStatus';

export interface KalenderEvenement {
    id: number;
    naam: string;
    open: boolean;
    start_datum: string | null;
    eind_datum: string | null;
    /** The join code (appended by the model), searchable like on Mijn evenementen. */
    code?: string | null;
}


/** Bar colours per status: open green, gepland blue, gesloten grey (like the status badges). `actief` is hover/focus:
 *  set for every part of the evenement at once, so a bar that crosses weeks lights up as a whole. */
const BALK: Record<EvenementStatus, { rust: string; actief: string }> = {
    open: { rust: 'bg-emerald-950 text-emerald-300 border-emerald-800/70', actief: 'bg-emerald-800 text-emerald-50 border-emerald-500' },
    gepland: { rust: 'bg-blue-950 text-blue-300 border-blue-800/70', actief: 'bg-blue-800 text-blue-50 border-blue-500' },
    gesloten: { rust: 'bg-zinc-800 text-zinc-400 border-zinc-700', actief: 'bg-zinc-600 text-zinc-50 border-zinc-400' },
};

const WEEKDAGEN = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
const DAG = 24 * 60 * 60 * 1000;

/** Midnight (local time) of that day. */
function dag(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function zelfdeDag(a: Date, b: Date): boolean {
    return a.getTime() === b.getTime();
}

/** Days between two midnights (rounded, so a daylight saving change doesn't matter). */
function dagenTussen(van: Date, tot: Date): number {
    return Math.round((tot.getTime() - van.getTime()) / DAG);
}

/** The weeks (Monday to Sunday) that show the month of `maand`. */
function wekenVan(maand: Date): Date[][] {
    const eerste = new Date(maand.getFullYear(), maand.getMonth(), 1);
    const laatste = new Date(maand.getFullYear(), maand.getMonth() + 1, 0);
    const start = new Date(eerste);
    start.setDate(eerste.getDate() - ((eerste.getDay() + 6) % 7)); // back to Monday

    const weken: Date[][] = [];
    for (let maandag = start; maandag <= laatste; maandag = new Date(maandag.getFullYear(), maandag.getMonth(), maandag.getDate() + 7)) {
        weken.push(Array.from({ length: 7 }, (_, i) => new Date(maandag.getFullYear(), maandag.getMonth(), maandag.getDate() + i)));
    }
    return weken;
}

interface Stuk {
    evenement: KalenderEvenement;
    status: EvenementStatus;
    kolom: number; // 0 = Monday
    lengte: number;
    /** The evenement started before this week / goes on after it: that side of the bar is square. */
    loopt_door_links: boolean;
    loopt_door_rechts: boolean;
    rij: number;
}

/** The part of each evenement within this week, spread over rows so bars never overlap. */
function stukkenVanWeek(week: Date[], evenementen: { evenement: KalenderEvenement; start: Date; eind: Date; status: EvenementStatus }[]): Stuk[] {
    const maandag = week[0];
    const zondag = week[6];
    const stukken = evenementen
        .filter(({ start, eind }) => start <= zondag && eind >= maandag)
        .map(({ evenement, start, eind, status }) => {
            const van = start < maandag ? maandag : start;
            const tot = eind > zondag ? zondag : eind;
            return {
                evenement,
                status,
                kolom: dagenTussen(maandag, van),
                lengte: dagenTussen(van, tot) + 1,
                loopt_door_links: start < maandag,
                loopt_door_rechts: eind > zondag,
                rij: 0,
            };
        })
        // Earliest first, then the longest, so long bars get the top rows.
        .sort((a, b) => a.kolom - b.kolom || b.lengte - a.lengte);

    const bezetTot: number[] = []; // per row: the first free column
    for (const stuk of stukken) {
        let rij = bezetTot.findIndex((vrij) => vrij <= stuk.kolom);
        if (rij === -1) rij = bezetTot.length;
        bezetTot[rij] = stuk.kolom + stuk.lengte;
        stuk.rij = rij;
    }
    return stukken;
}

export interface EvenementenKalenderProps {
    evenementen: KalenderEvenement[];
    /** The statuses the page's filters show (empty = all): evenementen with another status are hidden. */
    statussen: EvenementStatus[];
    /** Set by the page on every Enter in its search bar (`keer` counts, so the same text again goes to the next match). */
    zoekOpdracht: { tekst: string; keer: number } | null;
    /** The search bar's current text: when it changes, an old message goes away. */
    zoekTekst: string;
    /** Clicking an empty spot of a day: make a new evenement that starts that day. Without it days aren't clickable. */
    onNieuwOpDag?: (dag: Date) => void;
}

/**
 * A month calendar of evenementen, each a bar over its days in its status colour. A search jumps to the month of a
 * match and highlights it, or says it found nothing. Hovering any part of an evenement lights up all of its parts.
 */
export function EvenementenKalender({ evenementen, statussen, zoekOpdracht, zoekTekst, onNieuwOpDag }: EvenementenKalenderProps) {
    const vandaag = dag(new Date());
    const [maand, setMaand] = useState(() => new Date(vandaag.getFullYear(), vandaag.getMonth(), 1));
    /** The evenement under the mouse (or keyboard focus): all of its parts light up. */
    const [zweef, setZweef] = useState<number | null>(null);
    /** The search result being shown, briefly highlighted; `teller` restarts the highlight when it's found again. */
    const [gevonden, setGevonden] = useState<{ id: number; teller: number } | null>(null);
    /** Under the search: `fout` (nothing found, red) or `info` ("1 van 3", grey). */
    const [melding, setMelding] = useState<{ tekst: string; soort: 'fout' | 'info' } | null>(null);
    /** Which match Enter showed last, to go to the next one on the next Enter. */
    const [treffer, setTreffer] = useState<{ zoek: string; index: number } | null>(null);

    const verschuif = (maanden: number) => setMaand((m) => new Date(m.getFullYear(), m.getMonth() + maanden, 1));
    const ditIsDezeMaand = maand.getFullYear() === vandaag.getFullYear() && maand.getMonth() === vandaag.getMonth();

    const nu = new Date();
    const metStatus = evenementen.map((e) => ({ evenement: e, status: evenementStatus(e, nu) }));
    const zichtbaar = metStatus.filter((e) => statussen.length === 0 || statussen.includes(e.status));

    const inKalender = zichtbaar
        .filter(({ evenement }) => evenement.start_datum)
        .map(({ evenement, status }) => {
            const start = dag(new Date(evenement.start_datum as string));
            const eind = evenement.eind_datum ? dag(new Date(evenement.eind_datum)) : start;
            return { evenement, start, eind: eind < start ? start : eind, status };
        });

    /** Enter in the search bar: go to the (next) match in the current filter, or say there is none. */
    const zoekOp = (zoek: string) => {
        const term = zoek.trim().toLowerCase();
        if (!term) return;

        const treffers = inKalender
            .filter(({ evenement }) => evenement.naam.toLowerCase().includes(term) || evenement.code?.toLowerCase().includes(term))
            .sort((a, b) => a.start.getTime() - b.start.getTime());

        if (treffers.length === 0) {
            const zonderDatum = zichtbaar.some(({ evenement }) => !evenement.start_datum && evenement.naam.toLowerCase().includes(term));
            const anderFilter = statussen.length > 0 && metStatus.some(({ evenement }) => evenement.naam.toLowerCase().includes(term));
            setMelding({
                soort: 'fout',
                tekst: zonderDatum
                    ? `"${zoek.trim()}" heeft nog geen datum, dus staat niet in de kalender.`
                    : anderFilter
                      ? `Geen ${statussen.map((s) => STATUS_LABEL[s].toLowerCase()).join(' of ')} evenement gevonden voor "${zoek.trim()}". Probeer het filter Alle.`
                      : `Geen evenement gevonden voor "${zoek.trim()}".`,
            });
            setGevonden(null);
            setTreffer(null);
            return;
        }

        // The same search again goes to the next match.
        const index = treffer && treffer.zoek === term ? (treffer.index + 1) % treffers.length : 0;
        const { evenement, start } = treffers[index];
        setTreffer({ zoek: term, index });
        setMaand(new Date(start.getFullYear(), start.getMonth(), 1));
        setGevonden((g) => ({ id: evenement.id, teller: (g?.teller ?? 0) + 1 }));
        setMelding(treffers.length > 1 ? { soort: 'info', tekst: `${index + 1} van ${treffers.length} gevonden. Druk op Enter voor de volgende.` } : null);
    };

    // Scroll the found evenement into view, and stop highlighting it after a few seconds.
    useEffect(() => {
        if (!gevonden) return;
        document.querySelector(`[data-evenement="${gevonden.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const klaar = window.setTimeout(() => setGevonden(null), 3500);
        return () => window.clearTimeout(klaar);
    }, [gevonden]);

    const weken = wekenVan(maand);
    const maandNaam = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric' }).format(maand);
    const knop = 'inline-flex items-center justify-center px-2.5 py-1.5 rounded-xl border border-zinc-700 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors';

    // Typing or another filter: the old message no longer applies.
    useEffect(() => {
        setMelding(null);
    }, [zoekTekst, statussen]);

    useEffect(() => {
        setTreffer(null);
    }, [statussen]);

    // The page's search bar: Enter runs the search here.
    useEffect(() => {
        if (zoekOpdracht) zoekOp(zoekOpdracht.tekst);
        // Only on a new Enter, not when the filter or list changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [zoekOpdracht]);

    return (
        <div className="space-y-4">
            {/* Calendar toolbar: month navigation, and the search message on the right. */}
            <div className="flex flex-wrap items-center gap-2.5">
                <button type="button" onClick={() => verschuif(-1)} className={knop} aria-label="Vorige maand">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                        <polyline points="15 18 9 12 15 6" />
                    </svg>
                </button>
                <span className="min-w-[140px] text-center text-base font-bold text-white first-letter:uppercase" aria-live="polite">
                    {maandNaam}
                </span>
                <button type="button" onClick={() => verschuif(1)} className={knop} aria-label="Volgende maand">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                        <polyline points="9 18 15 12 9 6" />
                    </svg>
                </button>
                <button
                    type="button"
                    onClick={() => setMaand(new Date(vandaag.getFullYear(), vandaag.getMonth(), 1))}
                    disabled={ditIsDezeMaand}
                    className={`${knop} disabled:opacity-40 disabled:hover:bg-transparent`}
                >
                    Vandaag
                </button>

                <p
                    id="zoek-melding"
                    role="status"
                    className={`ml-auto text-sm ${melding?.soort === 'info' ? 'text-zinc-400' : 'text-rose-300'}`}
                >
                    {melding?.tekst}
                </p>
            </div>

            {/* Too narrow to read below 640px: then the calendar scrolls sideways. */}
            <div className="overflow-x-auto">
                <div className="min-w-[640px] rounded-2xl border border-zinc-800 bg-zinc-900 overflow-hidden">
                    <div className="grid grid-cols-7 py-2 text-[11px] font-semibold text-zinc-500">
                        {WEEKDAGEN.map((d) => (
                            <span key={d} className="px-2.5">
                                {d}
                            </span>
                        ))}
                    </div>

                    {weken.map((week) => {
                        const stukken = stukkenVanWeek(week, inKalender);
                        const dezeWeek = week.some((d) => zelfdeDag(d, vandaag));

                        return (
                            <div
                                key={week[0].toISOString()}
                                className={`relative grid grid-cols-7 auto-rows-min gap-y-1 min-h-[96px] pb-2 border-t border-zinc-800 ${dezeWeek ? 'bg-purple-950/15' : ''}`}
                            >
                                {/* The day columns, behind the day numbers and bars: the column lines, and clicking an empty
                                    spot makes a new evenement on that day. */}
                                <div className={`absolute inset-0 grid grid-cols-7 ${onNieuwOpDag ? '' : 'pointer-events-none'}`}>
                                    {week.map((d, i) =>
                                        onNieuwOpDag ? (
                                            <button
                                                key={i}
                                                type="button"
                                                onClick={() => onNieuwOpDag(d)}
                                                aria-label={`Nieuw evenement op ${new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long' }).format(d)}`}
                                                title="Nieuw evenement op deze dag"
                                                className={`group relative cursor-pointer transition-colors hover:bg-purple-950/30 focus:outline-none focus-visible:bg-purple-950/40 ${
                                                    i > 0 ? 'border-l border-zinc-800/60' : ''
                                                }`}
                                            >
                                                <span className="absolute right-2 top-1.5 flex h-6 w-6 items-center justify-center rounded-full text-base leading-none text-purple-300 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true">
                                                    +
                                                </span>
                                            </button>
                                        ) : (
                                            <div key={i} className={i > 0 ? 'border-l border-zinc-800/60' : ''} aria-hidden="true" />
                                        ),
                                    )}
                                </div>

                                {week.map((d, i) => {
                                    const isVandaag = zelfdeDag(d, vandaag);
                                    const andereMaand = d.getMonth() !== maand.getMonth();
                                    return (
                                        // pointer-events-none: a click on the day number goes to the day column behind it.
                                        <div key={i} style={{ gridColumn: i + 1, gridRow: 1 }} className="pointer-events-none relative px-2 pt-1.5">
                                            <span
                                                className={`inline-flex items-center justify-center h-6 min-w-6 rounded-full text-xs ${
                                                    isVandaag ? 'bg-purple-700 px-1.5 font-bold text-white' : andereMaand ? 'text-zinc-600' : 'text-zinc-400'
                                                }`}
                                            >
                                                {d.getDate()}
                                            </span>
                                        </div>
                                    );
                                })}

                                {stukken.map((stuk) => {
                                    const id = stuk.evenement.id;
                                    const actief = zweef === id || gevonden?.id === id;
                                    return (
                                        <Link
                                            key={id}
                                            href={`/dashboard/evenementen/${id}`}
                                            data-evenement={id}
                                            title={`${stuk.evenement.naam} · ${STATUS_LABEL[stuk.status]}`}
                                            onMouseEnter={() => setZweef(id)}
                                            onMouseLeave={() => setZweef((z) => (z === id ? null : z))}
                                            onFocus={() => setZweef(id)}
                                            onBlur={() => setZweef((z) => (z === id ? null : z))}
                                            style={{ gridColumn: `${stuk.kolom + 1} / span ${stuk.lengte}`, gridRow: stuk.rij + 2 }}
                                            className={`relative z-10 mx-1 truncate border px-2 py-0.5 text-[11px] font-semibold transition-colors focus:outline-none ${
                                                actief ? BALK[stuk.status].actief : BALK[stuk.status].rust
                                            } ${gevonden?.id === id ? 'ring-2 ring-purple-400 ring-offset-2 ring-offset-zinc-900 animate-pulse' : ''} ${
                                                stuk.loopt_door_links ? 'rounded-l-none border-l-0 ml-0' : 'rounded-l-md'
                                            } ${stuk.loopt_door_rechts ? 'rounded-r-none border-r-0 mr-0' : 'rounded-r-md'}`}
                                        >
                                            {stuk.evenement.naam}
                                        </Link>
                                    );
                                })}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
