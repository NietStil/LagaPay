import React, { useEffect, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { bevestig } from '../Bevestig';
import TransactieTijdlijn from '../TransactieTijdlijn';

export type Rol = 'gebruiker' | 'organizator' | 'admin';

export const ROLLEN: Rol[] = ['gebruiker', 'organizator', 'admin'];

const ROL_RANG: Record<Rol, number> = { gebruiker: 0, organizator: 1, admin: 2 };

export interface Paginering<T> {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
    prev_page_url: string | null;
    next_page_url: string | null;
}

export const kaart = 'bg-zinc-900 border border-zinc-800 rounded-2xl';

export const invoer =
    'w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500 transition-colors';

export function volledigeNaam(g: { voornaam: string; tussenvoegsels?: string | null; achternaam: string }): string {
    return [g.voornaam, g.tussenvoegsels, g.achternaam].filter(Boolean).join(' ');
}

export const euro = (bedrag: number | string | null | undefined) =>
    new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(Number(bedrag ?? 0));

export const getal = (n: number | string | null | undefined) => new Intl.NumberFormat('nl-NL').format(Number(n ?? 0));

export const datum = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');

export function RolBadge({ rol }: { rol: string }) {
    const stijl =
        rol === 'admin'
            ? 'bg-purple-700/30 text-purple-100 border-purple-600/60'
            : rol === 'organizator'
              ? 'bg-purple-950 text-purple-200 border-purple-800/60'
              : 'bg-zinc-800/60 text-zinc-300 border-zinc-700';
    return <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border ${stijl}`}>{rol}</span>;
}

export function VerwijderdBadge({ op }: { op: string }) {
    return (
        <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-red-950 text-rose-300 border-red-900">
            verwijderd {datum(op)}
        </span>
    );
}

export function OpenBadge({ open }: { open: boolean }) {
    return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${open ? 'text-emerald-400' : 'text-zinc-500'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${open ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
            {open ? 'open' : 'dicht'}
        </span>
    );
}

/** Changes a gebruiker's rol. Taking a rol away (lower rol) asks first. Not for yourself or a deleted account. */
export function RolKiezer({ gebruiker }: { gebruiker: { id: number; rol: Rol; voornaam: string; tussenvoegsels?: string | null; achternaam: string; verwijderd_op?: string | null } }) {
    const { auth } = usePage().props as unknown as { auth: { user: { id: number } } };
    const [bezig, setBezig] = useState(false);

    if (gebruiker.id === auth.user.id || gebruiker.verwijderd_op) {
        return <RolBadge rol={gebruiker.rol} />;
    }

    const wijzig = async (nieuw: Rol) => {
        if (nieuw === gebruiker.rol) return;
        if (ROL_RANG[nieuw] < ROL_RANG[gebruiker.rol]) {
            const ok = await bevestig(
                'Rol verlagen',
                `${volledigeNaam(gebruiker)} wordt ${nieuw} en verliest de rechten van ${gebruiker.rol}.`,
                { bevestigLabel: 'Verlagen', destructief: true },
            );
            if (!ok) return;
        }
        router.put(`/beheer/gebruikers/${gebruiker.id}/rol`, { rol: nieuw }, { preserveScroll: true, onStart: () => setBezig(true), onFinish: () => setBezig(false) });
    };

    return (
        <select
            value={gebruiker.rol}
            disabled={bezig}
            onChange={(e) => wijzig(e.target.value as Rol)}
            className="bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-200 px-2 py-1 focus:outline-none focus:border-purple-500"
            aria-label={`Rol van ${volledigeNaam(gebruiker)}`}
        >
            {ROLLEN.map((r) => (
                <option key={r} value={r}>
                    {r}
                </option>
            ))}
        </select>
    );
}

/** Opens or closes an evenement. Closing asks first: it logs every terminal out. */
export function OpenSchakelaar({ evenement }: { evenement: { id: number; naam: string; open: boolean } }) {
    const [bezig, setBezig] = useState(false);

    const wissel = async () => {
        if (evenement.open) {
            const ok = await bevestig(
                'Evenement sluiten',
                `${evenement.naam} gaat dicht. Alle terminals worden uitgelogd en deelnemers kunnen niet meer betalen.`,
                { bevestigLabel: 'Sluiten', destructief: true },
            );
            if (!ok) return;
        }
        router.put(`/beheer/evenementen/${evenement.id}/open`, { open: !evenement.open }, { preserveScroll: true, onStart: () => setBezig(true), onFinish: () => setBezig(false) });
    };

    return (
        <button
            type="button"
            role="switch"
            aria-checked={evenement.open}
            aria-label={`${evenement.naam} ${evenement.open ? 'sluiten' : 'openen'}`}
            disabled={bezig}
            onClick={wissel}
            className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50 ${evenement.open ? 'bg-purple-700' : 'bg-zinc-700'}`}
        >
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${evenement.open ? 'left-[18px]' : 'left-0.5'}`} />
        </button>
    );
}

/** Search box that updates ?zoek= (with a short delay), keeping the other filters. */
export function Zoekveld({ pad, waarde, filters = {}, placeholder }: { pad: string; waarde: string; filters?: Record<string, unknown>; placeholder: string }) {
    const [zoek, setZoek] = useState(waarde);

    useEffect(() => {
        if (zoek === waarde) return;
        const t = setTimeout(() => router.get(pad, { ...filters, zoek: zoek || undefined }, { preserveState: true, replace: true, preserveScroll: true }), 300);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [zoek]);

    return <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder={placeholder} className={`${invoer} lg:w-72`} />;
}

export function Bladeren({ pagina }: { pagina: Paginering<unknown> }) {
    if (pagina.last_page <= 1) return null;
    const knop = 'px-3 py-1.5 rounded-xl border border-zinc-800 text-sm text-zinc-300 hover:border-zinc-700 hover:text-white';
    return (
        <div className="flex items-center justify-between text-sm text-zinc-400">
            <span>
                Pagina {pagina.current_page} van {pagina.last_page} · {getal(pagina.total)} totaal
            </span>
            <div className="flex gap-2">
                {pagina.prev_page_url && (
                    <Link href={pagina.prev_page_url} preserveScroll className={knop}>
                        Vorige
                    </Link>
                )}
                {pagina.next_page_url && (
                    <Link href={pagina.next_page_url} preserveScroll className={knop}>
                        Volgende
                    </Link>
                )}
            </div>
        </div>
    );
}

export function LegeRij({ kolommen, tekst }: { kolommen: number; tekst: string }) {
    return (
        <tr>
            <td colSpan={kolommen} className="px-4 py-10 text-center text-sm text-zinc-500">
                {tekst}
            </td>
        </tr>
    );
}

export const th = 'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-500';
export const td = 'px-4 py-3 text-sm text-zinc-300';

/* ---------- Expandable rows: details loaded as JSON when a row opens ---------- */

/** Loads JSON from a beheer details route (same origin, session cookie). url null = not loaded (row closed). */
export function useDetails<T>(url: string | null) {
    const [data, setData] = useState<T | null>(null);
    const [fout, setFout] = useState<string | null>(null);
    const [versie, setVersie] = useState(0);

    useEffect(() => {
        if (!url) return;
        let weg = false;
        setFout(null);
        haalJson<T>(url)
            .then((d) => !weg && setData(d))
            .catch(() => !weg && setFout('Kon de gegevens niet laden.'));
        return () => {
            weg = true;
        };
    }, [url, versie]);

    return { data, fout, laden: !!url && !data && !fout, herlaad: () => setVersie((v) => v + 1) };
}

export async function haalJson<T>(url: string): Promise<T> {
    const antwoord = await fetch(url, { headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' });
    if (!antwoord.ok) throw new Error(String(antwoord.status));
    return antwoord.json() as Promise<T>;
}

export function Chevron({ open }: { open: boolean }) {
    return (
        <svg className={`w-4 h-4 text-purple-400 transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
    );
}

