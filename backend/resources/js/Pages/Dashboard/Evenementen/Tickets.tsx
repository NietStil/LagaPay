import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import type { Evenement, Ticket } from '../../../types/type';
import { bevestig } from '../../../Components/Bevestig';

interface SelectedEvenementProps {
    evenement: Evenement;
    setPage: (number: any) => void;
}

/** The clock time an organisator types is Dutch time (config app.timezone), also when their computer is set to another one. */
const TIJDZONE = 'Europe/Amsterdam';

/** An ISO date as the value of a datetime-local input. */
const voorInvoer = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: TIJDZONE }).format(new Date(iso)).replace(' ', 'T') : '';

/** "za 5 jun 2027, 20:00" */
const moment = (iso: string) =>
    new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TIJDZONE }).format(new Date(iso));

/** Both as the value of a datetime-local input, so they compare as text. Empty = not set. */
const startTeLaat = (verkoopStart: string, laatsteStart: string) => verkoopStart !== '' && laatsteStart !== '' && verkoopStart > laatsteStart;

/** What a new ticket type starts with (Ticket::STANDAARD_MAX_PER_BESTELLING). */
const STANDAARD_PER_BESTELLING = '10';

const invoerKlasse =
    'w-full px-3.5 py-2.5 bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst focus:outline-none focus:border-ocean-accent';

/** The maximum, the maximum per bestelling and the start of the ticket sales; the same fields when making and when changing a ticket type. */
function VerkoopVelden({ capaciteit, setCapaciteit, maxPerBestelling, setMaxPerBestelling, verkoopStart, setVerkoopStart, minimum = 1, laatsteStart }: {
    capaciteit: string;
    setCapaciteit: (waarde: string) => void;
    maxPerBestelling: string;
    setMaxPerBestelling: (waarde: string) => void;
    verkoopStart: string;
    setVerkoopStart: (waarde: string) => void;
    minimum?: number;
    /** The start of the evenement: the sales can't start later. */
    laatsteStart: string;
}) {
    return (
        <>
            <div className="space-y-1.5">
                <label htmlFor="ticket-maximum" className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">
                    Maximum aantal (Optioneel)
                </label>
                <input
                    id="ticket-maximum"
                    type="number"
                    min={minimum}
                    step={1}
                    value={capaciteit}
                    onChange={(e) => setCapaciteit(e.target.value)}
                    placeholder="Leeg = onbeperkt"
                    className={invoerKlasse}
                />
                <p className="text-xs text-ocean-zacht">Hoeveel er in totaal verkocht mogen worden. Je kunt dit later aanpassen.</p>
            </div>

            <div className="space-y-1.5">
                <label htmlFor="ticket-per-bestelling" className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">
                    Maximum per bestelling
                </label>
                <input
                    id="ticket-per-bestelling"
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={maxPerBestelling}
                    onChange={(e) => setMaxPerBestelling(e.target.value)}
                    className={invoerKlasse}
                />
                <p className="text-xs text-ocean-zacht">
                    Zoveel houden we vast voor iemand die aan de beurt is. Hoe lager, hoe meer mensen tegelijk kunnen kopen.
                </p>
            </div>

            <div className="space-y-1.5">
                <label htmlFor="ticket-verkoop-start" className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">
                    Start verkoop (Optioneel)
                </label>
                <input
                    id="ticket-verkoop-start"
                    type="datetime-local"
                    value={verkoopStart}
                    max={laatsteStart || undefined}
                    onChange={(e) => setVerkoopStart(e.target.value)}
                    className={invoerKlasse}
                />
                {startTeLaat(verkoopStart, laatsteStart) ? (
                    <p className="text-xs text-rose-300">De verkoop kan niet later starten dan het evenement.</p>
                ) : (
                    <p className="text-xs text-ocean-zacht">Vanaf wanneer dit ticket te koop is. Leeg = meteen.</p>
                )}
            </div>
        </>
    );
}

