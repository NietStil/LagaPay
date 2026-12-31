# LagaPay app API contract

The mobile app talks to the Laravel API subdomain (`backend/routes/api.php`).
All endpoints below require `auth:sanctum` (Bearer token) and return JSON.
TypeScript mirrors of these shapes live in `src/lib/api/types.ts`; the fetch functions in `src/lib/api/lagapay.ts`.

Munten are bought through **Mollie** (`/opwaarderingen`). NFC only reads a kaart's UID (ISO 14443-3A); nothing on the kaart is read, written or
authenticated (`src/lib/nfc.ts`).
Tickets kopen is still a **test betaling**: booked straight away without a payment, only while
`config('lagapay.is_local')` is on (only for `APP_ENV=local`; off → 403
"Betalen is nog niet beschikbaar."). Terugstorten and the bankkaart still show a "nog niet beschikbaar" message in the app.

## Conventions

- Dates: ISO 8601 strings (`2026-07-18T14:00:00+02:00`, Laravel's default `toIso8601String()`).
- Money in euros: decimal string with 2 decimals (`"1.50"`), as Laravel's `decimal:2` cast returns it.
- Munten: integers.
- `bedrag` on a transactie is **signed**: positive = munten in, negative = munten out.
- Errors: `{ "message": "..." }` with 403 (no access / closed / blocked), 404 (not found), 409 (conflict), 422 (validation, Laravel shape with `errors`).
- Access to `/evenementen/{id}` and `/evenementen/{id}/*` requires a **non-blocked** row in `gebruiker_evenement` for the current user; otherwise 404 with `{ "message": "Evenement niet gevonden." }`.
  Exceptions: `/evenementen/{id}/tickets` and `/evenementen/{id}/deelnemen` are also open to (non-blocked) users with a ticket for the evenement or who opened its link (`bekeken_evenementen`).

## Data model rules

- **Persoonlijk wallet**: the one `munten` row with `gebruiker_id = me`, `evenement_id = X`, `groep_id IS NULL`. Saldo = its `hoeveelheid` (no row = 0).
- **Groep wallet**: the one `munten` row with `groep_id = G`, `gebruiker_id IS NULL`. Saldo = its `hoeveelheid` (no row = 0).
- **Persoonlijke activiteit**: `transacties` with `gebruiker_id = me`, `evenement_id = X`, `groep_id IS NULL`.
- **Groepsactiviteit**: `transacties` with `groep_id = G` (any member).
- **Mijn groep** in an evenement: the first groep (lowest id) of `evenement_id = X` that I'm a member of (`gebruiker_groep`). A user is in at most one groep per evenement (creating or joining one through the app).
- **Transactie types** and sign: `opwaardering` (+), `ticket` (+), `uitgave` (−), `terugstorting` (−), `overdracht_uit` (−, munten I shared), `overdracht_in` (+, munten shared with me), `terugbetaling` (+, a terminal sale paid back; `terugbetaling_van` = the sale, unique, and `geboekt_door` = the account whose terminal did it). Unknown types are treated as + . Stored `hoeveelheid` has the same sign (MariaDB refuses a wrong one), so the saldo of a wallet is the sum of its transacties.
  Labels: `opwaardering` → "Opwaardering", `ticket` → "Ticket: inbegrepen munten", `uitgave` → "Uitgave", `terugstorting` → "Terugstorting", `overdracht_uit` → "Munten gedeeld", `overdracht_in` → "Munten ontvangen", `terugbetaling` → "Terugbetaling", other → ucfirst(type).
- **Munten gekocht** per groep lid: SUM(hoeveelheid) of that member's transacties in the groep with type `opwaardering` or `ticket`.
- **Aandeel** per groep lid: groep saldo split proportional to munten gekocht, rounded with the largest-remainder method so the shares add up to the saldo exactly. If nobody bought anything, every aandeel is 0.
  Ties on the remainder go to the higher munten gekocht, then to the lower gebruiker id (so every lid sees the same split).
- **Kaarten**:
  - Permanente kaart: `kaarten` row with `evenement_id IS NULL` (the most recent one if there are several).
  - Tijdelijke kaart: `kaarten` row with `evenement_id` set.
  - Slots: new table `kaart_koppelingen` (`id`, `kaart_id`, `gebruiker_id`, `evenement_id`, `groep_id` nullable, `soort` = `persoonlijk`|`groep`, timestamps, unique `gebruiker_id + evenement_id + soort`).
  - Persoonlijk slot = koppeling with `soort = persoonlijk`, **falling back** to my most recent `actief` tijdelijke kaart for that evenement when there is no koppeling.
  - Groep slot = koppeling with `soort = groep` (no fallback). Only returned when I'm in a groep and the koppeling's `groep_id` is that groep (a koppeling from a groep I left is ignored).
  - Status: `inactief` when `actief = false`; otherwise `verlopen` when the kaart is tijdelijk and its evenement is gesloten; otherwise `actief`.
  - Never expose the full `uid`; only `uid_laatste4` (last 4 chars, uppercase).
- **Ticket status**: `geldig` when the evenement is open, `verlopen` when gesloten.
- **Gekochte tickets**: every `gebruiker_ticket` row is one bought ticket with its own secret `code` (20 nanoid characters, never
  sent to the app). Its QR code rotates every 15 s and is made on the phone (`lib/ticket-qr.ts`, backend `GekochtTicket::qr()`):
  `LAGAPAY-TICKET:{id}.{stap}.{handtekening}`, `stap` = floor(unix time / 15), `handtekening` = first 32 hex of
  HMAC-SHA256(`"{id}.{stap}"`, key `qr_sleutel`). The scan accepts the current step ±1; a new holder (ticket link) gets a new
  `code`, so the giver's `qr_sleutel` stops working. Scanning at the entrance sets `gebruikt` and `gebruikt_op`. Rows added without a code
  (seeders, `attach()`) get one when their owner opens `mijn-tickets`.
- **Links** (`links` table): every shared link has one row (`soort`: evenement, groep, terminal, ticket, munten; `created_at`,
  `verloopt_op`, `gebruikt_op`, `ingetrokken_op`) and the owning row points to it (`evenementen.link_id`, `evenementen.terminal_link_id`,
  `groepen.link_id`, `gebruiker_ticket.deel_link_id`, `munt_overdrachten.link_id`). Evenement, groep and terminal codes are stored as
  they are (`code`, shown again on the dashboard and in the app). **Links that hand over money (ticket, munten) store only the
  sha256 of their code** (`code_hash`): the plain link is returned once, when it is made, for the message, and exists nowhere else
  (not in the database, not in a later API response). Link codes are always sent in the **request body**, never in the URL, so they
  don't end up in server logs.
- **Tickets for friends**: `gebruiker_id` is the holder, `gekocht_door` the buyer. While a ticket is unused the holder (**also of a
  ticket they received**) can make a link for it (`POST .../mijn-tickets/{ticket}/delen`, 20 characters, `{link_url}/t/{code}`) and
  send it to one friend; it claims **exactly that ticket**. Making a new link revokes the ticket's previous one. Claiming moves the row
  to the friend with a **new code** (the giver's QR stops working) and uses up the link (404 afterwards); the friend makes their own
  link to pass it on. `gekocht_door` stays the buyer (who paid). Every claim is logged in
  `ticket_overdrachten` (`gekocht_ticket_id`, `van_gebruiker_id`, `naar_gebruiker_id`, `created_at`): "gekregen van" and "gegeven aan"
  come from there, and whoever gave a ticket away can still open the evenement's tickets screens. A friend gets at most one ticket per
  evenement, and none when they already hold a ticket for it. The friend joins the evenement when the deelname rules allow it (for evenementen with tickets: when the
  ticket is scanned).
- **Munten of a ticket** (`tickets.munten`) are credited **per ticket when it is scanned** at the entrance, to its holder at that
  moment (one `ticket` transactie per payout, `gebruiker_ticket.munten_uitgekeerd`). Buying or receiving a ticket credits nothing,
  and scanning one ticket doesn't pay out the holder's other tickets. A holder who isn't a deelnemer when scanned (gesloten,
  blocked) gets the munten if they join later. Tickets bought before this existed count as paid out (to the buyer): a friend who
  gets one doesn't get its munten again.
- **`heeft_tickets`** isn't a setting: it is true as soon as the evenement has a ticket type, and false again when the last one is deleted (`Ticket::booted`).
  Deelnemers who joined before the first ticket type keep their access without a ticket: being on the deelnemerslijst (not blocked) is enough.
- **Deelname** (who may become deelnemer): the evenement is open and I'm not blocked. With `heeft_tickets` one of my tickets must
  have been scanned at the entrance (`gebruiker_ticket.gebruikt`); the start date doesn't matter. The scan (`POST /tickets/scan`) makes the
  holder a deelnemer right away, so for evenementen with tickets that is the way in, and only then can I opwaarderen (buy munten).
  Applies to `POST /evenementen/join`, `POST /evenementen/{id}/deelnemen` and `POST /groepen/join`. Existing deelnemers stay deelnemers (joining again is a no-op).
- **Bekeken**: opening an evenement link without being a deelnemer stores a `bekeken_evenementen` row (also when a groep link is refused
  for `ticket_nodig` / `niet_gescand`). It gives access to the evenement's tickets.
- **Recent bekeken** (Tickets tab): evenementen I opened the link of (`bekeken_evenementen`) or am a non-blocked deelnemer of, with `heeft_tickets = true`, `open = true`, not blocked, and no ticket of mine for that evenement; newest of the two timestamps first, max 10.

## Shapes

```ts
EvenementBasis = {
  id: number; naam: string; open: boolean;
  start_datum: string; eind_datum: string;
  telefoon_betaling: boolean; munten_terugstorten: boolean; heeft_tickets: boolean;
  munt_prijs: string;            // euros per munt, "1.50"
}
EvenementSamenvatting = EvenementBasis & { saldo: number }   // persoonlijk saldo

Transactie = {
  id: number; type: string; label: string;
  bedrag: number;                // signed
  datum: string;                 // created_at
  gebruiker: { id: number; voornaam: string } | null   // set for groepsactiviteit, null otherwise
}

GroepLid = {
  id: number; naam: string;      // "Lisa de Vries" (voornaam tussenvoegsels achternaam)
  initialen: string;             // "LV" (first letter voornaam + first letter achternaam)
  is_ik: boolean;
  munten_gekocht: number; aandeel: number;
}

Kaart = {
  id: number; uid_laatste4: string; permanent: boolean; actief: boolean;
  status: 'actief' | 'inactief' | 'verlopen';
  evenement: { id: number; naam: string } | null      // null for the permanente kaart
}
```

## Endpoints

### Evenementen

`GET /evenementen` → `{ evenementen: EvenementSamenvatting[] }`
My non-blocked evenementen. Open first, then by `start_datum` descending.

`POST /evenementen/bekijk` `{ code }` → `{ evenement: EvenementBasis; deelname: Deelname }`
Opening an evenement link (deep link / QR). Doesn't make me a deelnemer; stores the view when I'm not one.
404 unknown code; 403 (DeelnameWeigering) `gesloten`, `geblokkeerd` or `niet_gestart` when I'm not a deelnemer. A deelnemer may open a gesloten evenement.
```ts
Deelname = {
  is_deelnemer: boolean;   // non-blocked row in gebruiker_evenement
  heeft_ticket: boolean;   // I hold a ticket for this evenement
  ticket_gescand: boolean; // one of my tickets was scanned at the entrance
  gestart: boolean;        // start_datum <= now (a deelname rule only for an evenement without tickets)
  kan_deelnemen: boolean;  // not a deelnemer yet, and the deelname rules allow it now
}
DeelnameWeigering (403 body) = {
  message: string;
  reden: 'gesloten' | 'geblokkeerd' | 'niet_gestart' | 'ticket_nodig' | 'niet_gescand';
  evenement_id: number;
}
```
`niet_gestart`: an evenement without tickets can only be joined from its `start_datum` on, with its link, QR code, code or a groep link.
The app: `is_deelnemer` → open the evenement; `kan_deelnemen` → `POST /evenementen/join`, then open it; otherwise open the tickets screen.

`POST /evenementen/join` `{ code }` → `{ evenement: EvenementBasis }`
Makes me a deelnemer (deelname rules). 404 unknown code; 403 DeelnameWeigering. Already a deelnemer: 200.

`POST /evenementen/{id}/deelnemen` → `{ evenement: EvenementBasis }`
Same as join, by id: the "Deelnemen" button on the tickets screen when my ticket was scanned but I'm not a deelnemer yet.

`GET /evenementen/{id}` → overzicht (persoonlijk)
```ts
{
  evenement: EvenementBasis;
  saldo: number;
  activiteit: Transactie[];      // latest 5 persoonlijke transacties
  groep: { id: number; naam: string } | null;
  betaalbron: number | null;     // my groep's id when I last switched to Groep (and am still in it): the app opens on Groep
  gereserveerd: { munten: number; tot: string } | null;  // munten of saldo in my active munten links: not spendable until tot
}
```

`POST /evenementen/{id}/opwaarderingen` `{ munten, voor, idempotency_key }` → `{ opwaardering: Opwaardering }`
Starts buying munten through Mollie: open `checkout_url` to pay. No munten yet; they are added once Mollie says it is paid.
`munten` 1–500, `voor` = `persoonlijk` | `groep`. `idempotency_key`: a uuid the app makes **once per purchase** and sends again on every retry (double tap,
timeout), which gives the same opwaardering back. After a final `status` other than `paid`, make a new key to try again.
403 gesloten / no Mollie key; 422 validation, not in a groep, or the key was used for another purchase; 502 Mollie refuses it (new key);
503 Mollie unreachable (retry with the same key).

`POST /evenementen/{id}/dev-opwaarderen` `{ munten, voor }` → `{ opwaardering: Opwaardering }` *(development only)*
Munten without paying, straight away (`status` paid). 404 unless `config('lagapay.is_local')`; 403 gesloten; 422 as above. The app shows it as
"Zonder betalen (dev)" on Opwaarderen in development builds.

`GET /opwaarderingen/{id}` → `{ opwaardering: Opwaardering }`
One of my opwaarderingen, for the app to ask every few seconds while it shows "processing". Asks Mollie itself (at most once per 5 s),
so it doesn't depend on the webhook. `open` and `pending` can still change; `paid` = the munten are on the saldo. 404 not mine; 429 over 60 per minute.
```ts
Opwaardering = {
  id: number; status: 'open' | 'pending' | 'paid' | 'failed' | 'canceled' | 'expired';
  munten: number; bedrag: string;
  voor: 'persoonlijk' | 'groep'; evenement_id: number;
  checkout_url: string | null;   // null once the status is final
}
```

`GET /evenementen/{id}/transacties?filter=alles|opwaarderingen|uitgaven` → `{ transacties: Transactie[] }`
Persoonlijke transacties, newest first, max 200. `opwaarderingen` = bedrag > 0, `uitgaven` = bedrag < 0. Missing `filter` = `alles`; any other value is a 422.

### Groepen

`GET /evenementen/{id}/groep` → `{ groep: GroepDetail | null }` (null when I'm not in a groep)
```ts
GroepDetail = {
  id: number; naam: string; saldo: number;
  uitnodigingslink: string;      // "https://lagapay.nl/g/{groep.code}" (base from config('lagapay.link_url'), env LAGAPAY_LINK_URL)
  leden: GroepLid[];             // me first, then by munten_gekocht desc
  mijn_aandeel: number;
  kaart: Kaart | null;           // my groep slot
  activiteit: Transactie[];      // latest 10 groepstransacties, with gebruiker set
}
```

`PUT /evenementen/{id}/betaalbron` `{ soort: 'persoonlijk' | 'groep' }` → `{ betaalbron: number | null }`
Called by the app when I switch between the Persoonlijk and Groep pages. Stores
`gebruiker_evenement.betaalbron`: my groep's id for `groep`, null for `persoonlijk` (also null when I'm not in a groep).
It is the wallet my kaart pays from at a terminal (also dev-afrekenen). Creating or joining a groep sets it to that groep too. Per evenement;
deleting the groep sets it back to null. 422 invalid `soort`.

`POST /evenementen/{id}/groepen` `{ naam }` → 201 `{ groep: GroepDetail }`
Creates a groep with me as its first lid and a new 10-character code (nanoid alphabet). Groepen are made by visitors in the app, not in the dashboard.
422 naam missing or longer than 50; 403 evenement gesloten; 409 I'm already in a groep of this evenement.

`POST /groepen/join` `{ code }` → `{ groep: { id, naam }, evenement_id }`
Joins the groep and also adds me as deelnemer of its evenement (same deelname rules as evenement join).
404 unknown code; 403 DeelnameWeigering (for `ticket_nodig` / `niet_gescand` the app opens the evenement's tickets);
409 I'm already in another groep of that evenement. Joining a groep I'm already in returns 200.
Checks run in that order (404, 403, then 200 when already in this groep, then 409); nothing is written on an error.

### Kaarten

`GET /kaarten` → Profiel
```ts
{ permanente_kaart: Kaart | null; tijdelijke_kaarten: Kaart[] }   // tijdelijk: newest first
```

`GET /evenementen/{id}/kaarten`
```ts
{
  persoonlijk: Kaart | null;
  groep: Kaart | null;
  permanente_kaart: Kaart | null;
  groep_info: { id: number; naam: string } | null;   // my groep in this evenement
}
```

`POST /evenementen/{id}/kaarten/permanent` `{ soort: 'persoonlijk' | 'groep' }` → same shape as `GET /evenementen/{id}/kaarten`
Links my permanente kaart to that slot (upsert koppeling). 404 no permanente kaart; 403 evenement gesloten; 422 `soort = groep` while not in a groep (error on `soort`).
Checks run in the order 422 invalid `soort`, 403, 404, 422 not in a groep.

`POST /evenementen/{id}/kaarten/scan` `{ uid: string }` → same shape as `GET /evenementen/{id}/kaarten`
Registers the kaart with this NFC UID (read by the app) as a new `tijdelijk` kaart of mine and links it as my kaart of this
evenement, replacing the previous one. The UID is normalized to uppercase hex without separators (`04:a2:…` → `04A2…`)
and must be 4, 7 or 10 bytes, else 422 "Deze kaart wordt niet herkend.". A kaart can be registered only once: a UID that
is already in `kaarten` (anyone's, mine included) → 409 "Deze kaart is al geregistreerd en kan niet opnieuw gebruikt
worden."; 403 evenement gesloten. `kaarten.uid` is unique.

### Tickets

`GET /tickets` → Tickets tab
```ts
{
  gekocht: {                     // one card per evenement; open evenementen first, then start_datum desc
    evenement: {
      id: number; naam: string; start_datum: string; eind_datum: string; open: boolean;
      is_deelnemer: boolean;
    };
    status: 'geldig' | 'verlopen';
    aantal: number;               // tickets I bought for this evenement
    aantal_gebruikt: number;      // of which scanned at the entrance
    soorten: { naam: string; aantal: number }[];  // per ticket type, prijs asc ("2× Dagticket")
    munten: number;               // included munten of all those tickets
  }[];
  recent_bekeken: {               // no ticket yet, open, and not ended (then the ticket sales are over)
    id: number; naam: string; start_datum: string; eind_datum: string;
    vanaf_prijs: string | null;  // lowest ticket prijs, null when the evenement has no tickets yet
  }[];
}
```

`GET /evenementen/{id}/tickets` → Tickets kopen (also the screen an evenement link opens before deelname)
```ts
{
  evenement: EvenementBasis;
  tickets: {
    id: number; naam: string; prijs: string; munten: number | null;
    gekocht: boolean; aantal_gekocht: number;   // how many of this type I have
    uitverkocht: boolean;                       // how many are left is never sent, except in `over`
    max: number | null;                         // held for me while it's my turn: the most I can buy; otherwise null
    over: number | null;                        // the last ones: how many are left, only on my turn and when fewer than max_per_bestelling
  }[];                                          // prijs asc; only types on sale (and, when it's my turn, only what is held for me or uitverkocht)
  verkoop_start: string | null;                 // when the first type goes on sale, only while none of them is yet
  wachtrij: Wachtrij | null;                    // see below; null = not in the queue
  verkoop_afgelopen: boolean;                   // the evenement ended (eind_datum): nothing can be bought any more
  deelname: Deelname;
}
```
Access: non-blocked deelnemer, ticket holder, or someone who opened the link; otherwise 404. 403 when `heeft_tickets` is false.

**Wachtrij** (one queue per evenement, shared with the website; rules in the backend's `WachtrijService`). Tickets are held for you before you
choose, so nobody can buy one that isn't there. The first in line gets their turn when every type that is on sale and not sold out has at
least one free: then the type's `max_per_bestelling` is held for them, or what is left when that's less, for 10 minutes. What they don't buy
is free again once they have bought, left, or run out of time.
```ts
type Wachtrij =
  | { status: 'wacht'; plaats: number; vraag_over: number }                              // 1 = first; ask again after vraag_over seconds
  | { status: 'kiest'; seconden_over: number; tickets: { id: number; max: number }[] };  // my turn
```
- `POST /evenementen/{id}/wachtrij` → `{ wachtrij }`: joins at the back, or keeps my place. 403 gesloten / not on sale / sold out.
- `GET /evenementen/{id}/wachtrij` → `{ wachtrij }`: ask again after `vraag_over` seconds while waiting (5 for the first 50, 15 behind them).
  15 seconds late: skipped, but I keep my place. Not seen for 10 minutes: my place is gone (`null`).
- `DELETE /evenementen/{id}/wachtrij` → `{ wachtrij: null }`: leaves the queue.

`POST /evenementen/{id}/tickets/kopen` `{ tickets: { id, aantal }[] }` → same shape as `GET /evenementen/{id}/tickets` *(test betaling)*
Several types and numbers in one go (each `id` once, max 20 lines), only when it's my turn in the wachtrij and at most `max` of each. One `gebruiker_ticket` row with its own code per
ticket, and its own link to give it to a friend (see "Tickets for friends"). Their munten are credited when each is scanned. Same
access as the tickets.
Body line: `{ id: number; aantal: number }`.
404 a ticket not of this evenement; 403 gesloten / no tickets / sales not started or over (`verkoop_afgelopen`) / test betalingen off; 409 not my turn (any more) or more than is held for me; 422 validation.

`GET /evenementen/{id}/mijn-tickets` → the "Mijn tickets" QR screen
```ts
{
  evenement: EvenementBasis;
  tickets: {
    id: number;
    qr_sleutel: string;          // key for the rotating QR code (see Gekochte tickets); never show it
    qr_stap: number;             // seconds per QR code (15)
    naam: string; prijs: string; munten: number | null;
    gebruikt: boolean; gebruikt_op: string | null;
    kan_delen: boolean;          // unused and evenement open: POST .../mijn-tickets/{id}/delen makes a link (never shown again)
    gekregen_van: string | null; // voornaam of the friend who gave me this ticket
  }[];                           // tickets I hold: prijs asc, then bought first
  weggegeven: {                  // tickets I gave to friends (ticket_overdrachten), oldest first
    id: number;
    naam: string;                // ticket type
    aan: string | null;          // voornaam of the friend
    datum: string;               // when they claimed it
  }[];
  deelname: Deelname;
  server_tijd: number;           // unix seconds, so the app can correct a phone clock that is off
}
```
Same access as the tickets (ticket holders, and whoever gave one away, are allowed).

`POST /evenementen/{id}/mijn-tickets/{ticket}/delen` → `{ link }`
A new link that gives this ticket of mine to a friend (`{link_url}/t/{code}`, code 20 characters `[A-Za-z0-9_-]`). Only returned
now, for the message: the backend keeps only its hash. The ticket's previous link stops working. 404 not my ticket of this evenement;
409 `{ message, reden: 'gebruikt' }`; 422 `{ message, reden: 'gesloten' }`.

`POST /ticket-uitnodigingen/bekijken` `{ code }` → `TicketUitnodigingVoorbeeld`
Opening a ticket link, before claiming (the app route `t/[code]` shows it with "Ticket ophalen"). 404 unknown, used or replaced link. **Limited per gebruiker**: after 3 failed attempts on this endpoint or on
`accepteren` (any 4xx: unknown link, refused claim) both answer 429 `{ message }` with `Retry-After` until 10 minutes after the
first failure. A successful claim clears the count; "nothing changed" answers (`eigen_link`, `al_ticket`) don't count.
```ts
TicketUitnodigingVoorbeeld = {
  status: 'beschikbaar' | 'eigen_link' | 'al_ticket' | 'gebruikt' | 'gesloten' | 'geblokkeerd';
  ticket: { naam: string; munten: number | null };   // munten null when none, or already paid out to the buyer (old tickets)
  evenement: EvenementBasis;
  van: string | null;            // voornaam of whoever gives it (the holder)
  deelname: Deelname;
}
```
`eigen_link`: I hold this ticket; `al_ticket`: I hold a ticket for this evenement already; `gebruikt`: used at the entrance. A link of
a ticket that changed hands is a 404.

`POST /ticket-uitnodigingen/accepteren` `{ code }` → `{ resultaat, evenement: EvenementBasis, van: string | null, deelname: Deelname }`
Claims the ticket of this link, then joins the evenement when `deelname.kan_deelnemen` (in practice: the friend becomes a deelnemer
when the ticket is scanned at the entrance). `resultaat`: `gekregen`, or nothing changed: `al_ticket` | `eigen_link`. `van`: who gave it.
404 unknown link; 403 DeelnameWeigering `gesloten` / `geblokkeerd`; 409 `{ message, reden, evenement_id }`: `gebruikt`, or `opgehaald`
(someone else claimed it a moment earlier).

### Munten delen

`POST /evenementen/{id}/munten/delen` `{ hoeveelheid }` → `{ link, hoeveelheid, verloopt_op, geldig_minuten }` (deelnemers)
`link` is only returned now, for the message: the backend keeps only the hash of its code.
A link (`{link_url}/m/{code}`, `code` 20 characters `[A-Za-z0-9_-]`) for `hoeveelheid` of my **persoonlijke** munten, 1 up to my saldo
minus the munten already in my active links (422 validation error on `hoeveelheid` otherwise; 422 `{ message, reden: 'gesloten' }` when the evenement is gesloten). The link can be
claimed for `geldig_minuten` (10) minutes, until `verloopt_op`. Nothing leaves my saldo yet: the munten move when a friend claims the link.
Until then they are **reserved**: still in my saldo, but I can't spend them at a terminal (`afrekenen` answers 422 when the order needs
them) or share them again. After the 10 minutes, unclaimed munten are spendable again. `GET /evenementen/{id}` shows them as
`gereserveerd: { munten, tot } | null` (`tot`: when the last active link expires).
Every call makes a new link; each can be claimed once.

`POST /munt-overdrachten/ophalen` `{ code }` → `{ resultaat, hoeveelheid, evenement: EvenementBasis, van: string | null }`
There is no preview: the app calls this as soon as the link is opened (route `m/[code]`) and shows "x munten ontvangen van y".
Only a non-blocked **deelnemer** of the evenement can claim (the link doesn't make you one). Moves the munten from the giver's persoonlijke
wallet to mine: an `overdracht_uit` transactie on the giver and `overdracht_in` on me (both without groep). `resultaat`: `ontvangen`, or
nothing changed: `eigen_link`. `van`: voornaam of the giver. Errors `{ message, reden, evenement_id }`: 404 unknown link (`{ message }`);
403 `geen_toegang` (not a deelnemer, or blocked) / `gesloten`; 409 `opgehaald` (already claimed) / `niet_genoeg` (the giver doesn't have
enough munten anymore); 410 `verlopen` (more than 10 minutes old). Limited per gebruiker like the ticket links (3 failed attempts → 429
for 10 minutes; a successful claim clears the count).

`POST /tickets/scan` `{ code, evenement_id? }` → `{ ticket: GescandTicket }` (organiser of the evenement, or `rol` admin)
Marks the ticket as used and makes its holder a deelnemer (crediting the munten of that ticket), unless the evenement is gesloten
or the holder is blocked. `code` is the QR content or the typed code. There is no scanner screen yet; this is the API for one.
```ts
GescandTicket = {
  id: number; naam: string; evenement: { id: number; naam: string };
  eigenaar: string;              // naam of the buyer
  gebruikt: boolean; gebruikt_op: string | null;
}
```
404 unknown code; 403 not the organiser; 422 `evenement_id` given and the ticket is for another evenement;
409 already used. 422 and 409 also return `ticket`, so the scanner can show which ticket it was.

`POST /evenementen/{id}/mijn-tickets/{ticket}/dev-scan` → same shape as `GET /evenementen/{id}/mijn-tickets`
Development only (`config('lagapay.is_local')`, on only for `APP_ENV=local`; otherwise 404). Scans one of
my own tickets of this evenement as if at the entrance (same effect as `POST /tickets/scan`). 404 not my ticket; 409 already used.
The app shows it as "Scan (dev)" on Mijn tickets in development builds when `GET /omgeving` says `is_local`.

### Profiel

`GET /omgeving` → `{ is_local: boolean }` *(no auth needed)*
Whether the backend runs with `APP_ENV=local` (`config('lagapay.is_local')`), i.e. whether the dev endpoints (dev-scan, dev-afrekenen, dev-opwaarderen)
and test betalingen work. Development builds of the app ask it once per start (`hooks/use-dev-modus.ts`) and only then show the dev buttons.

`GET /user` *(already exists)* → `User` + `heeft_wachtwoord: boolean` (false for Google-only accounts; only on this endpoint, not in the `user` of login/register/profiel responses)

`PUT /profiel` `{ voornaam, tussenvoegsels?, achternaam, email }` → `{ user: User }`
Validation: voornaam/achternaam required max 255, tussenvoegsels nullable max 255, email required email unique on gebruikers (ignoring me).
The email is trimmed and lowercased before validation and storage (same as register).

`PUT /profiel/wachtwoord` `{ huidig_wachtwoord?, wachtwoord, wachtwoord_confirmation }` → `{ message }`
`huidig_wachtwoord` is required and must match when I already have a wachtwoord (Google-only accounts have none). `wachtwoord` min 8, confirmed. Stored hashed.

`DELETE /profiel` `{ wachtwoord? }` → `{ message }`
Deletes my account. `wachtwoord` is required and must match when I have one (Google-only accounts have none). 422 on
`account` when I still organise an evenement. Leftover persoonlijke munten are lost (the app should warn first). The
account is anonymised, not removed: name/email/wachtwoord/Google are wiped, all my tokens stop working (the app should
then drop its token and go to login), my kaarten, deelnames, groepen and open ticket/munten links are removed. Throttled to 6/min.

### Wachtwoord vergeten

`POST /wachtwoord-vergeten` `{ email }` → `{ message }` *(no auth needed, also works logged in; throttle 6/min)*
Mails a link to the website's WachtwoordVeranderen page (`{APP_URL}/wachtwoord-veranderen/{token}?email=...`, valid 60 minutes);
the new wachtwoord is set there, not in the app. Google-only accounts get a "Wachtwoord instellen" mail. Always 200 with the same
message whether or not the email has an account (and no new mail within 60 s of the previous one); 422 only for an invalid email.

## Deep links

- Evenement: `https://lagapay.nl/e/{evenement.code}` and `lagapay://e/{code}` → app route `src/app/e/[code].tsx` → `POST /evenementen/bekijk`,
  then the evenement, `POST /evenementen/join` + the evenement, or the tickets screen (see `src/lib/deelnemen.ts`).
- Ticket for a friend (one active link per ticket): `https://lagapay.nl/t/{code}` and `lagapay://t/{code}` → app route
  `src/app/t/[code].tsx` → `POST /ticket-uitnodigingen/bekijken` `{ code }` (which ticket, from whom), "Ticket ophalen" →
  `POST /ticket-uitnodigingen/accepteren` `{ code }`, then the evenement (deelnemer) or its tickets screen.
- Munten from a friend: `https://lagapay.nl/m/{code}` and `lagapay://m/{code}` → app route `src/app/m/[code].tsx` (no screen of its own)
  → `POST /munt-overdrachten/ophalen` `{ code }` right away, then the evenement with the popup "x munten ontvangen van y" (or the reason it
  failed, on the evenementen tab). The website has no `/m/` page: claiming only works in the app, logged in.
- Groep: `https://lagapay.nl/g/{groep.code}` and `lagapay://g/{code}` → app route `src/app/g/[code].tsx` → `POST /groepen/join`
  (refused with `ticket_nodig` / `niet_gescand` → the evenement's tickets screen).
- The QR code on screen 4 contains the evenement link. The scanner accepts any URL whose path is `/e/{code}`, `/g/{code}`, `/t/{code}` or `/m/{code}`.
