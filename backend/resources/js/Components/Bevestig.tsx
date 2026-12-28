import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';

export interface BevestigOpties {
    /** Default 'OK'. */
    bevestigLabel?: string;
    /** Default 'Annuleren'. */
    annuleerLabel?: string;
    /** Red confirm button (delete, block, ...). */
    destructief?: boolean;
}

/**
 * A confirm pop-up in LagaPay's style, instead of the browser's confirm(). Resolves true when confirmed.
 * Works on any page (website and dashboard): it mounts itself on <body> and removes itself when closed.
 * The same look as the app's pop-up (frontend/src/components/lagapay/melding-host.tsx).
 *
 *   if (!(await bevestig('Groep verwijderen', 'Weet je het zeker?', { bevestigLabel: 'Verwijderen', destructief: true }))) return;
 */
export function bevestig(titel: string, tekst: string, opties: BevestigOpties = {}): Promise<boolean> {
    return new Promise((resolve) => {
        const plek = document.createElement('div');
        document.body.appendChild(plek);
        const root = createRoot(plek);

        const sluit = (bevestigd: boolean) => {
            root.unmount();
            plek.remove();
            resolve(bevestigd);
        };

        root.render(<BevestigPopup titel={titel} tekst={tekst} opties={opties} onSluit={sluit} />);
    });
}

function BevestigPopup({ titel, tekst, opties, onSluit }: { titel: string; tekst: string; opties: BevestigOpties; onSluit: (bevestigd: boolean) => void }) {
    const { bevestigLabel = 'OK', annuleerLabel = 'Annuleren', destructief = false } = opties;
    const annuleerKnop = useRef<HTMLButtonElement>(null);

    // Escape cancels; focus starts on Annuleren so Enter doesn't delete something by accident.
    useEffect(() => {
        annuleerKnop.current?.focus();
        const toets = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onSluit(false);
        };
        window.addEventListener('keydown', toets);
        return () => window.removeEventListener('keydown', toets);
    }, [onSluit]);

    const knop = 'flex-1 py-3 rounded-[14px] text-[15px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ocean-accent';

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 px-6 font-sans" onClick={() => onSluit(false)}>
            <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="bevestig-titel"
                aria-describedby="bevestig-tekst"
                className="w-full max-w-[380px] space-y-5 rounded-3xl border border-ocean-lijn bg-ocean-vlak p-5 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="space-y-1.5">
                    <h2 id="bevestig-titel" className="text-lg font-bold text-ocean-tekst">
                        {titel}
                    </h2>
                    <p id="bevestig-tekst" className="text-sm leading-5 text-ocean-zacht">
                        {tekst}
                    </p>
                </div>
                <div className="flex gap-3">
                    <button ref={annuleerKnop} type="button" onClick={() => onSluit(false)} className={`${knop} bg-ocean-vlak border border-ocean-lijn text-ocean-tekst hover:bg-ocean-lijn`}>
                        {annuleerLabel}
                    </button>
                    <button
                        type="button"
                        onClick={() => onSluit(true)}
                        className={`${knop} ${destructief ? 'bg-ocean-rood border border-ocean-rood text-ocean-tekst hover:brightness-110' : 'bg-ocean-accent text-ocean-bg hover:bg-ocean-accent/85'}`}
                    >
                        {bevestigLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
