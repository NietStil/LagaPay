// Typed LagaPay API calls. Endpoint contract: app-design/API.md.

import apiClient from '@/lib/api/client';
import { zetServerTijd } from '@/lib/ticket-qr';
import type {
  AfrekenResultaat,
  EvenementBasis,
  EvenementBekeken,
  EvenementKaarten,
  EvenementMijnTickets,
  EvenementOverzicht,
  EvenementSamenvatting,
  EvenementTickets,
  GroepDetail,
  GescandTicket,
  GroepJoinResultaat,
  PersoonlijkOfGroep,
  MijnTickets,
  Opwaardering,
  ProfielKaarten,
  ProfielUpdate,
  TerminalOverzicht,
  TerminalVerkoop,
  TicketBestelregel,
  TicketUitnodigingResultaat,
  MuntenDeelLink,
  MuntenLinkResultaat,
  TicketUitnodigingVoorbeeld,
  Transactie,
  TransactieFilter,
  User,
  WachtwoordUpdate,
  Wachtrij,
} from '@/lib/api/types';

export async function getEvenementen(): Promise<EvenementSamenvatting[]> {
  const res = await apiClient.get('/evenementen');
  return res.data.evenementen;
}

/** Opening an evenement link: the evenement and my deelname status, without joining. */
export async function bekijkEvenement(code: string): Promise<EvenementBekeken> {
  const res = await apiClient.post('/evenementen/bekijk', { code });
  return res.data;
}

export async function joinEvenement(code: string): Promise<EvenementBasis> {
  const res = await apiClient.post('/evenementen/join', { code });
  return res.data.evenement;
}

/** "Deelnemen" on the tickets screen, once I have a ticket and the evenement has started. */
export async function deelnemen(evenementId: number | string): Promise<EvenementBasis> {
  const res = await apiClient.post(`/evenementen/${evenementId}/deelnemen`);
  return res.data.evenement;
}

export async function getEvenementOverzicht(id: number | string): Promise<EvenementOverzicht> {
  const res = await apiClient.get(`/evenementen/${id}`);
  return res.data;
}

/**
 * Starts buying munten: pay at `checkout_url`. `sleutel` is one uuid per purchase; sending the same one again (double
 * tap, retry) continues the same purchase.
 */
export async function startOpwaardering(
  evenementId: number | string,
  munten: number,
  voor: PersoonlijkOfGroep,
  sleutel: string,
): Promise<Opwaardering> {
  const res = await apiClient.post(`/evenementen/${evenementId}/opwaarderingen`, { munten, voor, idempotency_key: sleutel });
  return res.data.opwaardering;
}

/** Development only (backend lagapay.is_local): munten without paying. */
export async function devOpwaarderen(
  evenementId: number | string,
  munten: number,
  voor: PersoonlijkOfGroep,
): Promise<Opwaardering> {
  const res = await apiClient.post(`/evenementen/${evenementId}/dev-opwaarderen`, { munten, voor });
  return res.data.opwaardering;
}

/** How my payment is doing. `paid` = the munten are on the saldo. */
export async function getOpwaardering(id: number | string): Promise<Opwaardering> {
  const res = await apiClient.get(`/opwaarderingen/${id}`);
  return res.data.opwaardering;
}

export async function getTransacties(
  id: number | string,
  filter: TransactieFilter = 'alles',
): Promise<Transactie[]> {
  const res = await apiClient.get(`/evenementen/${id}/transacties`, { params: { filter } });
  return res.data.transacties;
}

export async function getGroep(evenementId: number | string): Promise<GroepDetail | null> {
  const res = await apiClient.get(`/evenementen/${evenementId}/groep`);
  return res.data.groep;
}

/** Creates a groep in this evenement with me as its first lid; returns the new groep (same shape as getGroep). */
/**
 * Stores the page I switched to as my betaalbron in this evenement: 'groep' → my groep's id, 'persoonlijk' → null
 * (also null when I'm not in a groep). Returns the stored value.
 */
export async function kiesBetaalbron(evenementId: number | string, soort: 'persoonlijk' | 'groep'): Promise<number | null> {
  const res = await apiClient.put(`/evenementen/${evenementId}/betaalbron`, { soort });
  return res.data.betaalbron;
}

export async function maakGroep(evenementId: number | string, naam: string): Promise<GroepDetail> {
  const res = await apiClient.post(`/evenementen/${evenementId}/groepen`, { naam });
  return res.data.groep;
}

export async function joinGroep(code: string): Promise<GroepJoinResultaat> {
  const res = await apiClient.post('/groepen/join', { code });
  return res.data;
}

export async function getProfielKaarten(): Promise<ProfielKaarten> {
  const res = await apiClient.get('/kaarten');
  return res.data;
}

