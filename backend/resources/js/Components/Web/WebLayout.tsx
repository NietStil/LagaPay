import React from 'react';
import { Head } from '@inertiajs/react';

interface WebLayoutProps {
    title: string;
    children: React.ReactNode;
}

/** Shell of the public website on the main domain (ticket pages), in the style of the landing page. */
export default function WebLayout({ title, children }: WebLayoutProps) {
    return (
        <div className="min-h-screen bg-zinc-950 flex flex-col font-sans text-zinc-100 selection:bg-purple-900 selection:text-white">
            <Head title={title} />

            <WebHeader />

            <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-10">{children}</main>

            <footer className="border-t border-zinc-800/80 px-4 sm:px-6 py-6 text-center text-xs text-zinc-500">
                © {new Date().getFullYear()} LagaPay
            </footer>
        </div>
    );
}

/**
 * Top bar of the main domain: the logo, and on the landing page a button to the organisator dashboard. There is no
 * login or "my tickets" for ticket buyers on purpose: they only log in on the way to buying, their tickets are in the app.
 */
export function WebHeader({ organisatorUrl }: { organisatorUrl?: string }) {
    return (
        <header className="relative z-20 w-full border-b border-zinc-800/80 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <a href="/" className="font-bold text-lg tracking-tight text-white select-none">
                Laga<span className="text-purple-400">Pay</span>
            </a>
            {organisatorUrl && (
                <a
                    href={organisatorUrl}
                    className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-sm transition-colors border border-zinc-700/60"
                >
                    Voor organisatoren
                </a>
            )}
        </header>
    );
}

/** A coloured message block: info, succes (e.g. tickets bought) or fout. */
export function Melding({ soort = 'info', children }: { soort?: 'info' | 'succes' | 'fout'; children: React.ReactNode }) {
    const stijl = {
        info: 'bg-zinc-900 border-zinc-800 text-zinc-300',
        succes: 'bg-emerald-950/40 border-emerald-800/50 text-emerald-300',
        fout: 'bg-rose-950/40 border-rose-800/50 text-rose-300',
    }[soort];

    return <div className={`p-4 rounded-xl border text-sm font-medium ${stijl}`}>{children}</div>;
}

/** € 12,10 */
export function euro(bedrag: number): string {
    return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(bedrag);
}

/** za 14 jun 2026, 20:00 */
export function datum(iso: string | null): string | null {
    if (!iso) return null;
    return new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

/** The evenement fields every ticket page gets (Weergave::evenementBasis). */
export interface EvenementBasis {
    id: number;
    naam: string;
    open: boolean;
    start_datum: string | null;
    eind_datum: string | null;
    heeft_tickets: boolean;
}

export function EvenementKop({ evenement }: { evenement: EvenementBasis }) {
    const start = datum(evenement.start_datum);
    const eind = datum(evenement.eind_datum);

    return (
        <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-purple-300">Evenement</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-white">{evenement.naam}</h1>
            {start && (
                <p className="mt-2 text-sm text-zinc-400">
                    {start}
                    {eind ? ` – ${eind}` : ''}
                </p>
            )}
        </div>
    );
}
