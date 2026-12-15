// Pop-ups in LagaPay's own style (components/lagapay/melding-host.tsx) instead of the system's Alert / window.confirm.
// meld / bevestig put a pop-up in a queue; <MeldingHost /> in the root layout shows them one at a time. Before the
// host is mounted (very early at start-up) they fall back to the system dialogs.

import { Alert, Platform } from 'react-native';

export interface Popup {
  id: number;
  titel: string;
  tekst?: string;
  /** Only for bevestig: the cancel button. Without it there is just the OK button. */
  annuleerLabel?: string;
  bevestigLabel: string;
  /** Red confirm button (delete, log out, ...). */
  destructief: boolean;
  /** Called once when the pop-up closes: true = confirmed. */
  sluit: (bevestigd: boolean) => void;
}

type Luisteraar = (wachtrij: Popup[]) => void;

let wachtrij: Popup[] = [];
let luisteraar: Luisteraar | null = null;
let volgendId = 1;

/** For MeldingHost: receives the queue (first = the one to show). Returns the unsubscribe. */
export function luisterNaarPopups(nieuw: Luisteraar): () => void {
  luisteraar = nieuw;
  nieuw(wachtrij);
  return () => {
    if (luisteraar === nieuw) luisteraar = null;
  };
}

function toon(popup: Omit<Popup, 'id' | 'sluit'>, klaar: (bevestigd: boolean) => void): void {
  const id = volgendId++;
  wachtrij = [
    ...wachtrij,
    {
      ...popup,
      id,
      sluit: (bevestigd) => {
        wachtrij = wachtrij.filter((p) => p.id !== id);
        luisteraar?.(wachtrij);
        klaar(bevestigd);
      },
    },
  ];
  luisteraar?.(wachtrij);
}

/** Shows a simple message with an OK button. */
export function meld(titel: string, tekst?: string): void {
  if (!luisteraar) return systeemMeld(titel, tekst);
  toon({ titel, tekst, bevestigLabel: 'OK', destructief: false }, () => {});
}

/**
 * Asks for confirmation. Resolves `true` when the user confirms.
 * `destructief` makes the confirm button red.
 */
export function bevestig(
  titel: string,
  tekst: string,
  opties: { bevestigLabel?: string; annuleerLabel?: string; destructief?: boolean } = {},
): Promise<boolean> {
  const { bevestigLabel = 'OK', annuleerLabel = 'Annuleren', destructief = false } = opties;
  if (!luisteraar) return systeemBevestig(titel, tekst, bevestigLabel, annuleerLabel, destructief);

  return new Promise((resolve) => toon({ titel, tekst, bevestigLabel, annuleerLabel, destructief }, resolve));
}

/**
 * For actions that need Mollie or NFC (opwaarderen, afrekenen, terugstorten, betalen, kaart scannen).
 * Those are out of scope for now; this tells the user they're coming later.
 *
 * @param onderwerp What the user tried, e.g. "Opwaarderen", "Afrekenen", "Terugstorten".
 */
export function nietBeschikbaar(onderwerp = 'Deze functie'): void {
  meld(
    'Nog niet beschikbaar',
    `${onderwerp} kan nog niet in de app. Betalen via Mollie en betalen of kaarten koppelen met NFC komen in een volgende versie van LagaPay.`,
  );
}

// Fallbacks: the system dialogs. Alert.alert is a no-op on react-native-web, so web uses window.alert / confirm.

function systeemMeld(titel: string, tekst?: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.alert(tekst ? `${titel}\n\n${tekst}` : titel);
    return;
  }
  Alert.alert(titel, tekst);
}

function systeemBevestig(
  titel: string,
  tekst: string,
  bevestigLabel: string,
  annuleerLabel: string,
  destructief: boolean,
): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return Promise.resolve(false);
    return Promise.resolve(window.confirm(`${titel}\n\n${tekst}`));
  }

  return new Promise((resolve) => {
    Alert.alert(
      titel,
      tekst,
      [
        { text: annuleerLabel, style: 'cancel', onPress: () => resolve(false) },
        { text: bevestigLabel, style: destructief ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
