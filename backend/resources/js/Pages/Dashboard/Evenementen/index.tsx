import React, { useRef, useState } from 'react';
import DashboardLayout from '../../Layouts/DashboardLayout';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { evenementStatus, sorteerOpStatus, type EvenementStatus } from '../../../Components/Evenementen/EvenementStatus';
import { EvenementenKalender } from '../../../Components/Evenementen/EvenementenKalender';

const MAANDEN_KORT = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** Calendar days from today to `datum`. */
function dagenTot(datum: string): number {
    const dag = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return Math.round((dag(new Date(datum)) - dag(new Date())) / 86_400_000);
}

function overDagen(datum: string): string {
    const dagen = dagenTot(datum);
    if (dagen <= 0) return 'vandaag';
    return dagen === 1 ? 'morgen' : `over ${dagen} dagen`;
}

/** One minute after `start` (the value of a datetime-local input): the earliest end. Empty while there's no valid start. */
function vroegsteEind(start: string): string {
    // Read and written as UTC, so the clock time stays as typed, also around the change to summer or winter time.
    const tijd = new Date(`${start}Z`).getTime();
    return Number.isNaN(tijd) ? '' : new Date(tijd + 60_000).toISOString().slice(0, 16);
}

/** The line under a name in the list. */
function wanneer(evenement: Evenement): string {
    const status = evenementStatus(evenement);
    if (status === 'gesloten') return 'Gesloten';
    if (status === 'open') return 'Nu open';
    return `Gepland, ${overDagen(evenement.start_datum as string)}`;
}

/** One slide of the banner: a running evenement, or one that's coming (with a tick per day left from two weeks before). */
function Slide({ evenement }: { evenement: Evenement }) {
    const loopt = evenementStatus(evenement) === 'open';
    const dagen = !loopt && evenement.start_datum ? dagenTot(evenement.start_datum) : 0;
    const opDag = (datum: string) => new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(datum));

    let wanneerTekst = '';
    if (loopt) {
        if (evenement.eind_datum) wanneerTekst = `Nog t/m ${opDag(evenement.eind_datum)}`;
    } else if (evenement.start_datum) {
        const datum = opDag(evenement.start_datum);
        wanneerTekst = `${datum.charAt(0).toUpperCase()}${datum.slice(1)}, ${overDagen(evenement.start_datum)}`;
    }

    return (
        <article className="flex w-full shrink-0 snap-start flex-wrap items-center justify-between gap-x-12 gap-y-5 px-7 py-6">
            <div className="min-w-0">
                <p className="font-semibold">{loopt ? 'Nu bezig' : 'Komt eraan'}</p>
                <h2 className="mt-1 mb-1.5 text-[52px] leading-none font-bold [font-stretch:78%] break-words">{evenement.naam}</h2>
                <p className="text-[17px] font-semibold">{wanneerTekst}</p>
                {/* The row keeps its height without ticks, so all slides line up. */}
                <div className="mt-4 flex h-2 w-[340px] max-w-full gap-[5px]" aria-hidden="true">
                    {dagen > 0 &&
                        dagen <= 14 &&
                        Array.from({ length: dagen }, (_, i) => <span key={i} className="flex-1 rounded bg-ocean-bg" />)}
                </div>
            </div>
            <Link
                href={`/dashboard/evenementen/${evenement.id}`}
                aria-label={`${evenement.naam} bekijken`}
                className="group inline-flex h-11 items-center gap-2 rounded-full border-2 border-ocean-bg/40 px-5 font-semibold text-ocean-bg transition-colors hover:border-ocean-bg hover:bg-ocean-bg/10"
            >
                Bekijk
                <svg className="h-4 w-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
            </Link>
        </article>
    );
}

