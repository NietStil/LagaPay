import React, { useState, useEffect, useRef } from 'react';
import { router } from '@inertiajs/react';
import type { Evenement, Groep } from '../../../types/type';
import { bevestig } from '../../../Components/Bevestig';
import TransactieTijdlijn, { soortUitBericht } from '../../../Components/TransactieTijdlijn';

interface SelectedEvenementProps {
    evenement: Evenement;
    groepen?: any;
    transacties?: any;
    setPage?: (page: any) => void;
}

export default function Groepen({ evenement, groepen, transacties }: SelectedEvenementProps) {
    const getInitialSearch = () => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            return params.get('search') || '';
        }
        return '';
    };

    const [searchQuery, setSearchQuery] = useState(getInitialSearch());
    const [showAddModal, setShowAddModal] = useState(false);
    const [copiedCode, setCopiedCode] = useState<string | null>(null);
    const [activeMenuId, setActiveMenuId] = useState<number | null>(null);
    const [selectedGroep, setSelectedGroep] = useState<Groep | any | null>(null);
    const menuRef = useRef<HTMLTableCellElement | null>(null);

    const [newNaam, setNewNaam] = useState('');
    const [newCode, setNewCode] = useState('');

    const list: Groep[] = Array.isArray(groepen)
        ? groepen
        : (groepen?.data || evenement.groepen || []);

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
            { tab: 'groepen', search: val },
            { preserveState: true, replace: true, preserveScroll: true }
        );
    };

    const handleCopyCode = (code: string) => {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(code);
            setCopiedCode(code);
            setTimeout(() => setCopiedCode(null), 2000);
        }
    };

    const handleDeleteGroep = async (groepId: number) => {
        if (await bevestig('Groep verwijderen', 'Weet je zeker dat je deze groep wilt verwijderen?', { bevestigLabel: 'Verwijderen', destructief: true })) {
            router.delete(`/dashboard/evenementen/${evenement.id}/groepen/${groepId}`, {
                preserveScroll: true,
                onSuccess: () => {
                    setActiveMenuId(null);
                    if (selectedGroep?.id === groepId) {
                        setSelectedGroep(null);
                    }
                },
            });
        }
    };

    const totalGroepenCount = groepen?.total ?? list.length;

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
                            Groepen &mdash; <span className="text-ocean-tekst">{evenement.naam}</span>
                        </h1>
                    </div>

                    <div className="text-sm font-semibold text-ocean-zacht">
                        Totaal: <span className="text-ocean-tekst font-bold">{totalGroepenCount}</span> groepen
                    </div>
                </div>

                {/* Search Bar & Action Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-ocean-vlak border border-ocean-lijn p-4 rounded-2xl">
                    <div className="relative flex-1">
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={handleSearchChange}
                            placeholder="Zoek groep op naam of code..."
                            className="w-full pl-9 pr-4 py-2.5 bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst placeholder-ocean-zacht focus:outline-none focus:border-ocean-accent transition-colors"
                        />
                        <svg className="w-4 h-4 text-ocean-zacht absolute left-3 top-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                            <circle cx="11" cy="11" r="8" />
                            <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                    </div>
                </div>

                {/* Groepen Table */}
                {list.length === 0 ? (
                    <div className="bg-ocean-vlak border border-ocean-lijn rounded-2xl p-12 text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-ocean-bg border border-ocean-lijn text-ocean-zacht flex items-center justify-center mx-auto">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                            </svg>
                        </div>
                        <h3 className="text-lg font-bold text-ocean-tekst">Geen groepen gevonden</h3>
                        <p className="text-sm text-ocean-zacht max-w-md mx-auto">
                            {searchQuery
                                ? `Er zijn geen groepen die overeenkomen met "${searchQuery}".`
                                : 'Er zijn nog geen groepen aangemaakt voor dit evenement.'}
                        </p>
                    </div>
                ) : (
                    <div className="bg-ocean-vlak border border-ocean-lijn rounded-2xl shadow-xl overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-ocean-bg text-ocean-zacht text-xs uppercase font-semibold border-b border-ocean-lijn">
                                    <tr>
                                        <th className="px-6 py-4">Groepsnaam</th>
                                        <th className="px-6 py-4 text-right">Munten</th>
                                        <th className="px-6 py-4 text-center">Leden</th>
                                        <th className="px-6 py-4 text-center">Acties</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-ocean-lijn/60 text-ocean-tekst">
                                    {list.map((groep, index) => {
                                        const memberCount = groep.gebruikers_count ?? groep.gebruikers?.length ?? 0;
                                        const isMenuOpen = activeMenuId === groep.id;
                                        const isSelected = selectedGroep?.id === groep.id;
                                        const isNearBottom = index >= list.length - 3 && list.length >= 3;

                                        return (
                                            <React.Fragment key={groep.id}>
                                                <tr
                                                    onClick={() => setSelectedGroep(isSelected ? null : groep)}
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
                                                        <span>{groep.naam}</span>
                                                        {groep.code && (
                                                            <span className="ml-2 px-2 py-0.5 rounded bg-ocean-bg border border-ocean-lijn font-mono text-ocean-tekst text-[11px]">
                                                                {groep.code}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 text-right font-extrabold text-ocean-tekst whitespace-nowrap">
                                                        {(groep as any).munten ?? 0} munten
                                                    </td>
                                                    <td className="px-6 py-4 text-center font-semibold text-ocean-tekst">
                                                        {memberCount}
                                                    </td>
                                                    <td
                                                        className="px-6 py-4 text-center relative"
                                                        ref={isMenuOpen ? menuRef : null}
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <button
                                                            onClick={() => setActiveMenuId(isMenuOpen ? null : groep.id)}
                                                            className="p-1.5 rounded-lg bg-ocean-lijn hover:bg-ocean-lijn text-ocean-tekst hover:text-ocean-tekst transition-colors"
                                                            title="Opties"
                                                        >
                                                            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                                                            </svg>
                                                        </button>

                                                        {isMenuOpen && (
                                                            <div
                                                                className={`absolute right-6 z-30 w-52 bg-ocean-vlak border border-ocean-lijn rounded-xl shadow-2xl py-1 text-left ${
                                                                    isNearBottom ? 'bottom-12' : 'top-12'
                                                                }`}
                                                            >
                                                                {groep.code && (
                                                                    <button
                                                                        onClick={() => {
                                                                            handleCopyCode(groep.code);
                                                                            setActiveMenuId(null);
                                                                        }}
                                                                        className="w-full px-4 py-2.5 text-xs font-semibold text-ocean-accent hover:bg-ocean-lijn/80 flex items-center gap-2 transition-colors"
                                                                    >
                                                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                                                        </svg>
                                                                        <span>Kopieer code</span>
                                                                    </button>
                                                                )}

                                                                <button
                                                                    onClick={() => handleDeleteGroep(groep.id)}
                                                                    className="w-full px-4 py-2.5 text-xs font-semibold text-rose-300 hover:bg-ocean-lijn/80 flex items-center gap-2 transition-colors"
                                                                >
                                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                                    </svg>
                                                                    <span>Verwijder groep</span>
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>

                                                {/* Dropdown Panel attached directly to the group row */}
                                                {isSelected && (
                                                    <tr className="bg-ocean-vlak/90 border-l-4 border-l-ocean-accent border-b border-b-ocean-lijn">
                                                        <td colSpan={4} className="px-8 pt-2 pb-6">
                                                            <div className="pt-3 border-t border-ocean-lijn/80">
                                                                {/* Two Side-by-Side Sections */}
                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                                                                    {/* Section 1: Gebruikers List */}
                                                                    <div className="space-y-3">
                                                                        <div className="flex items-center justify-between pb-2 border-b border-ocean-lijn/80">
                                                                            <h4 className="text-xs font-bold uppercase tracking-wider text-ocean-zacht flex items-center gap-2">
                                                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                                                                                </svg>
                                                                                Deelnemers
                                                                            </h4>
                                                                            <span className="text-xs font-bold text-ocean-zacht">
                                                                                {memberCount}
                                                                            </span>
                                                                        </div>

                                                                        {groep.gebruikers && groep.gebruikers.length > 0 ? (
                                                                            <div className="max-h-60 overflow-y-auto divide-y divide-ocean-lijn/50 pr-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                                                                                {groep.gebruikers.map((g: any) => {
                                                                                    const fullName = [g.voornaam, g.tussenvoegsels, g.achternaam].filter(Boolean).join(' ') || 'Onbekende Deelnemer';
                                                                                    const joinedAt = g.pivot?.created_at
                                                                                        ? new Date(g.pivot.created_at).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' })
                                                                                        : null;

                                                                                    return (
                                                                                        <div key={g.id} className="py-2.5 flex items-center justify-between gap-2 hover:bg-ocean-lijn/40 px-1 rounded-lg transition-colors">
                                                                                            <div className="min-w-0 space-y-0.5">
                                                                                                <div className="text-xs font-medium text-ocean-tekst truncate">{fullName}</div>
                                                                                                <div className="text-[11px] text-ocean-zacht truncate">{g.email}</div>
                                                                                            </div>
                                                                                            {joinedAt && (
                                                                                                <div className="shrink-0 text-[10px] text-ocean-zacht font-mono">
                                                                                                    Lid sinds: {joinedAt}
                                                                                                </div>
                                                                                            )}
                                                                                        </div>
                                                                                    );
                                                                                })}
                                                                            </div>
                                                                        ) : (
                                                                            <div className="py-8 text-center text-ocean-zacht italic text-xs">
                                                                                Geen gebruikers gekoppeld aan deze groep.
                                                                            </div>
                                                                        )}
                                                                    </div>

                                                                    {/* Section 2: Transacties Timeline (shared component, also used in Beheer) */}
                                                                    {(() => {
                                                                        const currentGroupTxData = Array.isArray(transacties)
                                                                            ? transacties.find((t: any) => Number(t.id) === Number(groep.id))
                                                                            : null;
                                                                        const txItems: any[] = currentGroupTxData?.transacties || [];

                                                                        return (
                                                                            <TransactieTijdlijn
                                                                                items={txItems.map((tx: any, idx: number) => {
                                                                                    const bericht = tx.bericht || tx.description || 'Transactie';
                                                                                    return { id: idx, bericht, datum: tx.timestamp ?? null, soort: soortUitBericht(bericht) };
                                                                                })}
                                                                                leegTekst="Geen transacties gevonden voor deze groep."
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
                        {groepen?.links && groepen.links.length > 3 && (
                            <div className="p-4 border-t border-ocean-lijn flex items-center justify-center gap-1.5 flex-wrap">
                                {groepen.links.map((link: any, i: number) => (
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
