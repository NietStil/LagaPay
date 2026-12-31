import { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import WebLayout, { EvenementBasis, EvenementKop, Melding, datum, euro } from '../../Components/Web/WebLayout';

/** A ticket type for sale (TicketOverzichtService::evenementTickets), the same data the app's tickets screen gets. */
interface TicketTeKoop {
    id: number;
    naam: string;
    prijs: string;
    munten: number;
    aantal_gekocht: number;
    /** Still for sale (0 = uitverkocht), null = onbeperkt. */
    beschikbaar: number | null;
    /** When the ticket sales start, only while they haven't yet; null = can be bought now. */
    verkoop_start: string | null;
}

interface Deelname {
    is_deelnemer: boolean;
    heeft_ticket: boolean;
}

interface TicketsProps {
    evenement: EvenementBasis;
    appLink: string;
    /** Set when I may not see this evenement (gesloten or geblokkeerd); nothing else is sent then. */
    geweigerd?: string;
    deelname?: Deelname;
    /** null: the evenement has no tickets. */
    tickets?: TicketTeKoop[] | null;
    /** The evenement has ended: nothing can be bought any more. */
    verkoopAfgelopen?: boolean;
    kopenUrl?: string;
}

// Same limits as the app (and TicketsKopenRequest): at most 10 of a type per order.
const MAX_PER_SOORT = 10;

/** Whether it can be bought now: sales started and not uitverkocht. */
const teKoop = (t: TicketTeKoop) => t.beschikbaar !== 0 && t.verkoop_start === null;

/** When the first tickets go on sale, while none of them are yet; otherwise null. */
const eersteVerkoop = (tickets: TicketTeKoop[]): string | null => {
    const starts = tickets.map((t) => t.verkoop_start).filter((s) => s !== null);
    if (starts.length === 0 || starts.length < tickets.length) return null;
    return starts.reduce((a, b) => (new Date(b) < new Date(a) ? b : a));
};

const maxVoor = (t: TicketTeKoop) => Math.min(MAX_PER_SOORT, t.beschikbaar ?? MAX_PER_SOORT);

/**
 * Buying tickets on the website: the web version of the app's tickets screen (frontend/src/app/evenement/[id]/tickets.tsx),
 * with the same bestelling (aantal per type). After Afrekenen I'm logged out and thanked; the tickets are in the app.
 */
export default function Tickets(props: TicketsProps) {
    const { evenement, geweigerd, appLink } = props;

    if (geweigerd) {
        return (
            <WebLayout title={evenement.naam}>
                <div className="space-y-6">
                    <EvenementKop evenement={evenement} />
                    <Melding soort="fout">{geweigerd}</Melding>
                </div>
            </WebLayout>
        );
    }

    return <TicketsKopen {...props} appLink={appLink} />;
}

function TicketsKopen({ evenement, deelname, tickets, verkoopAfgelopen, kopenUrl, appLink }: TicketsProps) {
    const { errors } = usePage().props as { errors: Record<string, string> };
    const fout = Object.values(errors ?? {})[0];
    const [bezig, setBezig] = useState(false);
    const [aantallen, setAantallen] = useState<Record<number, number> | null>(null);

    const lijst = tickets ?? [];
    const verkoopStart = eersteVerkoop(lijst);
    // Like the app: one of the cheapest ticket that can be bought now, while I have none yet.
    const eersteTeKoop = lijst.find(teKoop);
    const gekozen: Record<number, number> =
        aantallen ?? (deelname?.heeft_ticket || !evenement.open || !eersteTeKoop ? {} : { [eersteTeKoop.id]: 1 });

    const zetAantal = (ticket: TicketTeKoop, n: number) => {
        const nieuw = Math.max(0, Math.min(maxVoor(ticket), n));
        setAantallen({ ...gekozen, [ticket.id]: nieuw });
    };

    const bestelling = lijst
        .filter((t) => (gekozen[t.id] ?? 0) > 0)
        .map((t) => ({ id: t.id, aantal: gekozen[t.id] }));
    const aantalGekozen = bestelling.reduce((som, r) => som + r.aantal, 0);
    // In cents, so 3 × € 12,10 doesn't become € 36,300000000000004.
    const totaalCenten = lijst.reduce((som, t) => som + Math.round(Number(t.prijs) * 100) * (gekozen[t.id] ?? 0), 0);
    const inBezit = lijst.reduce((som, t) => som + t.aantal_gekocht, 0);

    const afrekenen = () => {
        if (!kopenUrl || aantalGekozen === 0) return;
        setBezig(true);
        // Bought: the server logs me out and redirects to the thank-you page. On an error it comes back here.
        router.post(kopenUrl, { tickets: bestelling }, {
            preserveScroll: true,
            // E.g. sold out meanwhile: the page reloads with the numbers left, so start from those again.
            onError: () => setAantallen(null),
            onFinish: () => setBezig(false),
        });
    };

    return (
        <WebLayout title={`Tickets · ${evenement.naam}`}>
            <div className="space-y-8">
                <EvenementKop evenement={evenement} />

                {inBezit > 0 && (
                    <Melding>
                        Je hebt al {inBezit} {inBezit === 1 ? 'ticket' : 'tickets'} voor dit evenement. Je vindt ze in de LagaPay-app.
                    </Melding>
                )}

                {fout ? <Melding soort="fout">{fout}</Melding> : null}

                {verkoopAfgelopen ? (
                    <GeenVerkoop titel="Dit evenement is afgelopen" tekst={`Het eindigde op ${datum(evenement.eind_datum)}. Je kunt geen tickets meer kopen.`} />
                ) : !evenement.open ? (
                    <Melding>Dit evenement is gesloten. Je kunt geen tickets meer kopen.</Melding>
                ) : tickets === null ? (
                    <Melding>Dit evenement heeft geen tickets.</Melding>
                ) : verkoopStart ? (
                    <GeenVerkoop titel="De ticketverkoop is nog niet gestart" tekst={`Tickets zijn te koop vanaf ${datum(verkoopStart)}.`} />
                ) : (
                    <section className="space-y-3">
                        <h2 className="text-lg font-bold text-ocean-tekst">Tickets kopen</h2>
                        {lijst.map((ticket) => (
                            <TicketKaart
                                key={ticket.id}
                                ticket={ticket}
                                aantal={gekozen[ticket.id] ?? 0}
                                onAantal={teKoop(ticket) ? (n) => zetAantal(ticket, n) : undefined}
                            />
                        ))}

                        <div className="sticky bottom-4 mt-4 flex items-center justify-between gap-4 rounded-2xl border border-ocean-lijn bg-ocean-vlak/95 backdrop-blur p-4">
                            <div>
                                <p className="text-xs text-ocean-zacht">
                                    {aantalGekozen > 0
                                        ? `Totaal · ${aantalGekozen} ${aantalGekozen === 1 ? 'ticket' : 'tickets'}`
                                        : 'Totaal'}
                                </p>
                                <p className="text-2xl font-bold text-ocean-tekst">{euro(totaalCenten / 100)}</p>
                            </div>
                            <button
                                type="button"
                                onClick={afrekenen}
                                disabled={aantalGekozen === 0 || bezig}
                                className="min-w-[140px] py-3.5 px-5 bg-ocean-accent hover:bg-ocean-accent/85 text-ocean-bg font-semibold rounded-xl transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {bezig ? <div className="w-5 h-5 border-2 border-ocean-bg border-t-transparent rounded-full animate-spin" /> : 'Afrekenen'}
                            </button>
                        </div>
                    </section>
                )}

                {deelname && !deelname.is_deelnemer && !deelname.heeft_ticket && evenement.open && tickets !== null && !verkoopAfgelopen && !verkoopStart && (
                    <Melding>Koop een ticket om mee te doen. Bij de ingang wordt je ticket gescand, daarna doe je mee.</Melding>
                )}

                <p className="text-center text-sm text-ocean-zacht">
                    Heb je de app?{' '}
                    <a href={appLink} className="font-semibold text-ocean-accent hover:text-ocean-tekst">
                        Open dit evenement in de app
                    </a>
                </p>
            </div>
        </WebLayout>
    );
}

/** Instead of the ticket types and Afrekenen: the sales haven't started yet, or the evenement has ended. */
function GeenVerkoop({ titel, tekst }: { titel: string; tekst: string }) {
    return (
        <section className="rounded-2xl border border-ocean-lijn bg-ocean-vlak px-6 py-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-ocean-lijn bg-ocean-bg text-ocean-accent">
                <svg className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                </svg>
            </div>
            <h2 className="mt-5 text-xl font-bold text-ocean-tekst">{titel}</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ocean-zacht">{tekst}</p>
        </section>
    );
}

function TicketKaart({
    ticket,
    aantal,
    onAantal,
}: {
    ticket: TicketTeKoop;
    aantal: number;
    onAantal?: (n: number) => void;
}) {
    return (
        <div className={`rounded-2xl border p-4 transition-colors ${aantal > 0 ? 'border-ocean-accent/70 bg-ocean-accent/15' : 'border-ocean-lijn bg-ocean-vlak'}`}>
            <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                    <p className="font-semibold text-ocean-tekst">{ticket.naam}</p>
                    <p className="mt-0.5 text-sm text-ocean-zacht">
                        {euro(Number(ticket.prijs))}
                        {ticket.munten > 0 ? ` · ${ticket.munten} munten inbegrepen` : ''}
                    </p>
                    {ticket.beschikbaar === 0 ? (
                        <p className="mt-1 text-xs font-semibold text-rose-300">Uitverkocht</p>
                    ) : ticket.verkoop_start ? (
                        <p className="mt-1 text-xs font-semibold text-ocean-geel">Verkoop start {datum(ticket.verkoop_start)}</p>
                    ) : ticket.beschikbaar !== null && ticket.beschikbaar <= 20 ? (
                        <p className="mt-1 text-xs font-semibold text-ocean-geel">Nog {ticket.beschikbaar} beschikbaar</p>
                    ) : null}
                    {ticket.aantal_gekocht > 0 && <p className="mt-1 text-xs font-semibold text-ocean-tekst">Je hebt er {ticket.aantal_gekocht}</p>}
                </div>
                {onAantal && <Teller naam={ticket.naam} aantal={aantal} max={maxVoor(ticket)} onAantal={onAantal} />}
            </div>
        </div>
    );
}

function Teller({ naam, aantal, max, onAantal }: { naam: string; aantal: number; max: number; onAantal: (n: number) => void }) {
    const knop =
        'w-9 h-9 rounded-xl bg-ocean-lijn hover:bg-ocean-lijn border border-ocean-lijn/60 text-lg font-bold text-ocean-tekst disabled:opacity-40 disabled:cursor-not-allowed';

    return (
        <div className="flex items-center gap-3 shrink-0">
            <button type="button" aria-label={`Eén ${naam} minder`} className={knop} disabled={aantal <= 0} onClick={() => onAantal(aantal - 1)}>
                −
            </button>
            <span aria-label={`${aantal} × ${naam}`} className={`min-w-[22px] text-center text-lg font-bold ${aantal > 0 ? 'text-ocean-tekst' : 'text-ocean-zacht'}`}>
                {aantal}
            </span>
            <button type="button" aria-label={`Eén ${naam} meer`} className={knop} disabled={aantal >= max} onClick={() => onAantal(aantal + 1)}>
                +
            </button>
        </div>
    );
}