/** The big teal banner: swipe or click a dot to move through the running and coming evenementen. */
function Banner({ evenementen }: { evenementen: Evenement[] }) {
    const baan = useRef<HTMLDivElement>(null);
    const [huidig, setHuidig] = useState(0);

    const ga = (index: number) => {
        const el = baan.current;
        if (el) el.scrollTo({ left: index * el.clientWidth, behavior: 'smooth' });
    };

    return (
        <section aria-label="Lopende en komende evenementen" className="rounded-[22px] bg-ocean-accent text-ocean-bg">
            <div
                ref={baan}
                tabIndex={0}
                onScroll={(e) => setHuidig(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
                className="flex snap-x snap-mandatory overflow-x-auto rounded-[22px] [scrollbar-width:none]"
            >
                {evenementen.map((evenement) => (
                    <Slide key={evenement.id} evenement={evenement} />
                ))}
            </div>
            {evenementen.length > 1 && (
                <div className="px-6 pb-3">
                    <div className="flex">
                        {evenementen.map((evenement, i) => (
                            <button
                                key={evenement.id}
                                type="button"
                                onClick={() => ga(i)}
                                aria-label={`Toon ${evenement.naam}`}
                                aria-current={i === huidig}
                                className="flex h-11 items-center px-1"
                            >
                                <span className={`block h-2.5 rounded-full bg-ocean-bg transition-all ${i === huidig ? 'w-7' : 'w-2.5 opacity-40'}`} />
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
}

export default function Evenementen({ evenementen = [] }: Props) {
    const [searchQuery, setSearchQuery] = useState('');
    /** The statuses to show; several can be on at once (e.g. open and gepland). Empty = Alle. */
    const [statussen, setStatussen] = useState<EvenementStatus[]>([]);

    /** Turn one status on or off. All three on is the same as Alle, so that becomes empty again. */
    const wisselStatus = (status: EvenementStatus) =>
        setStatussen((huidig) => {
            const nieuw = huidig.includes(status) ? huidig.filter((s) => s !== status) : [...huidig, status];
            return nieuw.length === 3 ? [] : nieuw;
        });
    /** Enter in the search bar: the kalender jumps to the match (the list already filters while typing). */
    const [zoekOpdracht, setZoekOpdracht] = useState<{ tekst: string; keer: number } | null>(null);

    const zoekOp = (e: React.FormEvent) => {
        e.preventDefault();
        if (searchQuery.trim()) {
            setZoekOpdracht((o) => ({ tekst: searchQuery, keer: (o?.keer ?? 0) + 1 }));
        }
    };

    /** The banner: first what's running now, then what's coming, each the earliest start first; five at most. */
    const opStart = (status: EvenementStatus) =>
        evenementen
            .filter((e) => evenementStatus(e) === status)
            .sort((a, b) => new Date(a.start_datum ?? 0).getTime() - new Date(b.start_datum ?? 0).getTime());
    const inBanner = [...opStart('open'), ...opStart('gepland')].slice(0, 5);


    // Filter logic; the same order as the Overzicht: open, gepland, gesloten.
    const filteredEvents = sorteerOpStatus(evenementen).filter((event) => {
        const matchesSearch =
            event.naam.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (event.code && event.code.toLowerCase().includes(searchQuery.toLowerCase()));

        // Open = open and started, gepland = open but not started yet (see EvenementStatus).
        return matchesSearch && (statussen.length === 0 || statussen.includes(evenementStatus(event)));
    });

    const [showModal, setShowModal] = useState(false);
    const form = useForm({
        naam: '',
        start_datum: '',
        eind_datum: '',
        telefoon_betaling: false,
        munten_terugstorten: false,
        munt_prijs: '',
    });

    const minEind = vroegsteEind(form.data.start_datum);
    const eindTeVroeg = form.data.eind_datum !== '' && form.data.eind_datum < minEind;

    /** A click on an empty day in the kalender: the Nieuw evenement form, starting that day at 12:00. */
    const nieuwOpDag = (dag: Date) => {
        const tweeCijfers = (n: number) => String(n).padStart(2, '0');
        form.reset();
        form.clearErrors();
        form.setData('start_datum', `${dag.getFullYear()}-${tweeCijfers(dag.getMonth() + 1)}-${tweeCijfers(dag.getDate())}T12:00`);
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        form.reset();
        form.clearErrors();
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/dashboard/evenementen', {
            onSuccess: () => closeModal(),
        });
    };

    const inputClass =
        'w-full px-3 py-2 bg-ocean-bg border border-ocean-rand rounded-xl text-sm text-ocean-tekst placeholder-ocean-zacht focus:outline-none focus:border-ocean-accent transition-colors';

    const openCount = evenementen.filter((e) => evenementStatus(e) === 'open').length;
    const geplandCount = evenementen.filter((e) => evenementStatus(e) === 'gepland').length;
    const closedCount = evenementen.filter((e) => !e.open).length;

    return (
        <DashboardLayout>
            <Head title="Evenementen" />
            <div className="mx-auto w-full max-w-[1360px] space-y-6">
                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="mr-auto text-[38px] leading-tight font-bold [font-stretch:78%] text-ocean-tekst">Evenementen</h1>
                    <form onSubmit={zoekOp} role="search" className="w-full sm:w-64">
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Zoek op naam of code"
                            aria-label="Zoek evenement"
                            className="h-[46px] w-full rounded-xl border border-ocean-rand bg-ocean-bg px-4 text-sm text-ocean-tekst placeholder-ocean-zacht focus:border-ocean-accent focus:outline-none"
                        />
                    </form>
                    <button type="button" onClick={() => setShowModal(true)} className="h-[46px] rounded-xl bg-ocean-accent px-5 font-bold text-ocean-bg hover:brightness-110">
                        Nieuw evenement
                    </button>
                </div>

                {inBanner.length > 0 && <Banner evenementen={inBanner} />}

                <div className="flex flex-col gap-6 lg:flex-row">
                    {/* Side by side the kalender sets the height: the list fills exactly that and scrolls inside it. */}
                    <section aria-label="Lijst" className="relative min-w-0 lg:w-[410px] lg:shrink-0">
                    <div className="flex flex-col gap-3.5 lg:absolute lg:inset-0">
                        <div role="group" aria-label="Status" className="flex flex-wrap gap-1.5">
                            {(
                                [
                                    { waarde: 'alle', label: 'Alles', aantal: evenementen.length, blokje: '' },
                                    { waarde: 'open', label: 'Open', aantal: openCount, blokje: 'bg-ocean-accent border-ocean-accent' },
                                    { waarde: 'gepland', label: 'Gepland', aantal: geplandCount, blokje: 'border-ocean-accent' },
                                    { waarde: 'gesloten', label: 'Gesloten', aantal: closedCount, blokje: 'bg-ocean-lijn border-ocean-zacht' },
                                ] as const
                            ).map(({ waarde, label, aantal, blokje }) => {
                                const aan = waarde === 'alle' ? statussen.length === 0 : statussen.includes(waarde);
                                return (
                                    <button
                                        key={waarde}
                                        type="button"
                                        onClick={() => (waarde === 'alle' ? setStatussen([]) : wisselStatus(waarde))}
                                        aria-pressed={aan}
                                        className={`inline-flex h-11 items-center gap-2 rounded-xl border px-2.5 text-sm font-semibold whitespace-nowrap ${aan ? 'border-ocean-rand bg-ocean-vlak' : 'border-ocean-lijn hover:bg-ocean-vlak'}`}
                                    >
                                        {blokje && <span aria-hidden="true" className={`h-3 w-3 rounded border-2 ${blokje}`} />}
                                        {label} {aantal}
                                    </button>
                                );
                            })}
                        </div>

                        {filteredEvents.length === 0 && (
                            <p className="rounded-2xl bg-ocean-vlak px-4 py-6 text-center text-sm text-ocean-zacht">
                                {evenementen.length === 0 ? 'Er zijn nog geen evenementen aangemaakt.' : 'Geen evenementen gevonden.'}
                            </p>
                        )}

                        <ul className="flex max-h-[480px] min-h-0 flex-col gap-2 overflow-y-auto [scrollbar-color:var(--color-ocean-lijn)_transparent] [scrollbar-width:thin] lg:max-h-none lg:flex-1">
                            {filteredEvents.map((event) => {
                                const start = event.start_datum ? new Date(event.start_datum) : null;
                                const status = evenementStatus(event);
                                const kleur = { open: 'text-ocean-accent', gepland: 'text-ocean-tekst', gesloten: 'text-ocean-zacht' }[status];
                                // Yellow: starts within two weeks.
                                const bijna = status === 'gepland' && dagenTot(event.start_datum as string) <= 14;
                                const onderKleur = status === 'open' ? 'text-ocean-accent' : bijna ? 'text-ocean-geel' : 'text-ocean-zacht';
                                return (
                                    <li key={event.id}>
                                        <Link
                                            href={`/dashboard/evenementen/${event.id}`}
                                            className="flex items-center gap-4 rounded-2xl border-2 border-ocean-vlak bg-ocean-vlak px-4 py-4 hover:border-ocean-accent"
                                        >
                                            <span className={`w-[46px] shrink-0 text-center ${kleur}`}>
                                                <span className="block text-[28px] leading-none font-bold [font-stretch:78%]">{start ? start.getDate() : '–'}</span>
                                                <span className="text-[13px] font-semibold">{start ? MAANDEN_KORT[start.getMonth()] : ''}</span>
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-[17px] font-semibold text-ocean-tekst">{event.naam}</span>
                                                <span className={`text-sm ${onderKleur}`}>{wanneer(event)}</span>
                                            </span>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                    </section>

                    <div className="min-w-0 flex-1">
                        <EvenementenKalender evenementen={evenementen} statussen={statussen} zoekOpdracht={zoekOpdracht} zoekTekst={searchQuery} onNieuwOpDag={nieuwOpDag} />
                    </div>
                </div>
            </div>
            {showModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
                    onClick={closeModal}
                >
                    <form
                        onSubmit={submit}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md bg-ocean-vlak border border-ocean-lijn rounded-2xl p-6 space-y-4"
                    >
                        <h3 className="text-lg font-bold text-ocean-tekst">Nieuw evenement</h3>

                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider block">Naam</label>
                            <input
                                type="text"
                                value={form.data.naam}
                                onChange={(e) => form.setData('naam', e.target.value)}
                                className={inputClass}
                                required
                            />
                            {form.errors.naam && <p className="text-xs text-rose-300">{form.errors.naam}</p>}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider block">Start datum</label>
                                <input
                                    type="datetime-local"
                                    value={form.data.start_datum}
                                    onChange={(e) => form.setData('start_datum', e.target.value)}
                                    className={inputClass}
                                    required
                                />
                                {form.errors.start_datum && <p className="text-xs text-rose-300">{form.errors.start_datum}</p>}
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider block">Eind datum</label>
                                <input
                                    type="datetime-local"
                                    value={form.data.eind_datum}
                                    min={minEind || undefined}
                                    onChange={(e) => form.setData('eind_datum', e.target.value)}
                                    className={inputClass}
                                    required
                                />
                                {(eindTeVroeg || form.errors.eind_datum) && (
                                    <p className="text-xs text-rose-300">{eindTeVroeg ? 'Het einde moet later zijn dan de start.' : form.errors.eind_datum}</p>
                                )}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider block">Munt prijs (€)</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.data.munt_prijs}
                                onChange={(e) => form.setData('munt_prijs', e.target.value)}
                                className={inputClass}
                                required
                            />
                            {form.errors.munt_prijs && <p className="text-xs text-rose-300">{form.errors.munt_prijs}</p>}
                        </div>

                        <label className="flex items-center gap-2 text-sm text-ocean-zacht cursor-not-allowed">
                            <input
                                type="checkbox"
                                checked={form.data.telefoon_betaling}
                                disabled
                                readOnly
                                className="accent-ocean-accent"
                            />
                            Telefoon betaling (nog niet beschikbaar)
                        </label>
                        <label className="flex items-center gap-2 text-sm text-ocean-zacht cursor-not-allowed">
                            <input
                                type="checkbox"
                                checked={form.data.munten_terugstorten}
                                disabled
                                readOnly
                                className="accent-ocean-accent"
                            />
                            Munten terugstorten (nog niet beschikbaar)
                        </label>

                        {(form.errors as Record<string, string>).error && (
                            <p className="text-xs text-rose-300">{(form.errors as Record<string, string>).error}</p>
                        )}

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={closeModal}
                                className="px-4 py-2 rounded-xl bg-ocean-lijn hover:brightness-110 text-ocean-tekst text-sm font-semibold transition-all"
                            >
                                Annuleren
                            </button>
                            <button
                                type="submit"
                                disabled={form.processing}
                                className="px-4 py-2 rounded-xl bg-ocean-accent hover:brightness-110 disabled:opacity-60 text-ocean-bg text-sm font-semibold transition-all"
                            >
                                Aanmaken
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </DashboardLayout>
    );
}
