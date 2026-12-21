// Rotating ticket QR codes, made on the phone (offline, TOTP-like): every QR_STAP_SECONDEN a new code, so a
// screenshot stops working within about half a minute. The backend checks them the same way
// (GekochtTicket::qr() / qrKlopt()); keep the two in step.
//
// QR content: "LAGAPAY-TICKET:{id}.{stap}.{handtekening}"
//   stap          floor(unix seconds / QR_STAP_SECONDEN)
//   handtekening  first 32 hex characters of HMAC-SHA256("{id}.{stap}"), keyed with the ticket's qr_sleutel

import { useEffect, useState } from 'react';
import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

import { TICKET_QR_VOORVOEGSEL } from '@/lib/links';

/** Default length of one step (backend GekochtTicket::QR_STAP); the API also sends it per ticket as qr_stap. */
export const QR_STAP_SECONDEN = 15;

/** Server time minus phone time, in ms: set from the API's server_tijd, so a phone clock that is off still works. */
let klokVerschilMs = 0;

/** Call with the API's server_tijd (unix seconds) right after it arrives. */
export function zetServerTijd(serverTijd: number | undefined): void {
  if (typeof serverTijd === 'number' && Number.isFinite(serverTijd)) {
    klokVerschilMs = serverTijd * 1000 - Date.now();
  }
}

function nuMs(): number {
  return Date.now() + klokVerschilMs;
}

/** The QR content of this ticket at this step. */
export function ticketQr(id: number, sleutel: string, stap: number): string {
  const handtekening = bytesToHex(hmac(sha256, utf8ToBytes(sleutel), utf8ToBytes(`${id}.${stap}`))).slice(0, 32);
  return `${TICKET_QR_VOORVOEGSEL}${id}.${stap}.${handtekening}`;
}

/**
 * The current QR content of a ticket, redrawn at every step boundary. Also returns how many seconds are left
 * of this code, for a small countdown.
 */
export function useTicketQr(id: number, sleutel: string, stapSeconden: number = QR_STAP_SECONDEN): { qr: string; over: number } {
  const stapMs = Math.max(1, stapSeconden) * 1000;
  const [nu, setNu] = useState(nuMs);

  useEffect(() => {
    // Tick every second (for the countdown); the code itself only changes at a step boundary.
    const timer = setInterval(() => setNu(nuMs()), 1000);
    return () => clearInterval(timer);
  }, []);

  const stap = Math.floor(nu / stapMs);
  const over = Math.max(1, Math.ceil(((stap + 1) * stapMs - nu) / 1000));

  return { qr: ticketQr(id, sleutel, stap), over };
}