export async function getEvenementKaarten(evenementId: number | string): Promise<EvenementKaarten> {
  const res = await apiClient.get(`/evenementen/${evenementId}/kaarten`);
  return res.data;
}

/** Makes one of my persoonlijke kaarten my one kaart of this evenement (replacing the previous one). */
export async function koppelPersoonlijkeKaart(evenementId: number | string, kaartId: number): Promise<EvenementKaarten> {
  const res = await apiClient.post(`/evenementen/${evenementId}/kaarten/permanent`, { kaart_id: kaartId });
  return res.data;
}

/** Registers the kaart with this NFC UID (read by lib/nfc.ts) as my kaart of this evenement; 409 when it was registered before. */
export async function koppelGescandeKaart(evenementId: number | string, uid: string): Promise<EvenementKaarten> {
  const res = await apiClient.post(`/evenementen/${evenementId}/kaarten/scan`, { uid });
  return res.data;
}

export async function getMijnTickets(): Promise<MijnTickets> {
  const res = await apiClient.get('/tickets');
  return res.data;
}

export async function getEvenementTickets(evenementId: number | string): Promise<EvenementTickets> {
  const res = await apiClient.get(`/evenementen/${evenementId}/tickets`);
  return res.data;
}

/** Joins the queue for tickets, or keeps the place I have. With enough tickets free it's my turn straight away. */
export async function sluitAanInWachtrij(evenementId: number | string): Promise<Wachtrij | null> {
  const res = await apiClient.post(`/evenementen/${evenementId}/wachtrij`);
  return res.data.wachtrij;
}

/** My place in the queue; asking for it every few seconds is also what keeps it. null = not in the queue (any more). */
export async function getWachtrij(evenementId: number | string): Promise<Wachtrij | null> {
  const res = await apiClient.get(`/evenementen/${evenementId}/wachtrij`);
  return res.data.wachtrij;
}

/** Leaves the queue; tickets held for me are free again. */
export async function verlaatWachtrij(evenementId: number | string): Promise<void> {
  await apiClient.delete(`/evenementen/${evenementId}/wachtrij`);
}

/** Test betaling (no Mollie yet), only when it's my turn: several tickets in one go, mine straight away. Returns the updated tickets screen data. */
export async function koopTickets(evenementId: number | string, tickets: TicketBestelregel[]): Promise<EvenementTickets> {
  const res = await apiClient.post(`/evenementen/${evenementId}/tickets/kopen`, { tickets });
  return res.data;
}

// Link codes always go in the request body, never in the URL, so they don't end up in server logs.

/** A new link that gives one of my tickets to a friend. Only returned now (for the message); the previous link stops working. */
export async function deelTicket(evenementId: number | string, ticketId: number): Promise<{ link: string }> {
  const res = await apiClient.post(`/evenementen/${evenementId}/mijn-tickets/${ticketId}/delen`);
  return res.data;
}

/** Opening a ticket link, before claiming: which ticket it is, from whom, and whether I can claim it. */
export async function getTicketUitnodiging(code: string): Promise<TicketUitnodigingVoorbeeld> {
  const res = await apiClient.post('/ticket-uitnodigingen/bekijken', { code });
  return res.data;
}

/** Claims the ticket of a ticket link (and joins the evenement when allowed). */
export async function accepteerTicketUitnodiging(code: string): Promise<TicketUitnodigingResultaat> {
  const res = await apiClient.post('/ticket-uitnodigingen/accepteren', { code });
  return res.data;
}

/** A link for `hoeveelheid` of my persoonlijke munten (1 up to my saldo, valid 10 minutes); they leave my saldo when a friend claims them. */
export async function deelMunten(evenementId: number | string, hoeveelheid: number): Promise<MuntenDeelLink> {
  const res = await apiClient.post(`/evenementen/${evenementId}/munten/delen`, { hoeveelheid });
  return res.data;
}

/** Claims the munten of a munten link (only as a deelnemer of its evenement, within 10 minutes of sharing). */
export async function haalMuntenOp(code: string): Promise<MuntenLinkResultaat> {
  const res = await apiClient.post('/munt-overdrachten/ophalen', { code });
  return res.data;
}

/** Development only (backend lagapay.is_local): scans one of my tickets as if at the entrance. */
export async function devScanTicket(evenementId: number | string, ticketId: number): Promise<EvenementMijnTickets> {
  const res = await apiClient.post(`/evenementen/${evenementId}/mijn-tickets/${ticketId}/dev-scan`);
  zetServerTijd(res.data?.server_tijd);
  return res.data;
}

/** My bought tickets of this evenement, each with the sleutel for its rotating QR code (`lib/ticket-qr.ts`). */
export async function getMijnEvenementTickets(evenementId: number | string): Promise<EvenementMijnTickets> {
  const res = await apiClient.get(`/evenementen/${evenementId}/mijn-tickets`);
  zetServerTijd(res.data?.server_tijd);
  return res.data;
}

