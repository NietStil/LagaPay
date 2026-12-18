import React, { useRef } from 'react';

/** One entry of the timeline. soort sets the dot: af (red, uitgegeven), bij (green, gekocht), anders (purple). */
export interface TijdlijnItem {
    id: string | number;
    bericht: string;
    datum: string | null;
    soort?: 'af' | 'bij' | 'anders';
}

interface Props {
    items: TijdlijnItem[];
    /** Shown in the header next to the title; defaults to the number of items. */
    aantal?: number;
    titel?: string;
    leegTekst?: string;
    /** More items on the server: scrolling to the bottom calls onMeer (once at a time). */
    heeftMeer?: boolean;
    bezig?: boolean;
    onMeer?: () => void;
}

const STIP: Record<NonNullable<TijdlijnItem['soort']>, string> = {
    af: 'bg-red-500 border-red-950 shadow-red-950/50',
    bij: 'bg-emerald-500 border-emerald-950 shadow-emerald-950/50',
    anders: 'bg-purple-500 border-purple-950 shadow-purple-950/50',
};

/** Picks the dot from a message, for lists that only have text (the organisator's TransactieService messages). */
export function soortUitBericht(bericht: string): TijdlijnItem['soort'] {
    const tekst = bericht.toLowerCase();
    if (tekst.includes('uitgegeven') || tekst.includes('uitgave')) return 'af';
    if (tekst.includes('gekocht') || tekst.includes('opwaardering')) return 'bij';
    return 'anders';
}

/**
 * The transacties timeline of the dashboard (organisator Deelnemers and Groepen, Beheer Gebruikers and Groepen):
 * newest first, about six entries visible, scroll for the rest. With onMeer the next page loads at the bottom.
 */
export default function TransactieTijdlijn({ items, aantal, titel = 'Transacties', leegTekst = 'Geen transacties gevonden.', heeftMeer = false, bezig = false, onMeer }: Props) {
    const lijst = useRef<HTMLDivElement>(null);

    const gescrold = () => {
        const el = lijst.current;
        if (!el || !heeftMeer || bezig || !onMeer) return;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) onMeer();
    };

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
                <h4 className="text-xs font-bold uppercase tracking-wider text-purple-400 flex items-center gap-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    {titel}
                </h4>
                <span className="text-xs font-bold text-zinc-400">{aantal ?? items.length}</span>
            </div>

            {items.length > 0 ? (
                <div
                    ref={lijst}
                    onScroll={gescrold}
                    className="relative max-h-72 overflow-y-auto pr-2 space-y-4 pt-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                >
                    {items.map((item, index) => {
                        const laatste = index === items.length - 1;
                        const tijd = item.datum ? new Date(item.datum).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' }) : '-';

                        return (
                            <div key={item.id} className="relative pl-6">
                                {!laatste && <span className="absolute left-1.5 top-3 -bottom-5 w-0.5 bg-zinc-600" />}
                                <span className={`absolute left-0 top-1.5 w-3 h-3 rounded-full border-2 border-zinc-900 shadow ${STIP[item.soort ?? 'anders']}`} />
                                <div className="space-y-0.5">
                                    <div className="text-xs font-medium text-zinc-100 leading-snug">{item.bericht}</div>
                                    <div className="text-[10px] text-zinc-500 font-mono">{tijd}</div>
                                </div>
                            </div>
                        );
                    })}
                    {heeftMeer && <div className="pl-6 text-[10px] text-zinc-500">{bezig ? 'Laden…' : 'Scroll voor meer'}</div>}
                </div>
            ) : (
                <div className="py-8 text-center text-zinc-500 italic text-xs">{leegTekst}</div>
            )}
        </div>
    );
}
