import React, { useState, useEffect, useRef } from 'react';
import { router } from '@inertiajs/react';
import DeelnameLink from '../../../Components/Evenementen/DeelnameLink';
import type { Evenement } from '../../../types/type';
import { bevestig } from '../../../Components/Bevestig';
import TransactieTijdlijn, { soortUitBericht } from '../../../Components/TransactieTijdlijn';

interface SelectedEvenementProps {
    evenement: Evenement;
    deelnemers: any;
    setPage?: (page: any) => void;
    transacties: any;
    /** 'terminals': the Terminals tab (same table and options, plus the terminal code and a Status column). */
    soort?: 'deelnemers' | 'terminals';
}

export default function Deelnemers({ evenement, deelnemers, transacties, soort = 'deelnemers' }: SelectedEvenementProps) {
    const terminals = soort === 'terminals';
    const getInitialSearch = () => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            return params.get('search') || '';
        }
        return '';
    };

    const [searchQuery, setSearchQuery] = useState(getInitialSearch());
    const [activeMenuId, setActiveMenuId] = useState<number | null>(null);
    const [selectedGebruiker, setSelectedGebruiker] = useState<any | null>(null);
    const menuRef = useRef<HTMLTableCellElement | null>(null);

    const list: any[] = Array.isArray(deelnemers)
        ? deelnemers
        : (deelnemers?.data || []);

    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setActiveMenuId(null);
            }
        };

        if (activeMenuId !== null) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [activeMenuId]);

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setSearchQuery(val);

        router.get(
            `/dashboard/evenementen/${evenement.id}`,
            { tab: soort, search: val },
            { preserveState: true, replace: true, preserveScroll: true }
        );
    };

    const handleKickUser = async (gebruikerId: number) => {
        if (await bevestig('Deelnemer blokkeren', 'Weet je zeker dat je deze deelnemer wilt blokkeren voor dit evenement?', { bevestigLabel: 'Blokkeren', destructief: true })) {
            router.delete(`/dashboard/evenementen/${evenement.id}/deelnemers/${gebruikerId}`, {
                preserveScroll: true,
                onSuccess: () => setActiveMenuId(null),
            });
        }
    };

    const handleUnblock = (gebruikerId: number) => {
        router.post(`/dashboard/evenementen/${evenement.id}/deelnemers/${gebruikerId}/deblokkeren`, {}, {
            preserveScroll: true,
            onSuccess: () => setActiveMenuId(null),
        });
    };

    const handleDisableKaarten = async (gebruikerId: number) => {
        if (await bevestig('Kaarten deactiveren', 'Weet je zeker dat je alle kaarten van deze deelnemer wilt deactiveren?', { bevestigLabel: 'Deactiveren', destructief: true })) {
            router.post(`/dashboard/evenementen/${evenement.id}/deelnemers/${gebruikerId}/disable-kaarten`, {}, {
                preserveScroll: true,
                onSuccess: () => setActiveMenuId(null),
            });
        }
    };

    const handleKickGroepen = async (gebruikerId: number) => {
        if (await bevestig('Uit groepen verwijderen', 'Weet je zeker dat je deze deelnemer wilt verwijderen uit alle groepen van dit evenement?', { bevestigLabel: 'Verwijderen', destructief: true })) {
            router.post(`/dashboard/evenementen/${evenement.id}/deelnemers/${gebruikerId}/kick-groepen`, {}, {
                preserveScroll: true,
                onSuccess: () => setActiveMenuId(null),
            });
        }
    };

    const totalDeelnemersCount = deelnemers?.total ?? list.length;

    return (
        <div className="min-h-screen bg-ocean-bg text-ocean-tekst font-sans p-4 sm:p-6 lg:p-8">
            <div className="max-w-7xl mx-auto space-y-6">
                {/* Header Card */}
                <div className="bg-ocean-vlak border border-ocean-lijn rounded-2xl p-6 space-y-2 shadow-xl flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => router.get('/dashboard/evenementen')}
                            className="p-1.5 rounded-lg bg-ocean-lijn hover:bg-ocean-lijn text-ocean-zacht hover:text-ocean-tekst transition-colors"
                            title="Terug naar evenementen"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <h1 className="text-2xl font-extrabold text-ocean-tekst tracking-tight">
                            {terminals ? 'Terminals' : 'Deelnemers'} &mdash; <span className="text-ocean-tekst">{evenement.naam}</span>
                        </h1>
                    </div>

                    <div className="text-sm font-semibold text-ocean-zacht">
                        Totaal: <span className="text-ocean-tekst font-bold">{totalDeelnemersCount}</span> {terminals ? 'terminals' : 'deelnemers'}
                    </div>
                </div>

                {terminals && <DeelnameLink evenement={evenement} soort="terminal" />}

                {/* Search Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-ocean-vlak border border-ocean-lijn p-4 rounded-2xl">
                    <div className="relative flex-1">
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={handleSearchChange}
                            placeholder={terminals ? 'Zoek terminal op naam of e-mail...' : 'Zoek deelnemer op naam of e-mail...'}
                            className="w-full pl-9 pr-4 py-2.5 bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst placeholder-ocean-zacht focus:outline-none focus:border-ocean-accent transition-colors"
                        />
                        <svg className="w-4 h-4 text-ocean-zacht absolute left-3 top-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                            <circle cx="11" cy="11" r="8" />
                            <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                    </div>
                </div>

                {/* Deelnemers Table */}
                {list.length === 0 ? (
                    <div className="bg-ocean-vlak border border-ocean-lijn rounded-2xl p-12 text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-ocean-bg border border-ocean-lijn text-ocean-zacht flex items-center justify-center mx-auto">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                            </svg>
                        </div>
                        <h3 className="text-lg font-bold text-ocean-tekst">{terminals ? 'Geen terminals gevonden' : 'Geen deelnemers gevonden'}</h3>
                        <p className="text-sm text-ocean-zacht max-w-md mx-auto">
                            {searchQuery
                                ? `Er zijn geen ${terminals ? 'terminals' : 'deelnemers'} die overeenkomen met "${searchQuery}".`
                                : terminals
                                    ? 'Er heeft zich nog geen toestel als terminal aangemeld. Scan de terminal-QR-code hierboven in de LagaPay app.'
                                    : 'Er zijn momenteel geen geregistreerde deelnemers gekoppeld aan dit evenement.'}
                        </p>
                    </div>
                ) : (
                    <div className="bg-ocean-vlak border border-ocean-lijn rounded-2xl shadow-xl overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-ocean-bg text-ocean-zacht text-xs uppercase font-semibold border-b border-ocean-lijn">
                                    <tr>
                                        <th className="px-6 py-4">{terminals ? 'Terminal' : 'Deelnemer'}</th>
                                        <th className="px-6 py-4">E-mail</th>
                                        <th className="px-6 py-4">{terminals ? 'Status' : 'Ticket'}</th>
                                        <th className="px-6 py-4">Groep(en)</th>
                                        <th className="px-6 py-4">NFC Kaart</th>
                                        <th className="px-6 py-4 text-right">Saldo</th>
                                        <th className="px-6 py-4 text-center">Acties</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-ocean-lijn/60 text-ocean-tekst">
                                    {list.map((gebruiker, index) => {
                                        const nameParts = [gebruiker.voornaam, gebruiker.tussenvoegsels, gebruiker.achternaam].filter(Boolean);
                                        const fullName = nameParts.join(' ') || 'Onbekende Deelnemer';
                                        const isMenuOpen = activeMenuId === gebruiker.id;
                                        const isSelected = selectedGebruiker?.id === gebruiker.id;
                                        const isNearBottom = index >= list.length - 3 && list.length >= 3;

                                        return (
                                            <React.Fragment key={gebruiker.id}>
                                                <tr
                                                    onClick={() => setSelectedGebruiker(isSelected ? null : gebruiker)}
                                                    className={`cursor-pointer transition-colors select-none ${
                                                        isSelected ? 'bg-ocean-vlak/90 border-l-4 border-l-ocean-accent' : 'hover:bg-ocean-lijn/40'
                                                    }`}
                                                >
                                                    <td className="px-6 py-4 font-bold text-ocean-tekst whitespace-nowrap flex items-center gap-2">
                                                        <svg
                                                            className={`w-4 h-4 text-ocean-accent transition-transform duration-200 shrink-0 ${
                                                                isSelected ? 'rotate-180' : ''
                                                            }`}
                                                            fill="none"
                                                            stroke="currentColor"
                                                            strokeWidth="2"
                                                            viewBox="0 0 24 24"
                                                        >
                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                                        </svg>
                                                        <span>{fullName}</span>
                                                        {gebruiker.geblokkeerd ? (
                                                            <span className="px-2 py-0.5 rounded bg-rose-300/10 text-rose-300 border border-rose-300/50 text-[10px] font-semibold">
                                                                Geblokkeerd
                                                            </span>
                                                        ) : null}
                                                    </td>
                                                    <td className="px-6 py-4 text-ocean-zacht text-xs">
                                                        {gebruiker.email}
                                                    </td>
                                                    <td className="px-6 py-4 text-xs font-medium text-ocean-tekst">
                                                        {terminals ? <TerminalStatus actief={!!gebruiker.actief} /> : (gebruiker.ticket_naam || '-')}
                                                    </td>
                                                    <td className="px-6 py-4 text-xs">
                                                        {gebruiker.groepen_namen ? (
                                                            <span className="px-2 py-0.5 rounded bg-ocean-bg text-ocean-tekst border border-ocean-lijn font-medium">
                                                                {gebruiker.groepen_namen}
                                                            </span>
                                                        ) : (
                                                            <span className="text-ocean-zacht italic">-</span>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 text-xs">
                                                        {gebruiker.kaarten_uids ? (
                                                            <span className="px-2 py-0.5 rounded bg-ocean-bg border border-ocean-lijn font-mono text-ocean-tekst">
                                                                {gebruiker.kaarten_uids.slice(0, 8)}...
                                                            </span>
                                                        ) : (
                                                            <span className="text-ocean-zacht italic">Geen kaart</span>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 text-right font-extrabold text-ocean-tekst whitespace-nowrap">
                                                        {gebruiker.saldo ?? 0} munten
                                                    </td>
                                                    <td
                                                        className="px-6 py-4 text-center relative"
                                                        ref={isMenuOpen ? menuRef : null}
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <button
                                                            onClick={() => setActiveMenuId(isMenuOpen ? null : gebruiker.id)}
                                                            className="p-1.5 rounded-lg bg-ocean-lijn hover:bg-ocean-lijn text-ocean-tekst hover:text-ocean-tekst transition-colors"
                                                            title="Opties"
                                                        >
                                                            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                                                            </svg>
                                                        </button>

                                                        {isMenuOpen && (
                                                            <div
                                                                className={`absolute right-6 z-30 w-56 bg-ocean-vlak border border-ocean-lijn rounded-xl shadow-2xl py-1 text-left ${
                                                                    isNearBottom ? 'bottom-12' : 'top-12'
                                                                }`}
                                                            >
                                                                {gebruiker.geblokkeerd ? (
                                                                <button
                                                                    onClick={() => handleUnblock(gebruiker.id)}
                                                                    className="w-full px-4 py-2.5 text-xs font-semibold text-ocean-accent hover:bg-ocean-lijn/80 flex items-center gap-2 transition-colors"
                                                                >
                                                                    <span>Deblokkeer deelnemer</span>
                                                                </button>
                                                                ) : (
                                                                <button
                                                                    onClick={() => handleKickUser(gebruiker.id)}
                                                                    className="w-full px-4 py-2.5 text-xs font-semibold text-rose-300 hover:bg-ocean-lijn/80 flex items-center gap-2 transition-colors"
                                                                >
                                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M13 7a4 4 0 11-8 0 4 4 0 018 0zM9 14a6 6 0 00-6 6h12a6 6 0 00-6-6zM21 12h-6" />
                                                                    </svg>
                                                                    <span>Blokkeer uit evenement</span>
                                                                </button>
                                                                )}

                                                                <button
                                                                    onClick={() => handleDisableKaarten(gebruiker.id)}
                                                                    className="w-full px-4 py-2.5 text-xs font-semibold text-ocean-tekst hover:bg-ocean-lijn/80 flex items-center gap-2 transition-colors"
                                                                >
                                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                                                                    </svg>
                                                                    <span>Deactiveer kaarten</span>
                                                                </button>

                                                                <button
                                                                    onClick={() => handleKickGroepen(gebruiker.id)}
                                                                    className="w-full px-4 py-2.5 text-xs font-semibold text-ocean-accent hover:bg-ocean-lijn/80 flex items-center gap-2 transition-colors"
                                                                >
                                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                                                                    </svg>
                                                                    <span>Verwijder uit alle groepen</span>
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>

                                                {/* Dropdown Panel attached directly to the participant row */}
                                                {isSelected && (
                                                    <tr className="bg-ocean-vlak/90 border-l-4 border-l-ocean-accent border-b border-b-ocean-lijn">
                                                        <td colSpan={7} className="px-8 pt-2 pb-6">
                                                            <div className="pt-3 border-t border-ocean-lijn/80">
                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                                                                    {/* Section 1: Details Info */}
                                                                    <div className="space-y-3">
                                                                        <div className="flex items-center justify-between pb-2 border-b border-ocean-lijn/80">
                                                                            <h4 className="text-xs font-bold uppercase tracking-wider text-ocean-zacht flex items-center gap-2">
                                                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                                                                </svg>
                                                                                {terminals ? 'Terminal Details' : 'Deelnemer Details'}
                                                                            </h4>
                                                                        </div>

                                                                        <div className="divide-y divide-ocean-lijn/50 pr-2">
                                                                            <div className="py-2 flex items-center justify-between gap-2">
                                                                                <span className="text-xs font-semibold text-ocean-zacht">Volledige Naam</span>
                                                                                <span className="text-xs font-medium text-ocean-tekst">{fullName}</span>
                                                                            </div>
                                                                            <div className="py-2 flex items-center justify-between gap-2">
                                                                                <span className="text-xs font-semibold text-ocean-zacht">E-mailadres</span>
                                                                                <span className="text-xs font-medium text-ocean-tekst">{gebruiker.email}</span>
                                                                            </div>
                                                                            {terminals && (
                                                                                <div className="py-2 flex items-center justify-between gap-2">
                                                                                    <span className="text-xs font-semibold text-ocean-zacht">Terminal</span>
                                                                                    <TerminalStatus actief={!!gebruiker.actief} />
                                                                                </div>
                                                                            )}
                                                                            <div className="py-2 flex items-center justify-between gap-2">
                                                                                <span className="text-xs font-semibold text-ocean-zacht">Ticket</span>
                                                                                <span className="text-xs font-medium text-ocean-tekst">{gebruiker.ticket_naam || '-'}</span>
                                                                            </div>
                                                                            <div className="py-2 flex items-center justify-between gap-2">
                                                                                <span className="text-xs font-semibold text-ocean-zacht">Gekoppelde Groep(en)</span>
                                                                                <span className="text-xs font-medium text-ocean-tekst">{gebruiker.groepen_namen || '-'}</span>
                                                                            </div>
                                                                            <div className="py-2 flex items-center justify-between gap-2">
                                                                                <span className="text-xs font-semibold text-ocean-zacht">Actieve NFC Kaart</span>
                                                                                <span className="text-xs font-mono text-ocean-tekst">{gebruiker.kaarten_uids || 'Geen kaart'}</span>
                                                                            </div>
                                                                            <div className="py-2 flex items-center justify-between gap-2">
                                                                                <span className="text-xs font-semibold text-ocean-zacht">Munten Saldo</span>
                                                                                <span className="text-xs font-bold text-ocean-tekst">{gebruiker.saldo ?? 0} munten</span>
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    {/* Section 2: Transacties Timeline (shared component, also used in Beheer) */}
                                                                    {(() => {
                                                                        const currentGebruikerTxData = Array.isArray(transacties)
                                                                            ? transacties.find((t: any) => Number(t.id) === Number(gebruiker.id))
                                                                            : null;
                                                                        const txItems: any[] = currentGebruikerTxData?.transacties || [];

                                                                        return (
                                                                            <TransactieTijdlijn
                                                                                items={txItems.map((tx: any, idx: number) => {
                                                                                    const bericht = tx.bericht || tx.description || 'Transactie';
                                                                                    return { id: idx, bericht, datum: tx.timestamp ?? null, soort: soortUitBericht(bericht) };
                                                                                })}
                                                                                leegTekst="Geen transacties gevonden voor deze deelnemer."
                                                                            />
                                                                        );
                                                                    })()}
                                                                </div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination Links */}
                        {deelnemers?.links && deelnemers.links.length > 3 && (
                            <div className="p-4 border-t border-ocean-lijn flex items-center justify-center gap-1.5 flex-wrap">
                                {deelnemers.links.map((link: any, i: number) => (
                                    <button
                                        key={i}
                                        disabled={!link.url}
                                        onClick={() => link.url && router.get(link.url, {}, { preserveScroll: true, preserveState: true })}
                                        dangerouslySetInnerHTML={{ __html: link.label }}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                            link.active
                                                ? 'bg-ocean-accent text-ocean-bg shadow-md'
                                                : link.url
                                                ? 'bg-ocean-lijn text-ocean-tekst hover:bg-ocean-lijn hover:text-ocean-tekst'
                                                : 'bg-ocean-bg text-ocean-zacht border border-ocean-lijn cursor-not-allowed'
                                        }`}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

/** Actief: this device is the terminal now. Inactief: it left (Verlaten) or the gebruiker was blocked. */
function TerminalStatus({ actief }: { actief: boolean }) {
    return actief ? (
        <span className="px-2 py-0.5 rounded bg-ocean-accent/15 text-ocean-accent border border-ocean-accent text-[10px] font-semibold">
            Actief
        </span>
    ) : (
        <span className="px-2 py-0.5 rounded bg-ocean-bg text-ocean-zacht border border-ocean-lijn text-[10px] font-semibold">
            Inactief
        </span>
    );
}
