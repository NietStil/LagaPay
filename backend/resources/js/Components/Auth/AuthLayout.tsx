import React from 'react';
import { Head } from '@inertiajs/react';

/** Shared classes of the fields, buttons and links on the login pages (both domains). */
export const veld =
    'w-full min-w-0 h-12 px-4 rounded-xl border border-ocean-rand bg-ocean-bg text-ocean-tekst text-[15px] placeholder-ocean-zacht focus:outline-none focus:border-ocean-accent';
export const veldLabel = 'block mb-[7px] font-semibold';
export const hoofdKnop =
    'w-full h-[50px] rounded-xl bg-ocean-accent text-ocean-bg font-bold flex items-center justify-center hover:bg-ocean-accent/85 transition-colors disabled:opacity-70';
export const link = 'font-bold text-ocean-accent hover:text-ocean-tekst transition-colors';
export const veldFout = 'mt-1 block text-sm text-rose-300';

export function Spinner() {
    return <div className="w-5 h-5 border-2 border-ocean-bg border-t-transparent rounded-full animate-spin" />;
}

/** A status or error message above a form. */
export function FormMelding({ fout = false, children }: { fout?: boolean; children: React.ReactNode }) {
    const stijl = fout ? 'border-rose-300 text-rose-300' : 'border-ocean-accent text-ocean-tekst';

    return <div className={`rounded-xl border-[1.5px] px-4 py-3 text-sm font-semibold ${stijl}`}>{children}</div>;
}

interface AuthLayoutProps {
    /** Browser tab title. */
    title: string;
    kop: string;
    onderkop: React.ReactNode;
    children: React.ReactNode;
}

/** Split screen of every login page: the LagaPay panel on the left, the form on the right (stacked on a phone). */
export default function AuthLayout({ title, kop, onderkop, children }: AuthLayoutProps) {
    return (
        <div className="min-h-screen flex flex-col lg:flex-row bg-ocean-bg text-ocean-tekst text-[15px] font-sans selection:bg-ocean-lijn">
            <Head title={title} />

            <aside className="lg:flex-1 flex flex-col justify-between gap-8 px-6 py-5 lg:px-12 lg:py-10 bg-ocean-accent text-ocean-bg">
                <span className="text-[26px] font-bold select-none">LagaPay</span>
                <div className="hidden lg:flex flex-col gap-8">
                    <div aria-hidden="true" className="w-[236px] h-[236px] rounded-full bg-ocean-bg text-ocean-accent p-2.5">
                        <div className="w-full h-full rounded-full border-[3px] border-dotted border-ocean-accent flex flex-col items-center justify-center">
                            <span className="text-[76px] leading-none font-bold [font-stretch:78%]">24</span>
                            <span className="font-bold">munten</span>
                        </div>
                    </div>
                    <p className="max-w-[480px] text-[52px] leading-[1.05] font-bold [font-stretch:78%]">Betalen op evenementen, met één kaart.</p>
                </div>
                <div className="hidden lg:block" />
            </aside>

            <main className="flex-1 flex items-center justify-center px-6 py-10">
                <div className="w-full max-w-[420px] flex flex-col gap-[18px]">
                    <div>
                        <h1 className="text-[42px] leading-[1.1] font-bold [font-stretch:78%]">{kop}</h1>
                        <p className="mt-2 text-ocean-zacht">{onderkop}</p>
                    </div>
                    {children}
                </div>
            </main>
        </div>
    );
}
