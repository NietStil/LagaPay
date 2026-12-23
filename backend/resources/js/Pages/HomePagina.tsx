import React from 'react';
import { Link, router } from "@inertiajs/react";
import TopBalk, { balkKnop } from '../Components/TopBalk';

export default function HomePagina() {
    return (
        <div className="min-h-screen bg-ocean-bg flex flex-col font-sans text-ocean-tekst selection:bg-ocean-lijn selection:text-ocean-tekst">
            {/* Guest Navigation Bar */}
            <TopBalk
                href="/"
                rechts={
                    <Link href="/login" className={balkKnop}>
                        Inloggen
                    </Link>
                }
            />

            {/* Guest Hero Area */}
            <main className="flex-1 flex items-center justify-center p-6">
                <div className="text-center max-w-xl">
                    <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-ocean-vlak text-ocean-tekst mb-6 border border-ocean-lijn shadow-sm">
                        <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                            <path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                    </div>

                    <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-ocean-tekst mb-4">
                        Welkom bij <span className="text-ocean-accent">LagaPay</span>
                    </h1>

                    <p className="text-ocean-zacht text-base sm:text-lg mb-8 leading-relaxed">
                        Meld je aan of maak een account aan om eenvoudig al je betalingen en accounts te beheren.
                    </p>

                    <div className="flex flex-col sm:flex-row justify-center gap-4">
                        <button
                            onClick={() => router.get('/login')}
                            className="px-8 py-3.5 rounded-xl bg-ocean-accent hover:bg-ocean-accent/85 active:bg-ocean-accent text-ocean-bg font-semibold text-sm transition-all"
                        >
                            Nu Inloggen
                        </button>
                        {/*<button*/}
                        {/*    onClick={() => router.get('/register')}*/}
                        {/*    className="px-8 py-3.5 rounded-xl bg-ocean-vlak border border-ocean-lijn/80 hover:bg-ocean-lijn text-ocean-tekst hover:text-ocean-tekst font-semibold text-sm transition-all"*/}
                        {/*>*/}
                        {/*    Account Aanmaken*/}
                        {/*</button>*/}
                    </div>
                </div>
            </main>
        </div>
    );
}
