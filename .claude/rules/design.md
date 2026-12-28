---
paths:
  - "frontend/src/**/*.{ts,tsx}"
  - "frontend/tailwind.config.js"
  - "backend/resources/**/*.{tsx,css,php}"
---

# Designing for LagaPay

LagaPay is used at parties: in the dark, in a hurry, often with one hand. Visitors use the app (`frontend/`), organisers
and beheer use the website (`backend/resources/js`). Both have the same look, called **Ocean teal**.

Good examples to copy from:

- App: `frontend/src/app/(tabs)/index.tsx` (Evenementen) and `frontend/src/app/(tabs)/tickets.tsx` (Tickets)
- Website: `backend/resources/js/Pages/Dashboard/Evenementen/index.tsx`

## Principles

1. **One thing first.** The most important number or action is big; everything else is small and quiet.
2. **Leave out what isn't needed.** No codes, counts or durations "because we have them". If a card needs a second line of
   details, ask whether that belongs on the next screen.
3. **Equal things look equal.** Items in one list have the same size and layout. Don't blow one up, and keep a row's text to
   a fixed number of lines so the heights match.
4. **Flat and calm.** Solid colours: no gradients, glow, diagonal stripes or decorative patterns.
5. **Hint, don't illustrate.** A tear line and two notches say "ticket"; a drawing of a ticket is too much. Decoration has
   one colour and straight, even shapes (see `munt-stapel.tsx`).
6. **Dark only.** There is no light mode.

## Colours

Always use the names, never a hex value or another Tailwind palette (`zinc`, `purple`, `emerald`, ...). Exceptions:

- `rose-300`, see the table
- QR codes: always dark on white, otherwise they don't scan
- Lines and bars in a chart that need a colour per series (`Evenement.tsx`)
- The rings around the NFC icon (`scan-ringen.tsx`)

| Name | Hex | Use for |
|---|---|---|
| `ocean-bg` | `#0B132B` | Page background, inside of fields, text on teal or white |
| `ocean-vlak` | `#243052` | Cards, rows, pop-ups |
| `ocean-lijn` | `#3A506B` | Dividers, quiet borders, neutral badges, avatars |
| `ocean-rand` | `#6E89AB` | Edge of fields and outlined buttons, dashed lines |
| `ocean-accent` | `#5BC0BE` | Teal: main actions, links, the active tab, an open evenement |
| `ocean-tekst` | `#F3F7FB` | Text, amounts, names |
| `ocean-zacht` | `#B7C2D6` | Secondary text, labels, inactive icons |
| `ocean-geel` | `#F2C14E` | Needs attention soon: almost sold out, starts within two weeks |
| `ocean-rood` | `#C93540` | Filled button for something that can't be undone |
| `rose-300` | `#FDA4AF` | Errors, blocked, munten going out |

Rules:

- **Teal means "you can do something here" or "this is open".** Amounts, counts, names and headings are `ocean-tekst`, not teal.
- **Text on teal is always `ocean-bg`**, never white (white on teal is hard to read).
- **Red text is `rose-300`; `ocean-rood` is only a button background** with `ocean-tekst` on it.
- Never let colour be the only signal: add a word ("gesloten", "gebruikt", "Uitverkocht").

The colours live in three places. Change them together:

- `frontend/tailwind.config.js` (app classes)
- `frontend/src/components/lagapay/kleuren.ts` (app props that need a hex value, such as `Icon color`)
- `backend/resources/css/app.css` (website)

### Status of an evenement

| Status | Badge (website) | Day and text in lists |
|---|---|---|
| open | filled teal | teal |
| gepland | teal outline | plain; yellow line when it starts within two weeks (website) |
| gesloten | `ocean-lijn` | `ocean-zacht`, dimmed card |

On the website use `StatusBadge` and `evenementStatus()` from `Components/Evenementen/EvenementStatus.tsx`; in the app `StatusPill`.

## App

**Page.** Wrap every screen in `Screen` (background, safe areas, refresh). Tabs have a 32px bold title (`TabTitle`); screens
behind them use `ScreenHeader` with the back button. Screens before logging in use `AuthScherm`.

**Text sizes.**

| What | Size |
|---|---|
| Main number (saldo) | 80px bold, `adjustsFontSizeToFit` |
| Tab title | 32px bold |
| Name on the big card | 24px bold |
| Name in a row, big button | 17px semibold / bold |
| Section heading | 15px semibold, `ocean-zacht` |
| Details | 14px, `ocean-zacht` |