export async function updateProfiel(data: ProfielUpdate): Promise<User> {
  const res = await apiClient.put('/profiel', data);
  return res.data.user;
}

export async function updateWachtwoord(data: WachtwoordUpdate): Promise<string> {
  const res = await apiClient.put('/profiel/wachtwoord', data);
  return res.data.message;
}

/**
 * Deletes my account (DELETE /profiel). `wachtwoord` only when I have one (Google-only accounts don't). Afterwards
 * every token is gone: log out locally.
 */
export async function verwijderAccount(wachtwoord?: string): Promise<string> {
  const res = await apiClient.delete('/profiel', {
    body: JSON.stringify(wachtwoord ? { wachtwoord } : {}),
    headers: { 'Content-Type': 'application/json' },
  });
  return res.data.message;
}

/** Mails a link to set a new wachtwoord on the website. Same message whether or not the email has an account. */
export async function wachtwoordVergeten(email: string): Promise<string> {
  const res = await apiClient.post('/wachtwoord-vergeten', { email });
  return res.data.message;
}

// Bar terminal ---------------------------------------------------------------------------------

/** Evenementen where I'm an actieve terminal (to continue after closing the app). */
export async function getTerminals(): Promise<EvenementBasis[]> {
  const res = await apiClient.get('/terminals');
  return res.data.terminals;
}

/** Becomes (again) the terminal of the evenement with this terminal code. */
export async function koppelTerminal(code: string): Promise<EvenementBasis> {
  const res = await apiClient.post('/terminals/koppelen', { code });
  return res.data.evenement;
}

export async function getTerminal(evenementId: number | string): Promise<TerminalOverzicht> {
  const res = await apiClient.get(`/terminals/${evenementId}`);
  return res.data;
}

export async function verlaatTerminal(evenementId: number | string): Promise<void> {
  await apiClient.post(`/terminals/${evenementId}/verlaten`);
}

/** Takes the bestelling's munten from the wallet of the scanned kaart. */
export async function afrekenen(
  evenementId: number | string,
  kaartUid: string,
  producten: { id: number; aantal: number }[],
): Promise<AfrekenResultaat> {
  const res = await apiClient.post(`/terminals/${evenementId}/afrekenen`, { kaart_uid: kaartUid, producten });
  return res.data;
}

/**
 * Development only (backend lagapay.is_local): afrekenen as if my own kaart was scanned, from my selected
 * Persoonlijk or Groep wallet. Nothing is booked when I'm not a deelnemer (403) or the saldo is too low (422).
 */
export async function devAfrekenen(
  evenementId: number | string,
  producten: { id: number; aantal: number }[],
): Promise<AfrekenResultaat> {
  const res = await apiClient.post(`/terminals/${evenementId}/dev-afrekenen`, { producten });
  return res.data;
}

export async function getTerminalTransacties(evenementId: number | string): Promise<TerminalVerkoop[]> {
  const res = await apiClient.get(`/terminals/${evenementId}/transacties`);
  return res.data.transacties;
}

/** Scan tab: a ticket QR code of this evenement, scanned at the entrance. */
export async function scanTicketBijTerminal(evenementId: number | string, code: string): Promise<GescandTicket> {
  const res = await apiClient.post(`/terminals/${evenementId}/tickets/scan`, { code });
  return res.data.ticket;
}

/**
 * Dutch message for an apiClient error: the first Laravel validation error or the API's `{ message }`.
 * Network failures and 5xx responses get a Dutch text instead of the English framework/browser text
 * ("Failed to fetch", "Server Error").
 */
export function foutmelding(err: any, fallback = 'Er ging iets mis. Probeer het opnieuw.'): string {
  const status: number | undefined = err?.response?.status;

  if (status === undefined) {
    // apiClient marks native network failures with ERR_NETWORK; fetch on web throws a TypeError.
    if (err?.code === 'ERR_NETWORK' || err instanceof TypeError) {
      return 'Geen verbinding met LagaPay. Controleer je internet en probeer het opnieuw.';
    }
    return err?.message || fallback;
  }

  if (status >= 500) return fallback;

  const errors = err.response.data?.errors;
  if (errors && typeof errors === 'object') {
    const first = Object.values(errors)[0];
    if (Array.isArray(first) && typeof first[0] === 'string') return first[0];
  }
  const message = err.response.data?.message;
  return typeof message === 'string' && message ? message : fallback;
}

/** Pays a whole sale back to the wallet that paid it. 409 when that already happened, so trying again is safe. */
export async function betaalTerug(evenementId: number | string, transactieId: number): Promise<TerminalVerkoop> {
  const res = await apiClient.post(`/terminals/${evenementId}/transacties/${transactieId}/terugbetalen`);
  return res.data.transactie;
}