/** The panel under an opened row (same look as the organisator's Deelnemers dropdown). */
export function UitklapPaneel({ kolommen, children }: { kolommen: number; children: React.ReactNode }) {
    return (
        <tr className="bg-zinc-900/90 border-l-4 border-l-purple-500">
            <td colSpan={kolommen} className="px-6 pb-5 pt-1">
                <div className="pt-3 border-t border-zinc-800/80">{children}</div>
            </td>
        </tr>
    );
}

export function Laden({ fout }: { fout?: string | null }) {
    return <p className={`py-4 text-sm ${fout ? 'text-rose-400' : 'text-zinc-500'}`}>{fout ?? 'Laden…'}</p>;
}

export interface TransactieRij {
    id: number;
    type: string;
    label: string;
    bedrag: number;
    datum: string | null;
    groep: string | null;
    gebruiker: string | null;
    /** "Lisa heeft 6 munten uitgegeven", like the organisator's timeline. */
    bericht: string;
    soort: 'af' | 'bij' | 'anders';
}

export interface TransactiePagina {
    items: TransactieRij[];
    meer: boolean;
    totaal: number;
}

/** The transacties timeline with paging: the next page loads when you scroll to the bottom. */
export function TransactieGeschiedenis({ eerste, meerUrl, leegTekst }: { eerste: TransactiePagina; meerUrl: (voorId: number) => string; leegTekst?: string }) {
    const [items, setItems] = useState(eerste.items);
    const [meer, setMeer] = useState(eerste.meer);
    const [bezig, setBezig] = useState(false);

    useEffect(() => {
        setItems(eerste.items);
        setMeer(eerste.meer);
    }, [eerste]);

    const laadMeer = async () => {
        const laatste = items[items.length - 1];
        if (!laatste || bezig) return;
        setBezig(true);
        try {
            const volgende = await haalJson<TransactiePagina>(meerUrl(laatste.id));
            setItems((huidig) => [...huidig, ...volgende.items]);
            setMeer(volgende.meer);
        } finally {
            setBezig(false);
        }
    };

    return (
        <TransactieTijdlijn
            items={items.map((t) => ({ id: t.id, bericht: t.bericht, datum: t.datum, soort: t.soort }))}
            aantal={eerste.totaal}
            leegTekst={leegTekst}
            heeftMeer={meer}
            bezig={bezig}
            onMeer={laadMeer}
        />
    );
}

export const kleineKnop = 'px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap';
export const rodeKnop = `${kleineKnop} bg-red-950 border-red-900 text-rose-300 hover:bg-red-900/60`;
export const groeneKnop = `${kleineKnop} border-emerald-800 text-emerald-300 hover:bg-emerald-950/60`;
export const grijzeKnop = `${kleineKnop} border-zinc-700 text-zinc-300 hover:bg-zinc-800`;
