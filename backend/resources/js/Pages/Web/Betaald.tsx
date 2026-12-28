import { useEffect, useState } from 'react';
import { androidLink, apparaat, type Apparaat } from '../../Components/Web/appLink';
import WebLayout from '../../Components/Web/WebLayout';

interface BetaaldProps {
    /** lagapay://betaald/{id}: the app's screen that shows how the payment went. */
    appLink: string;
    androidPackage: string;
}

/**
 * Where Mollie sends you after the checkout, paid or not: straight on to the app. Says nothing about the payment
 * itself, because anyone can open this page; the app asks the backend.
 */
export default function Betaald({ appLink, androidPackage }: BetaaldProps) {
    const [soort, setSoort] = useState<Apparaat>('anders');
    const href = soort === 'android' ? androidLink(appLink, androidPackage, window.location.href) : appLink;

    useEffect(() => {
        const s = apparaat();
        setSoort(s);
        if (s === 'anders') return;

        // Once per tab: without the app, Android comes back to this page.
        const sleutel = `lagapay-app-geprobeerd:${appLink}`;
        try {
            if (sessionStorage.getItem(sleutel)) return;
            sessionStorage.setItem(sleutel, '1');
        } catch {
            return;
        }

        window.location.href = s === 'android' ? androidLink(appLink, androidPackage, window.location.href) : appLink;
    }, [appLink, androidPackage]);

    return (
        <WebLayout title="Terug naar de app">
            <div className="space-y-8 text-center">
                <div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-white">Terug naar de app</h1>
                    <p className="mt-3 text-zinc-400">
                        In de LagaPay-app zie je of je betaling gelukt is.
                        {soort === 'anders' && ' Je kunt dit venster sluiten.'}
                    </p>
                </div>

                {soort !== 'anders' && (
                    <a
                        href={href}
                        className="block py-3.5 px-4 bg-purple-700 hover:bg-purple-800 text-white text-center font-semibold rounded-xl transition-colors"
                    >
                        Open de app
                    </a>
                )}
            </div>
        </WebLayout>
    );
}
