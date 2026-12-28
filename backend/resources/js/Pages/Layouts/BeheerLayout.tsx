import React from 'react';
import { usePage } from '@inertiajs/react';
import DashboardLayout from './DashboardLayout';

/** The beheer pages (/beheer/*, only rol 'admin'): the dashboard (its top bar has the beheer tabs) with a title and the one-off status message. */
export default function BeheerLayout({ titel, acties, children }: { titel: string; acties?: React.ReactNode; children: React.ReactNode }) {
    const { props } = usePage();
    const status = (props as { status?: string | null }).status;
    const fouten = Object.values((props as { errors?: Record<string, string> }).errors ?? {});

    return (
        <DashboardLayout>
            <div className="w-full lg:px-[10%] space-y-6">
                <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-ocean-lijn/80">
                    <h2 className="text-xl font-bold text-ocean-tekst tracking-tight mr-2">{titel}</h2>
                    {acties && <div className="w-full lg:w-auto lg:ml-auto">{acties}</div>}
                </div>

                {status && <div className="rounded-xl border border-ocean-accent/60 bg-ocean-accent/15 px-4 py-3 text-sm text-ocean-tekst">{status}</div>}
                {fouten.length > 0 && (
                    <div className="rounded-xl border border-rose-300/50 bg-rose-300/10 px-4 py-3 text-sm text-rose-300">{fouten.join(' ')}</div>
                )}

                {children}
            </div>
        </DashboardLayout>
    );
}
