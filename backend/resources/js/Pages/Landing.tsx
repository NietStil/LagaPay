import { Head } from '@inertiajs/react';
import { WebHeader } from '../Components/Web/WebLayout';

const STAPPEN = [
    {
        titel: 'Koop je ticket',
        tekst: 'Via de link van het evenement, in een paar tikken.',
    },
    {
        titel: 'Waardeer munten op',
        tekst: 'Voor jezelf, of samen met je vrienden in een groep.',
    },
    {
        titel: 'Betaal met je kaart',
        tekst: 'Eén tik aan de bar, het saldo zie je meteen in de app.',
    },
];

interface LandingProps {
    /** Login of the organisator dashboard (organisator.*). */
    organisatorUrl: string;
}

/** Public landing page on the main domain. */
export default function Landing({ organisatorUrl }: LandingProps) {
    return (
        <div className="min-h-screen bg-ocean-bg flex flex-col font-sans text-ocean-tekst selection:bg-ocean-lijn selection:text-ocean-tekst">
            <Head title="Betalen op evenementen" />

            <WebHeader organisatorUrl={organisatorUrl} />

            <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-16">
                <div className="text-center max-w-2xl">
                    <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-ocean-tekst mb-5">
                        Betalen op evenementen, <span className="text-ocean-accent">zonder gedoe</span>
                    </h1>
                    <p className="text-ocean-zacht text-base sm:text-lg leading-relaxed">
                        Met LagaPay koop je je ticket, waardeer je munten op en betaal je aan de bar met één kaart.
                        Alleen of samen met je groep.
                    </p>
                </div>

                <ol className="mt-12 grid w-full max-w-4xl gap-4 sm:grid-cols-3">
                    {STAPPEN.map((stap, i) => (
                        <li key={stap.titel} className="rounded-2xl border border-ocean-lijn bg-ocean-vlak p-5">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-ocean-accent/15 text-sm font-bold text-ocean-tekst">
                                {i + 1}
                            </span>
                            <h2 className="mt-4 font-semibold text-ocean-tekst">{stap.titel}</h2>
                            <p className="mt-1.5 text-sm leading-relaxed text-ocean-zacht">{stap.tekst}</p>
                        </li>
                    ))}
                </ol>
            </main>

            <footer className="border-t border-ocean-lijn/80 px-4 sm:px-6 py-6 text-center text-xs text-ocean-zacht">
                © {new Date().getFullYear()} LagaPay
            </footer>
        </div>
    );
}
