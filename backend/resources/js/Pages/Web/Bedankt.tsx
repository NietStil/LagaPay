import { useEffect, useState } from 'react';
import WebLayout from '../../Components/Web/WebLayout';

interface BedanktProps {
    /** Name of the evenement I just bought tickets for. */
    evenement: string;
    /** How many tickets I bought. */
    aantal: number;
    /** lagapay://e/{code}: opens this evenement in the app. */
    appLink: string;
    androidPackage: string;
}

type Apparaat = 'android' | 'ios' | 'anders';

function apparaat(): Apparaat {
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    return 'anders';
}

/**
 * Shown right after buying tickets on the website. The session has ended by now: the tickets (QR codes) are only
 * in the LagaPay app, where you log in with the same account.
 */
export default function Bedankt({ evenement, aantal, appLink, androidPackage }: BedanktProps) {
    const [soort, setSoort] = useState<Apparaat>('anders');
    useEffect(() => setSoort(apparaat()), []);

    const playStore = `https://play.google.com/store/apps/details?id=${encodeURIComponent(androidPackage)}`;

    return (
        <WebLayout title="Bedankt voor je aankoop">
            <div className="space-y-8 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-950/60 border border-emerald-800/50">
                    <svg className="h-8 w-8 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
                        <polyline points="20 6 9 17 4 12" />
                    </svg>
                </div>

                <div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-white">Bedankt voor je aankoop!</h1>
                    <p className="mt-3 text-zinc-400">
                        Je hebt {aantal} {aantal === 1 ? 'ticket' : 'tickets'} gekocht voor <span className="font-semibold text-zinc-200">{evenement}</span>.
                    </p>
                </div>

                <div className="rounded-3xl border border-zinc-800 bg-zinc-900 p-6 space-y-5 text-left">
                    <p className="text-sm leading-relaxed text-zinc-300">
                        Je tickets staan in de <span className="font-semibold text-white">LagaPay-app</span>. Download de app en log in met
                        hetzelfde account om je QR-codes te zien. Die laat je bij de ingang scannen.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-3">
                        {soort !== 'anders' && (
                            <a
                                href={appLink}
                                className="flex-1 py-3.5 px-4 bg-purple-700 hover:bg-purple-800 text-white text-center font-semibold rounded-xl transition-colors"
                            >
                                Open de app
                            </a>
                        )}
                        {soort !== 'ios' && (
                            <a
                                href={playStore}
                                className="flex-1 py-3.5 px-4 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700/60 text-zinc-100 text-center font-semibold rounded-xl transition-colors"
                            >
                                Download voor Android
                            </a>
                        )}
                    </div>
                </div>
            </div>
        </WebLayout>
    );
}
