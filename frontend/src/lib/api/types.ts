// Response shapes of the LagaPay API. Keep in sync with app-design/API.md.

import type { User } from '@/context/auth-context';

export interface EvenementBasis {
  id: number;
  naam: string;
  open: boolean;
  start_datum: string;
  eind_datum: string;
  telefoon_betaling: boolean;
  munten_terugstorten: boolean;
  heeft_tickets: boolean;
  /** Euros per munt, e.g. "1.50". */
  munt_prijs: string;
}

export interface EvenementSamenvatting extends EvenementBasis {
  /** Persoonlijk saldo in munten. */
  saldo: number;
  /** My groep in this evenement with the saldo of the whole groep, or null. */
  groep: { id: number; naam: string; saldo: number } | null;
  /** My groep's id when I last switched to the Groep page (I pay from the groep), otherwise null. */
  betaalbron: number | null;
}

/** Whether I am, or may now become, a deelnemer. Evenementen with tickets: the scan of my ticket makes me one. */
export interface Deelname {
  is_deelnemer: boolean;
  heeft_ticket: boolean;
  /** One of my tickets was scanned at the entrance. */
  ticket_gescand: boolean;
  /** start_datum <= now. Without tickets you can only join from then on. */
  gestart: boolean;
  /** Not a deelnemer yet, and allowed to join right now. */
  kan_deelnemen: boolean;
}

/** Opening an evenement link (POST /evenementen/bekijk). */
export interface EvenementBekeken {
  evenement: EvenementBasis;
  deelname: Deelname;
}

/** 403 body when joining is refused. */
export interface DeelnameWeigering {
  message: string;
  reden: 'gesloten' | 'geblokkeerd' | 'niet_gestart' | 'ticket_nodig' | 'niet_gescand';
  evenement_id: number;
}

export interface Transactie {
  id: number;
  type: string;
  label: string;
  /** Signed: positive = munten in, negative = munten out. */
  bedrag: number;
  datum: string;
  /** Set for groepsactiviteit, null for persoonlijke activiteit. */
  gebruiker: { id: number; voornaam: string } | null;
}

/** Same as Mollie's; `open` and `pending` can still change, the others are final. */
export type OpwaarderingStatus = 'open' | 'pending' | 'paid' | 'failed' | 'canceled' | 'expired';

export interface Opwaardering {
  id: number;
  status: OpwaarderingStatus;
  munten: number;
  /** Euros, e.g. "22.00". */
  bedrag: string;
  voor: PersoonlijkOfGroep;
  evenement_id: number;
  /** Where to pay; null once it is finished. */
  checkout_url: string | null;
}

export type TransactieFilter = 'alles' | 'opwaarderingen' | 'uitgaven';

export interface EvenementOverzicht {
  evenement: EvenementBasis;
  saldo: number;
  activiteit: Transactie[];
  groep: { id: number; naam: string } | null;
  /** My groep's id when I last switched to the Groep page (then the evenement opens there), otherwise null. */
  betaalbron: number | null;
  /** My one kaart of this evenement, or null when none is linked. */
  kaart: Kaart | null;
  /**
   * Munten of `saldo` in my active munten links (shared, not claimed, under 10 minutes): I can't spend or share them
   * until `tot` (ISO 8601, when the last link expires). Null without active links.
   */
  gereserveerd: { munten: number; tot: string } | null;
}

export interface GroepLid {
  id: number;
  naam: string;
  initialen: string;
  is_ik: boolean;
  munten_gekocht: number;
  aandeel: number;
}

export type KaartStatus = 'actief' | 'inactief' | 'verlopen';

export interface Kaart {
  id: number;
  uid_laatste4: string;
  permanent: boolean;
  status: KaartStatus;
  evenement: { id: number; naam: string } | null;
}

export interface GroepDetail {
  id: number;
  naam: string;
  saldo: number;
  uitnodigingslink: string;
  leden: GroepLid[];
  mijn_aandeel: number;
  activiteit: Transactie[];
}

