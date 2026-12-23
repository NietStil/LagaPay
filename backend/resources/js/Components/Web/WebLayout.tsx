import React from 'react';
import { Head } from '@inertiajs/react';
import TopBalk, { balkKnop } from '../TopBalk';

interface WebLayoutProps {
    title: string;
    children: React.ReactNode;
}

/** Shell of the public website on the main domain (ticket pages), in the style of the landing page. */
export default function WebLayout({ title, children }: WebLayoutProps) {
    return (
        <div className="min-h-screen bg-ocean-bg flex flex-col font-sans text-ocean-tekst selection:bg-ocean-lijn selection:text-ocean-tekst">
            <Head title={title} />

            <WebHeader />

            <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-10">{children}</main>

            <footer className="border-t border-ocean-lijn/80 px-4 sm:px-6 py-6 text-center text-xs text-ocean-zacht">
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
        <TopBalk
            href="/"
            rechts={
                organisatorUrl && (
                    <a href={organisatorUrl} className={balkKnop}>
                        Voor organisatoren
                    </a>
                )
            }
        />
    );
}

/** A coloured message block: info, succes (e.g. tickets bought) or fout. */
export function Melding({ soort = 'info', children }: { soort?: 'info' | 'succes' | 'fout'; children: React.ReactNode }) {
    const stijl = {
        info: 'bg-ocean-vlak border-ocean-lijn text-ocean-tekst',
        succes: 'bg-ocean-accent/15 border-ocean-accent text-ocean-tekst',
        fout: 'bg-rose-300/10 border-rose-300/50 text-rose-300',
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
            <p className="text-xs font-semibold uppercase tracking-wider text-ocean-zacht">Evenement</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ocean-tekst">{evenement.naam}</h1>
            {start && (
                <p className="mt-2 text-sm text-ocean-zacht">
                    {start}
                    {eind ? ` – ${eind}` : ''}
                </p>
            )}
        </div>
    );
}
