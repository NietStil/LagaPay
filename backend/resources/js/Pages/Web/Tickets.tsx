import { useEffect, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import WebLayout, { EvenementBasis, EvenementKop, Melding, datum, euro } from '../../Components/Web/WebLayout';
import { bevestig } from '../../Components/Bevestig';

/** A ticket type for sale (TicketOverzichtService::evenementTickets), the same data the app's tickets screen gets. */
interface TicketTeKoop {
    id: number;
    naam: string;
    prijs: string;
    munten: number;
    aantal_gekocht: number;
    uitverkocht: boolean;
    /** How many are held for me while it's my turn: the most I can buy. null when it isn't my turn. */
    max: number | null;
    /** The last ones: how many are left, only while it's my turn and that's fewer than the maximum per bestelling. */
    over: number | null;
}

/** My place in the queue (WachtrijService::status). */
type Wachtrij = { status: 'wacht'; plaats: number; vraag_over: number } | { status: 'kiest'; seconden_over: number };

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
    /** Only the types that are on sale; null: the evenement has no tickets. */
    tickets?: TicketTeKoop[] | null;
    /** When the first tickets go on sale, while none of them are yet. */
    verkoopStart?: string | null;
    wachtrij?: Wachtrij | null;
    /** The evenement has ended: nothing can be bought any more. */
    verkoopAfgelopen?: boolean;
    kopenUrl?: string;
    /** GET: my place (JSON), POST: join, DELETE: leave. */
    wachtrijUrl?: string;
}

/** 9:05 */
const klok = (seconden: number) => `${Math.floor(seconden / 60)}:${String(seconden % 60).padStart(2, '0')}`;

/**
 * Buying tickets on the website: the web version of the app's tickets screen (frontend/src/app/evenement/[id]/tickets.tsx),
 * with the same queue and bestelling (aantal per type). After Afrekenen I'm logged out and thanked; the tickets are in the app.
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

function TicketsKopen({ evenement, deelname, tickets, verkoopStart, verkoopAfgelopen, wachtrij, kopenUrl, wachtrijUrl, appLink }: TicketsProps) {
    const { errors } = usePage().props as { errors: Record<string, string> };
    const fout = Object.values(errors ?? {})[0];
    // Why I'm no longer in the queue, while I didn't leave it myself.
    const [vervallen, setVervallen] = useState<string | null>(null);

    const lijst = tickets ?? [];
    const uitverkocht = lijst.length > 0 && lijst.every((t) => t.uitverkocht);
    const inBezit = lijst.reduce((som, t) => som + t.aantal_gekocht, 0);
    const kanKopen = !verkoopAfgelopen && evenement.open && !verkoopStart && lijst.length > 0 && !uitverkocht;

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
                {vervallen && !wachtrij && kanKopen ? <Melding soort="fout">{vervallen}</Melding> : null}

                {verkoopAfgelopen ? (
                    <GeenVerkoop titel="Dit evenement is afgelopen" tekst={`Het eindigde op ${datum(evenement.eind_datum)}. Je kunt geen tickets meer kopen.`} />
                ) : !evenement.open ? (
                    <Melding>Dit evenement is gesloten. Je kunt geen tickets meer kopen.</Melding>
                ) : verkoopStart ? (
                    <GeenVerkoop titel="De ticketverkoop is nog niet gestart" tekst={`Tickets zijn te koop vanaf ${datum(verkoopStart)}.`} />
                ) : lijst.length === 0 ? (
                    <Melding>Dit evenement heeft geen tickets.</Melding>
                ) : uitverkocht ? (
                    <GeenVerkoop titel="Uitverkocht" tekst="Er zijn geen tickets meer voor dit evenement." />
                ) : wachtrij?.status === 'wacht' ? (
                    <Wachten plaats={wachtrij.plaats} vraagOver={wachtrij.vraag_over} url={wachtrijUrl!} onVervallen={setVervallen} />
                ) : wachtrij?.status === 'kiest' ? (
                    <Kiezen lijst={lijst} secondenOver={wachtrij.seconden_over} kopenUrl={kopenUrl!} wachtrijUrl={wachtrijUrl!} onVervallen={setVervallen} />
                ) : (
                    <Aansluiten lijst={lijst} url={wachtrijUrl!} />
                )}

                {deelname && !deelname.is_deelnemer && !deelname.heeft_ticket && kanKopen && !wachtrij && (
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

const hoofdKnop =
    'min-w-[140px] py-3.5 px-5 bg-ocean-accent hover:bg-ocean-accent/85 text-ocean-bg font-semibold rounded-xl transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed';

const Draaier = () => <div className="w-5 h-5 border-2 border-ocean-bg border-t-transparent rounded-full animate-spin" />;

/** What is for sale. Choosing comes after joining the queue; with enough tickets free it's my turn straight away. */
function Aansluiten({ lijst, url }: { lijst: TicketTeKoop[]; url: string }) {
    const [bezig, setBezig] = useState(false);

    return (
        <section className="space-y-3">
            <h2 className="text-lg font-bold text-ocean-tekst">Tickets</h2>
            {lijst.map((ticket) => (
                <TicketKaart key={ticket.id} ticket={ticket} aantal={0} />
            ))}
            <button
                type="button"
                disabled={bezig}
                onClick={() => {
                    setBezig(true);
                    router.post(url, {}, { preserveScroll: true, onFinish: () => setBezig(false) });
                }}
                className={`${hoofdKnop} w-full`}
            >
                {bezig ? <Draaier /> : 'Tickets kopen'}
            </button>
            <p className="text-center text-sm text-ocean-zacht">Is het druk? Dan kom je eerst in de wachtrij.</p>
        </section>
    );
}