export interface GroepJoinResultaat {
  groep: { id: number; naam: string };
  evenement_id: number;
}

export interface ProfielKaarten {
  permanente_kaart: Kaart | null;
  tijdelijke_kaarten: Kaart[];
}

/** Which wallet: my own or my groep's. */
export type PersoonlijkOfGroep = 'persoonlijk' | 'groep';

/** Kaart koppelen: my one kaart in an evenement plus my persoonlijke kaarten (newest first) to pick from. */
export interface EvenementKaarten {
  kaart: Kaart | null;
  persoonlijke_kaarten: Kaart[];
}

/** Tickets tab: my bought tickets of one evenement. */
export interface GekochteTickets {
  evenement: {
    id: number;
    naam: string;
    start_datum: string;
    eind_datum: string;
    open: boolean;
    is_deelnemer: boolean;
  };
  status: 'geldig' | 'verlopen';
  /** Tickets I bought for this evenement. */
  aantal: number;
  /** Of which scanned at the entrance. */
  aantal_gebruikt: number;
  /** Per ticket type, prijs ascending ("2× Dagticket"). */
  soorten: { naam: string; aantal: number }[];
  /** Included munten of all those tickets. */
  munten: number;
}

export interface RecentBekeken {
  id: number;
  naam: string;
  start_datum: string;
  eind_datum: string;
  vanaf_prijs: string | null;
}

export interface MijnTickets {
  gekocht: GekochteTickets[];
  recent_bekeken: RecentBekeken[];
}

export interface TicketType {
  id: number;
  naam: string;
  prijs: string;
  munten: number | null;
  gekocht: boolean;
  /** How many tickets of this type I have. */
  aantal_gekocht: number;
  uitverkocht: boolean;
  /** How many are held for me while it's my turn: the most I can buy. null when it isn't my turn. */
  max: number | null;
  /** The last ones: how many are left, only while it's my turn and that's fewer than the maximum per bestelling. */
  over: number | null;
}

/** My place in the queue for tickets: waiting (1 = first), or my turn with the tickets held for me. */
export type Wachtrij =
  | { status: 'wacht'; plaats: number; vraag_over: number }
  | { status: 'kiest'; seconden_over: number; tickets: { id: number; max: number }[] };

/** One line of a ticket order: this many of this ticket type. */
export interface TicketBestelregel {
  id: number;
  aantal: number;
}

/** One bought ticket with its QR code. */
export interface TicketQr {
  id: number;
  /**
   * Secret the app draws the rotating QR code with (`lib/ticket-qr.ts`), offline. Never shown; it changes when the
   * ticket is given to a friend. There is no static code or QR content any more: a screenshot would work forever.
   */
  qr_sleutel: string;
  /** Seconds one QR code is valid (backend GekochtTicket::QR_STAP). */
  qr_stap: number;
  naam: string;
  prijs: string;
  munten: number | null;
  /** Scanned at the entrance. */
  gebruikt: boolean;
  gebruikt_op: string | null;
  /** Whether it can be given to a friend (unused, evenement open): `deelTicket()` makes the link, which is never shown again. */
  kan_delen: boolean;
  /** Voornaam of the friend who gave me this ticket. */
  gekregen_van: string | null;
}

/** A ticket I bought that a friend claimed. */
export interface TicketWeggegeven {
  id: number;
  /** Ticket type, e.g. "VIP". */
  naam: string;
  /** Voornaam of the friend. */
  aan: string | null;
  datum: string;
}

export interface EvenementMijnTickets {
  evenement: EvenementBasis;
  tickets: TicketQr[];
  /** My tickets that friends claimed, oldest first. */
  weggegeven: TicketWeggegeven[];
  deelname: Deelname;
  /** Server unix time (seconds) when this was sent, to correct a phone clock that is off. */
  server_tijd: number;
}

