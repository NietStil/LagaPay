import React from 'react';

/**
 * An evenement's status for the organisator: gesloten (open = false), gepland (open, but it hasn't started yet) or
 * open (open and started). Lists show them in this order: open, gepland, gesloten.
 */
export type EvenementStatus = 'open' | 'gepland' | 'gesloten';

export const STATUS_VOLGORDE: EvenementStatus[] = ['open', 'gepland', 'gesloten'];

export const STATUS_LABEL: Record<EvenementStatus, string> = { open: 'Open', gepland: 'Gepland', gesloten: 'Gesloten' };

/** Badge colours: open green, gepland blue, gesloten grey. */
export const STATUS_KLEUR: Record<EvenementStatus, string> = {
    open: 'bg-emerald-950 text-emerald-300 border border-emerald-800/50',
    gepland: 'bg-blue-950 text-blue-300 border border-blue-800/50',
    gesloten: 'bg-zinc-800 text-zinc-400 border border-zinc-700/50',
};

/** Text colour for a status heading (same colours as the badges). */
export const STATUS_TEKST: Record<EvenementStatus, { tekst: string }> = {
    open: { tekst: 'text-emerald-400' },
    gepland: { tekst: 'text-blue-400' },
    gesloten: { tekst: 'text-zinc-400' },
};

export function evenementStatus(evenement: { open: boolean; start_datum: string | Date | null }, nu: Date = new Date()): EvenementStatus {
    if (!evenement.open) return 'gesloten';
    if (evenement.start_datum && new Date(evenement.start_datum) > nu) return 'gepland';
    return 'open';
}

type Datum = string | Date | null;

/** Within one status: open newest start first, gepland soonest start first, gesloten most recently ended first. */
export function sorteerBinnenStatus<T extends { start_datum: Datum; eind_datum: Datum }>(status: EvenementStatus, lijst: T[]): T[] {
    const tijd = (d: Datum) => (d ? new Date(d).getTime() : 0);
    return [...lijst].sort((a, b) =>
        status === 'gepland' ? tijd(a.start_datum) - tijd(b.start_datum) : status === 'open' ? tijd(b.start_datum) - tijd(a.start_datum) : tijd(b.eind_datum) - tijd(a.eind_datum),
    );
}

/** The order of the Overzicht and Mijn evenementen: open, gepland, gesloten, each sorted with sorteerBinnenStatus. */
export function groepeerOpStatus<T extends { open: boolean; start_datum: Datum; eind_datum: Datum }>(lijst: T[]): { status: EvenementStatus; lijst: T[] }[] {
    const nu = new Date();
    return STATUS_VOLGORDE.map((status) => ({
        status,
        lijst: sorteerBinnenStatus(status, lijst.filter((e) => evenementStatus(e, nu) === status)),
    })).filter((g) => g.lijst.length > 0);
}

export function sorteerOpStatus<T extends { open: boolean; start_datum: Datum; eind_datum: Datum }>(lijst: T[]): T[] {
    return groepeerOpStatus(lijst).flatMap((g) => g.lijst);
}

export function StatusBadge({ status }: { status: EvenementStatus }) {
    return <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_KLEUR[status]}`}>{STATUS_LABEL[status]}</span>;
}