/** In the queue. Asking for my place is also what keeps it; the server says after how many seconds to ask again. */
function Wachten({ plaats, vraagOver, url, onVervallen }: { plaats: number; vraagOver: number; url: string; onVervallen: (melding: string) => void }) {
    const [nu, setNu] = useState(plaats);

    useEffect(() => {
        let gestopt = false;
        let bezig = false;
        let seconden = vraagOver;
        let timer: ReturnType<typeof setTimeout>;

        const vraag = async () => {
            if (bezig) return;
            bezig = true;
            clearTimeout(timer);
            try {
                const antwoord = await fetch(url, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
                // Logged out meanwhile: loading the page again leads to the login.
                if (!gestopt && antwoord.status === 401) router.reload();
                if (!gestopt && antwoord.ok) {
                    const { wachtrij } = (await antwoord.json()) as { wachtrij: Wachtrij | null };
                    if (gestopt) return;
                    if (wachtrij?.status === 'wacht') {
                        setNu(wachtrij.plaats);
                        seconden = wachtrij.vraag_over;
                    } else {
                        if (!wachtrij) onVervallen('Je plek in de wachtrij is vervallen. Sluit opnieuw aan om tickets te kopen.');
                        router.reload();
                    }
                }
            } catch {
                // No connection for a moment: the next one tries again, and my place stays for ten minutes.
            } finally {
                bezig = false;
                if (!gestopt) timer = setTimeout(vraag, seconden * 1000);
            }
        };

        timer = setTimeout(vraag, seconden * 1000);
        // Browsers slow down timers of a tab in the background, so ask at once when I'm back.
        const terug = () => document.visibilityState === 'visible' && void vraag();
        document.addEventListener('visibilitychange', terug);

        return () => {
            gestopt = true;
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', terug);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url]);

    return (
        <section className="rounded-2xl bg-ocean-vlak px-6 py-10 text-center">
            <h2 className="text-sm font-semibold text-ocean-zacht">Jouw plek in de wachtrij</h2>
            <p aria-live="polite" className="mt-2 text-7xl font-bold text-ocean-tekst">
                {nu}
            </p>
            <p className="mx-auto mt-4 max-w-sm text-sm text-ocean-zacht">
                Houd deze pagina open. Zodra je aan de beurt bent, kies je hier je tickets. Ben je langer dan 10 minuten weg, dan vervalt je plek.
            </p>
            <Verlaten url={url} label="Wachtrij verlaten" />
        </section>
    );
}

/** My turn: the tickets are held for me until the time is up. */
function Kiezen({ lijst, secondenOver, kopenUrl, wachtrijUrl, onVervallen }: {
    lijst: TicketTeKoop[];
    secondenOver: number;
    kopenUrl: string;
    wachtrijUrl: string;
    onVervallen: (melding: string) => void;
}) {
    const [bezig, setBezig] = useState(false);
    const [gekozen, setGekozen] = useState<Record<number, number>>({});
    const [over, setOver] = useState(secondenOver);

    useEffect(() => {
        const einde = Date.now() + secondenOver * 1000;
        const tik = () => {
            const rest = Math.max(0, Math.ceil((einde - Date.now()) / 1000));
            setOver(rest);
            if (rest === 0) {
                clearInterval(timer);
                onVervallen('Je tijd is om, dus je tickets zijn weer vrijgegeven. Sluit opnieuw aan om tickets te kopen.');
                router.reload();
            }
        };
        const timer = setInterval(tik, 1000);

        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [secondenOver]);

    const bestelling = lijst.filter((t) => (gekozen[t.id] ?? 0) > 0).map((t) => ({ id: t.id, aantal: gekozen[t.id] }));
    const aantalGekozen = bestelling.reduce((som, r) => som + r.aantal, 0);
    // In cents, so 3 × € 12,10 doesn't become € 36,300000000000004.
    const totaalCenten = lijst.reduce((som, t) => som + Math.round(Number(t.prijs) * 100) * (gekozen[t.id] ?? 0), 0);

    const afrekenen = () => {
        if (aantalGekozen === 0) return;
        setBezig(true);
        // Bought: the server logs me out and redirects to the thank-you page. On an error it comes back here.
        router.post(kopenUrl, { tickets: bestelling }, { preserveScroll: true, onFinish: () => setBezig(false) });
    };

    return (
        <section className="space-y-3">
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-ocean-vlak p-4">
                <div>
                    <h2 className="font-bold text-ocean-tekst">Je bent aan de beurt</h2>
                    <p className="mt-0.5 text-sm text-ocean-zacht">Kies en betaal voordat de tijd om is.</p>
                </div>
                <p role="timer" aria-label={`Nog ${klok(over)}`} className={`text-2xl font-bold tabular-nums ${over <= 60 ? 'text-ocean-geel' : 'text-ocean-tekst'}`}>
                    {klok(over)}
                </p>
            </div>

            {lijst.map((ticket) => (
                <TicketKaart
                    key={ticket.id}
                    ticket={ticket}
                    aantal={gekozen[ticket.id] ?? 0}
                    onAantal={ticket.max ? (n) => setGekozen({ ...gekozen, [ticket.id]: Math.max(0, Math.min(ticket.max ?? 0, n)) }) : undefined}
                />
            ))}

            <div className="sticky bottom-4 mt-4 flex items-center justify-between gap-4 rounded-2xl border border-ocean-lijn bg-ocean-vlak/95 backdrop-blur p-4">
                <div>
                    <p className="text-xs text-ocean-zacht">
                        {aantalGekozen > 0 ? `Totaal · ${aantalGekozen} ${aantalGekozen === 1 ? 'ticket' : 'tickets'}` : 'Kies eerst een ticket'}
                    </p>
                    <p className="text-2xl font-bold text-ocean-tekst">{euro(totaalCenten / 100)}</p>
                </div>
                <button type="button" onClick={afrekenen} disabled={aantalGekozen === 0 || bezig || over === 0} className={hoofdKnop}>
                    {bezig ? <Draaier /> : 'Afrekenen'}
                </button>
            </div>

            <div className="text-center">
                <Verlaten url={wachtrijUrl} label="Stoppen met kopen" />
            </div>
        </section>
    );
}

function Verlaten({ url, label }: { url: string; label: string }) {
    const verlaat = async () => {
        if (await bevestig(label, 'Je plek en je gereserveerde tickets gaan naar de volgende. Wil je toch tickets, dan sluit je achteraan aan.', { bevestigLabel: label, destructief: true })) {
            router.delete(url, { preserveScroll: true });
        }
    };

    return (
        <button type="button" onClick={verlaat} className="mt-4 min-h-11 px-4 text-sm font-semibold text-ocean-zacht hover:text-ocean-tekst">
            {label}
        </button>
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
                    {ticket.uitverkocht ? (
                        <p className="mt-1 text-xs font-semibold text-rose-300">Uitverkocht</p>
                    ) : ticket.over !== null ? (
                        <p className="mt-1 text-xs font-semibold text-ocean-geel">Nog {ticket.over} over</p>
                    ) : ticket.max !== null ? (
                        <p className="mt-1 text-xs text-ocean-zacht">Maximaal {ticket.max}</p>
                    ) : null}
                    {ticket.aantal_gekocht > 0 && <p className="mt-1 text-xs font-semibold text-ocean-tekst">Je hebt er {ticket.aantal_gekocht}</p>}
                </div>
                {onAantal && <Teller naam={ticket.naam} aantal={aantal} max={ticket.max ?? 0} onAantal={onAantal} />}
            </div>
        </div>
    );
}

function Teller({ naam, aantal, max, onAantal }: { naam: string; aantal: number; max: number; onAantal: (n: number) => void }) {
    const knop =
        'w-11 h-11 rounded-xl bg-ocean-lijn hover:bg-ocean-lijn border border-ocean-lijn/60 text-lg font-bold text-ocean-tekst disabled:opacity-40 disabled:cursor-not-allowed';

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