/**
 * Opening a ticket link, before claiming it. beschikbaar: can be claimed; eigen_link: I hold this ticket; al_ticket: I
 * have a ticket for this evenement already; gebruikt: used at the entrance; gesloten / geblokkeerd: the evenement
 * doesn't allow it. (A link stops working once its ticket changes hands: that's a 404.)
 */
export type TicketLinkStatus = 'beschikbaar' | 'eigen_link' | 'al_ticket' | 'gebruikt' | 'gesloten' | 'geblokkeerd';

export interface TicketUitnodigingVoorbeeld {
  status: TicketLinkStatus;
  ticket: { naam: string; munten: number | null };
  evenement: EvenementBasis;
  /** Voornaam of whoever gives it (the holder). */
  van: string | null;
  deelname: Deelname;
}

/** Claiming the ticket of a ticket link. */
export interface TicketUitnodigingResultaat {
  /** gekregen, or nothing changed: al_ticket (I have a ticket for this evenement) | eigen_link (I hold it) */
  resultaat: 'gekregen' | 'al_ticket' | 'eigen_link';
  evenement: EvenementBasis;
  /** Voornaam of whoever gave it. */
  van: string | null;
  deelname: Deelname;
}

/** A new munten link (POST /evenementen/{id}/munten/delen). */
export interface MuntenDeelLink {
  /** {link_url}/m/{code}: only returned now, for the message (the backend keeps only the hash of the code). */
  link: string;
  hoeveelheid: number;
  /** ISO 8601: after this the link can't be claimed anymore. */
  verloopt_op: string;
  /** How long a munten link stays valid (10). */
  geldig_minuten: number;
}

/** Claiming the munten of a munten link (POST /munt-overdrachten/ophalen { code }). */
export interface MuntenLinkResultaat {
  /** ontvangen, or nothing changed: eigen_link */
  resultaat: 'ontvangen' | 'eigen_link';
  hoeveelheid: number;
  evenement: EvenementBasis;
  /** Voornaam of whoever shared them. */
  van: string | null;
}

export interface EvenementTickets {
  evenement: EvenementBasis;
  /** Only the types that are on sale. */
  tickets: TicketType[];
  /** When the first type goes on sale, only while none of them is yet. */
  verkoop_start: string | null;
  /** null = not in the queue. */
  wachtrij: Wachtrij | null;
  /** The evenement has ended: nothing can be bought any more. */
  verkoop_afgelopen: boolean;
  deelname: Deelname;
}

export interface ProfielUpdate {
  voornaam: string;
  tussenvoegsels?: string | null;
  achternaam: string;
  email: string;
}

export interface WachtwoordUpdate {
  huidig_wachtwoord?: string;
  wachtwoord: string;
  wachtwoord_confirmation: string;
}

// ---------------------------------------------------------------------------------------------
// Bar terminal (/terminals/*)

export interface TerminalProduct {
  id: number;
  naam: string;
  /** Price in munten. */
  prijs: number;
  categorie_id: number;
}

/** GET /terminals/{id}: the evenement, its product categorieën (the tabs) and its producten. */
export interface TerminalOverzicht {
  evenement: EvenementBasis;
  categorieen: { id: number; naam: string }[];
  producten: TerminalProduct[];
}

/** One sale at a terminal (a transactie of type uitgave with its producten). */
export interface TerminalVerkoop {
  id: number;
  /** Who paid (owner of the scanned kaart). */
  naam: string;
  /** Set when paid from a groep's saldo. */
  groep: { id: number; naam: string } | null;
  totaal: number;
  datum: string;
  /** When the whole order was paid back, otherwise null. */
  terugbetaald_op: string | null;
  producten: { naam: string; aantal: number; prijs: number | null }[];
}

export interface AfrekenResultaat {
  transactie: TerminalVerkoop;
  /** Saldo left on the wallet that paid. */
  saldo: number;
}

export interface GescandTicket {
  id: number;
  naam: string;
  evenement: { id: number; naam: string };
  /** Naam of the buyer. */
  eigenaar: string;
  gebruikt: boolean;
  gebruikt_op: string | null;
}

export type { User };