export default function Tickets({ evenement }: SelectedEvenementProps) {
    const [showAddModal, setShowAddModal] = useState(false);

    // Form state for creating a new ticket
    const [formNaam, setFormNaam] = useState('');
    const [formPrijs, setFormPrijs] = useState('');
    const [formMunten, setFormMunten] = useState('');
    const [formCapaciteit, setFormCapaciteit] = useState('');

    const [formPerBestelling, setFormPerBestelling] = useState(STANDAARD_PER_BESTELLING);
    const [formVerkoopStart, setFormVerkoopStart] = useState('');

    // "Aanpassen": the ticket type whose maximum and start of the sales are being changed
    const [aanpassenTicket, setAanpassenTicket] = useState<Ticket | null>(null);
    const [nieuwMaximum, setNieuwMaximum] = useState('');
    const [nieuwPerBestelling, setNieuwPerBestelling] = useState('');
    const [nieuweStart, setNieuweStart] = useState('');

    // The first thing the server refused in the open window
    const [fout, setFout] = useState<string | null>(null);
    const [verwijderFout, meldFout] = useState<string | null>(null);
    const toonFout = (fouten: Record<string, string>) => setFout(Object.values(fouten)[0] ?? null);

    const openAanpassen = (ticket: Ticket) => {
        setFout(null);
        setNieuwMaximum(ticket.capaciteit === null ? '' : String(ticket.capaciteit));
        setNieuwPerBestelling(String(ticket.max_per_bestelling));
        setNieuweStart(voorInvoer(ticket.verkoop_start));
        setAanpassenTicket(ticket);
    };

    const tickets: Ticket[] = evenement.tickets || [];
    const laatsteStart = voorInvoer(evenement.start_datum as string | null);

    const handleStoreTicket = () => {
        if (!formNaam.trim()) return;

        router.post(`/dashboard/evenementen/${evenement.id}/tickets`, {
            naam: formNaam.trim(),
            prijs: formPrijs === '' ? 0 : Number(formPrijs),
            munten: formMunten === '' ? 0 : Number(formMunten),
            capaciteit: formCapaciteit === '' ? null : Number(formCapaciteit),
            max_per_bestelling: formPerBestelling === '' ? null : Number(formPerBestelling),
            verkoop_start: formVerkoopStart || null,
        }, {
            preserveScroll: true,
            onError: toonFout,
            onSuccess: () => {
                setShowAddModal(false);
                setFormNaam('');
                setFormPrijs('');
                setFormMunten('');
                setFormCapaciteit('');
                setFormPerBestelling(STANDAARD_PER_BESTELLING);
                setFormVerkoopStart('');
            }
        });
    };

    const handleAanpassen = () => {
        if (!aanpassenTicket) return;

        router.put(`/dashboard/evenementen/${evenement.id}/tickets/${aanpassenTicket.id}`, {
            capaciteit: nieuwMaximum === '' ? null : Number(nieuwMaximum),
            max_per_bestelling: nieuwPerBestelling === '' ? null : Number(nieuwPerBestelling),
            verkoop_start: nieuweStart || null,
        }, {
            preserveScroll: true,
            onError: toonFout,
            onSuccess: () => setAanpassenTicket(null),
        });
    };

    const handleDeleteTicket = async (ticketId: number) => {
        if (await bevestig('Ticket type verwijderen', 'Weet je zeker dat je dit ticket type wilt verwijderen?', { bevestigLabel: 'Verwijderen', destructief: true })) {
            router.delete(`/dashboard/evenementen/${evenement.id}/tickets/${ticketId}`, {
                preserveScroll: true,
                // Already sold, or held for someone who is buying.
                onError: (fouten) => meldFout(Object.values(fouten)[0] ?? 'Verwijderen lukt niet. Probeer het opnieuw.'),
                onSuccess: () => meldFout(null),
            });
        }
    };

    return (
        <div className="min-h-screen bg-ocean-bg text-ocean-tekst font-sans p-4 sm:p-6 lg:p-8">
            <div className="max-w-7xl mx-auto space-y-6">
                {/* Header Card with Add Button */}
                <div className="bg-ocean-vlak border border-ocean-lijn rounded-2xl p-6 shadow-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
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
                            Tickets &mdash; <span className="text-ocean-tekst">{evenement.naam}</span>
                        </h1>
                    </div>

                    <button
                        onClick={() => { setFout(null); setShowAddModal(true); }}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-ocean-accent hover:bg-ocean-accent/85 text-ocean-bg font-semibold text-sm transition-all shadow-md shrink-0"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                        <span>Nieuw Ticket Type</span>
                    </button>
                </div>

                {verwijderFout && (
                    <div role="alert" className="p-4 rounded-xl border text-sm font-medium bg-rose-300/10 border-rose-300/50 text-rose-300">{verwijderFout}</div>
                )}

                {/* Ticket Title Cards Grid */}
                {tickets.length === 0 ? (
                    <div className="bg-ocean-vlak border border-ocean-lijn rounded-2xl p-12 text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-ocean-bg border border-ocean-lijn text-ocean-zacht flex items-center justify-center mx-auto">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                            </svg>
                        </div>
                        <h3 className="text-lg font-bold text-ocean-tekst">Geen tickets gevonden</h3>
                        <p className="text-sm text-ocean-zacht max-w-md mx-auto">
                            Zonder tickets kan iedereen met de link meedoen. Zodra je een ticket type maakt, heeft iedereen die daarna nog wil meedoen een gescand ticket nodig. Wie al meedoet, houdt toegang.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {tickets.map((ticket) => {
                            const userCount = ticket.gebruikers_count ?? ticket.gebruikers?.length ?? 0;
                            const hasMunten = ticket.munten !== null && ticket.munten !== undefined && Number(ticket.munten) > 0;

                            return (
                                <div
                                    key={ticket.id}
                                    className="bg-ocean-vlak border border-ocean-lijn hover:border-ocean-accent/80 rounded-2xl overflow-hidden transition-all shadow-xl flex flex-col justify-between min-h-[260px] group"
                                >
                                    {/* Taller Title Card Top Banner */}
                                    <div className="bg-gradient-to-br from-ocean-bg to-ocean-vlak border-b border-ocean-lijn p-6 flex flex-col justify-between gap-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-ocean-bg border border-ocean-lijn text-ocean-zacht flex items-center justify-center shrink-0 shadow-inner">
                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                                                    </svg>
                                                </div>
                                                <h4 className="text-lg font-extrabold text-ocean-tekst tracking-tight leading-snug">
                                                    {ticket.naam}
                                                </h4>
                                            </div>

                                            <button
                                                onClick={() => handleDeleteTicket(ticket.id)}
                                                className="p-1.5 rounded-lg text-ocean-zacht hover:text-rose-300 hover:bg-ocean-lijn/80 transition-all opacity-80 group-hover:opacity-100"
                                                title="Ticket type verwijderen"
                                            >
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                </svg>
                                            </button>
                                        </div>

                                        <div className="pt-2">
                                            <span className="text-2xl font-black text-ocean-tekst tracking-tight">
                                                {Number(ticket.prijs) === 0 ? "Gratis" : `€${Number(ticket.prijs).toFixed(2)}`}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Card Body Details */}
                                    <div className="p-6 flex flex-col justify-center space-y-4 flex-1 bg-ocean-vlak/50">
                                        {/* Conditionally render munten only if present and > 0 */}
                                        {hasMunten && (
                                            <div className="flex items-center justify-between text-sm">
                                                <span className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">Inclusief munten</span>
                                                <span className="px-3 py-1 rounded-lg bg-ocean-bg text-ocean-tekst border border-ocean-lijn font-bold text-xs">
                                                    {ticket.munten} munten
                                                </span>
                                            </div>
                                        )}

                                        <div className={`flex items-center justify-between text-sm ${hasMunten ? 'pt-3 border-t border-ocean-lijn/80' : ''}`}>
                                            <span className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">Verkocht</span>
                                            <span className="text-sm font-black text-ocean-tekst">
                                                {ticket.capaciteit === null ? (
                                                    <>{userCount} <span className="font-semibold text-ocean-zacht">· onbeperkt</span></>
                                                ) : (
                                                    <>{userCount} <span className="font-semibold text-ocean-zacht">/ {ticket.capaciteit}</span></>
                                                )}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between text-sm pt-3 border-t border-ocean-lijn/80">
                                            <span className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">Per bestelling</span>
                                            <span className="font-semibold text-ocean-tekst">max. {ticket.max_per_bestelling}</span>
                                        </div>

                                        {ticket.verkoop_start && (
                                            <div className="flex items-center justify-between gap-3 text-sm pt-3 border-t border-ocean-lijn/80">
                                                <span className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">Verkoop start</span>
                                                <span className={`text-right font-semibold ${new Date(ticket.verkoop_start) > new Date() ? 'text-ocean-geel' : 'text-ocean-tekst'}`}>
                                                    {moment(ticket.verkoop_start)}
                                                </span>
                                            </div>
                                        )}

                                        <div className="flex items-center justify-between gap-3 pt-3 border-t border-ocean-lijn/80">
                                            {ticket.capaciteit === null ? (
                                                <span />
                                            ) : userCount >= ticket.capaciteit ? (
                                                <span className="px-2.5 py-1 rounded-lg bg-rose-300/10 text-rose-300 border border-rose-300/50 font-bold text-xs">
                                                    Uitverkocht
                                                </span>
                                            ) : (
                                                <span className="text-xs text-ocean-zacht">
                                                    Nog <span className="font-bold text-ocean-tekst">{ticket.capaciteit - userCount}</span> beschikbaar
                                                </span>
                                            )}
                                            <button
                                                onClick={() => openAanpassen(ticket)}
                                                aria-label={`${ticket.naam} aanpassen`}
                                                className="px-3 py-1.5 rounded-lg bg-ocean-lijn text-ocean-tekst font-semibold text-xs transition-colors border border-ocean-lijn/60 hover:border-ocean-accent"
                                            >
                                                Aanpassen
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Add Ticket Modal */}
                {showAddModal && (
                    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                        <div className="bg-ocean-vlak border border-ocean-lijn rounded-2xl w-full max-w-md max-h-full overflow-y-auto p-6 space-y-4 shadow-2xl">
                            <div className="flex items-center justify-between pb-3 border-b border-ocean-lijn">
                                <h3 className="text-lg font-bold text-ocean-tekst">Nieuw Ticket Aanmaken</h3>
                                <button
                                    onClick={() => setShowAddModal(false)}
                                    className="text-ocean-zacht hover:text-ocean-tekst p-1 rounded-lg bg-ocean-lijn"
                                >
                                    &times;
                                </button>
                            </div>

                            <div className="space-y-4 text-sm">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">
                                        Ticket Naam
                                    </label>
                                    <input
                                        type="text"
                                        value={formNaam}
                                        onChange={(e) => setFormNaam(e.target.value)}
                                        placeholder="Bijv. Vroegboeker Ticket"
                                        className="w-full px-3.5 py-2.5 bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst focus:outline-none focus:border-ocean-accent"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">
                                            Prijs (€)
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={formPrijs}
                                            onChange={(e) => setFormPrijs(e.target.value)}
                                            placeholder="15.00"
                                            className="w-full px-3.5 py-2.5 bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst focus:outline-none focus:border-ocean-accent"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">
                                            Munten (Optioneel)
                                        </label>
                                        <input
                                            type="number"
                                            value={formMunten}
                                            onChange={(e) => setFormMunten(e.target.value)}
                                            placeholder="Laat leeg of 0"
                                            className="w-full px-3.5 py-2.5 bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst focus:outline-none focus:border-ocean-accent"
                                        />
                                    </div>
                                </div>

                                <VerkoopVelden
                                    capaciteit={formCapaciteit}
                                    setCapaciteit={setFormCapaciteit}
                                    maxPerBestelling={formPerBestelling}
                                    setMaxPerBestelling={setFormPerBestelling}
                                    verkoopStart={formVerkoopStart}
                                    setVerkoopStart={setFormVerkoopStart}
                                    laatsteStart={laatsteStart}
                                />
                                {fout && <p className="text-xs text-rose-300">{fout}</p>}
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-ocean-lijn">
                                <button
                                    onClick={() => setShowAddModal(false)}
                                    className="px-4 py-2 rounded-xl bg-ocean-lijn hover:bg-ocean-lijn text-ocean-tekst font-semibold text-xs"
                                >
                                    Annuleren
                                </button>
                                <button
                                    onClick={handleStoreTicket}
                                    disabled={startTeLaat(formVerkoopStart, laatsteStart)}
                                    className="px-4 py-2 rounded-xl bg-ocean-accent hover:bg-ocean-accent/85 disabled:opacity-50 text-ocean-bg font-semibold text-xs"
                                >
                                    Opslaan
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Aanpassen Modal */}
                {aanpassenTicket && (
                    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                        <div className="bg-ocean-vlak border border-ocean-lijn rounded-2xl w-full max-w-md max-h-full overflow-y-auto p-6 space-y-4 shadow-2xl">
                            <div className="flex items-center justify-between pb-3 border-b border-ocean-lijn">
                                <h3 className="text-lg font-bold text-ocean-tekst">{aanpassenTicket.naam} aanpassen</h3>
                                <button
                                    onClick={() => setAanpassenTicket(null)}
                                    aria-label="Sluiten"
                                    className="text-ocean-zacht hover:text-ocean-tekst p-1 rounded-lg bg-ocean-lijn"
                                >
                                    &times;
                                </button>
                            </div>

                            <div className="space-y-4 text-sm">
                                <VerkoopVelden
                                    capaciteit={nieuwMaximum}
                                    setCapaciteit={setNieuwMaximum}
                                    maxPerBestelling={nieuwPerBestelling}
                                    setMaxPerBestelling={setNieuwPerBestelling}
                                    verkoopStart={nieuweStart}
                                    setVerkoopStart={setNieuweStart}
                                    laatsteStart={laatsteStart}
                                    minimum={Math.max(1, aanpassenTicket.gebruikers_count ?? 0)}
                                />
                                {fout && <p className="text-xs text-rose-300">{fout}</p>}
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-ocean-lijn">
                                <button
                                    onClick={() => setAanpassenTicket(null)}
                                    className="px-4 py-2 rounded-xl bg-ocean-lijn hover:bg-ocean-lijn text-ocean-tekst font-semibold text-xs"
                                >
                                    Annuleren
                                </button>
                                <button
                                    onClick={handleAanpassen}
                                    disabled={startTeLaat(nieuweStart, laatsteStart)}
                                    className="px-4 py-2 rounded-xl bg-ocean-accent hover:bg-ocean-accent/85 disabled:opacity-50 text-ocean-bg font-semibold text-xs"
                                >
                                    Opslaan
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