**Shapes.** Big card `rounded-[28px] p-5`; row `rounded-[18px]`; big button `rounded-2xl` and at least 54px high. Cards on
these tabs have no border; what is over is dimmed (outlined, or `bg-ocean-vlak/50` for a ticket).

**Buttons.** At most one main action per card or screen.

- On a card: `HeroButton` (white, `ocean-bg` text) for the main one, `variant="outline"` (teal outline) for the other.
- In a pop-up: `primary` for the main one, `outline` for another way to do it, `secondary` (grey outline) for Annuleren and Sluiten.
- On the page: `Button` (`primary` is teal). `danger` for uitloggen, `definitief` for what can't be undone.
- The whole row or card is the button. Don't nest a `Pressable` in a `Pressable`: a "Koop ticket" label in a row is a `View`.

**Rows.** Day and month on the left, name with one line under it, one thing on the right. Use `DatumRij` and `RijSectie` from
`components/evenement/datum-rij.tsx`. An arrow (`chevron-right`) means there is something to use or do; leave it out when not.

**Saldo.** `HeroCard munten={saldo}` for the card with the big number and the coins, `SaldoGetal` for only those two.

**Fields.** `TekstVeld` and `WachtwoordVeld` (`components/tabs`): label above the box, error or hint under it.

**Use what exists.** Look in `components/lagapay` first (`Card`, `ListRow`, `Pill`, `EmptyState`, `ErrorState`, ...) and use
`Icon` for icons. Format with `lib/format.ts` (`formatMunten`, `formatEuro`, `formatWanneer`); don't build these texts by hand.

**Watch out:**

- iOS draws a dashed border only when all four sides are equal. For one dashed line, draw a dashed box and clip it (see `TicketKaart`).
- `adjustsFontSizeToFit` does nothing on web, so a long number can look cut off there while it is fine on a phone.

## Website

**Page.** Use the existing layouts: `DashboardLayout` (organisator), `EvenementenLayout` (one evenement), `BeheerLayout`,
`WebLayout` (visitors), `AuthLayout` (login pages). They share `TopBalk`, so the bar is identical on every page. Don't make another bar.

**Font.** Instrument Sans, loaded for the whole site. The Evenementen page has a narrow title: `text-[38px] font-bold [font-stretch:78%]`.

**Shapes.** Cards `rounded-2xl bg-ocean-vlak`; fields and buttons `rounded-xl`. Fields:
`bg-ocean-bg border border-ocean-rand rounded-xl focus:border-ocean-accent`.

**Buttons.** Main action: `bg-ocean-accent font-bold text-ocean-bg hover:brightness-110`. Every button and link has a hover state.

**Lists next to something else** get the height of their neighbour and scroll inside it, instead of making the page longer.

**Confirming.** Use `bevestig()` from `Components/Bevestig.tsx` with `destructief: true` for deleting, never the browser's own `confirm()`. In the app: `bevestig()` from `lib/melding.ts`.

## Text

- Everything the user sees is Dutch, informal ("je"), short, in sentence case.
- Say what happens: "Koop ticket", "Bekijk", "Kaart koppelen". Not "OK" or "Verzenden" when a real verb fits.
- Errors say what went wrong and what to do now. Empty screens say what will appear and give the button to get there.
- Dates are relative when close: "vandaag", "morgen", "over 8 dagen", "nog t/m 26 dec".

## Accessibility

- Touch targets are at least 44px high.
- Every pressable without clear text gets an `accessibilityLabel` (app) or `aria-label` (website), in Dutch.
- If a drawing replaces a word, keep the word in the label: the saldo shows "24" and reads "Saldo: 24 munten".

## Changing an existing screen

- "Change the colours" means only the colours: keep the layout.
- Change only the screens that were asked for, but keep shared parts identical everywhere.
- For a new look, show a design or a few options first; for a small tweak, just build it.

## Before you call it done

- [ ] Only `ocean-*` and `rose-300` (or an exception listed above), no loose hex values
- [ ] Tried with a long name, a big number, one item, many items and nothing at all
- [ ] Loading and error states work
- [ ] App: looks right at 390px wide. Website: also on a phone width
- [ ] Next to the example screens above it looks like the same product
