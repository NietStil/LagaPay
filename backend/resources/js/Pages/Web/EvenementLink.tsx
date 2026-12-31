import { useEffect, useState } from 'react';
import { androidLink, apparaat, type Apparaat } from '../../Components/Web/appLink';
import WebLayout, { EvenementBasis, EvenementKop, datum } from '../../Components/Web/WebLayout';

interface EvenementLinkProps {
    evenement: EvenementBasis;
    /** lagapay://e/{code}: the app's own deep link for this evenement (src/app/e/[code].tsx). */
    appLink: string;
    androidPackage: string;
    /** Buying online (login first), absolute URL. */
    ticketsUrl: string;
}

/**
 * The evenement link that organisatoren share ({link_url}/e/{code}). On a phone it first tries to open the app,
 * which then does what it always did; without the app you end up at buying tickets on the website.
 */
export default function EvenementLink({ evenement, appLink, androidPackage, ticketsUrl }: EvenementLinkProps) {
    const [soort, setSoort] = useState<Apparaat>('anders');
    const [proberen, setProberen] = useState(false);
    const teKoop = evenement.open && evenement.heeft_tickets;

    useEffect(() => {
        const s = apparaat();
        setSoort(s);
        if (s === 'anders') return;

        // Only try on its own once per tab, so "back" from the store or the tickets page doesn't bounce again.
        const sleutel = `lagapay-app-geprobeerd:${appLink}`;
        try {
            if (sessionStorage.getItem(sleutel)) return;
            sessionStorage.setItem(sleutel, '1');
        } catch {
            // No sessionStorage (private mode): just try.
        }

        setProberen(true);
        const fallback = teKoop ? ticketsUrl : window.location.href;

        if (s === 'android') {
            window.location.href = androidLink(appLink, androidPackage, fallback);
            return;
        }

        // iOS has no fallback for custom schemes: if the page is still in front after a moment, the app didn't open.
        const timer = window.setTimeout(() => {
            setProberen(false);
            if (document.visibilityState === 'visible' && teKoop) window.location.href = ticketsUrl;
        }, 1600);
        const weg = () => {
            if (document.visibilityState === 'hidden') window.clearTimeout(timer);
        };
        document.addEventListener('visibilitychange', weg);
        window.location.href = appLink;

        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', weg);
        };
    }, [appLink, androidPackage, ticketsUrl, teKoop]);

    const openAppHref = soort === 'android' ? androidLink(appLink, androidPackage, window.location.href) : appLink;

    return (
        <WebLayout title={evenement.naam}>
            <div className="space-y-8">
                <EvenementKop evenement={evenement} />

                <div className="rounded-3xl border border-ocean-lijn bg-ocean-vlak p-6 space-y-5">
                    {proberen ? (
                        <div className="flex items-center gap-3 text-sm text-ocean-tekst">
                            <div className="w-4 h-4 border-2 border-ocean-accent border-t-transparent rounded-full animate-spin" />
                            De LagaPay-app openen…
                        </div>
                    ) : (
                        <p className="text-sm leading-relaxed text-ocean-zacht">
                            {teKoop
                                ? 'Heb je de LagaPay-app? Open het evenement daar. Geen app? Koop je tickets hier online, je hebt alleen een account nodig.'
                                : !evenement.open
                                  ? 'Dit evenement is gesloten. Je kunt geen tickets meer kopen.'
                                  : evenement.start_datum && new Date(evenement.start_datum) > new Date()
                                    ? `Dit evenement is nog niet begonnen. Je kunt meedoen via de LagaPay-app vanaf ${datum(evenement.start_datum)}.`
                                    : 'Dit evenement heeft geen tickets. Doe mee via de LagaPay-app.'}
                        </p>
                    )}

                    <div className="flex flex-col sm:flex-row gap-3">
                        {teKoop && (
                            <a
                                href={ticketsUrl}
                                className="flex-1 py-3.5 px-4 bg-ocean-accent hover:bg-ocean-accent/85 text-ocean-bg text-center font-semibold rounded-xl transition-colors"
                            >
                                Koop tickets online
                            </a>
                        )}
                        {soort !== 'anders' && (
                            <a
                                href={openAppHref}
                                className="flex-1 py-3.5 px-4 bg-ocean-lijn hover:bg-ocean-lijn border border-ocean-lijn/60 text-ocean-tekst text-center font-semibold rounded-xl transition-colors"
                            >
                                Open in de app
                            </a>
                        )}
                    </div>
                </div>
            </div>
        </WebLayout>
    );
}
