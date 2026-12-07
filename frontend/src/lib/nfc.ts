// Reading NFC kaarten (ISO 14443-3A, e.g. MIFARE Ultralight C): only the UID is used. Nothing on the kaart is read
// or written (no keys, no NDEF), the backend links the UID to an account (POST /evenementen/{id}/kaarten/scan) and
// the terminal pays with it (POST /terminals/{id}/afrekenen).
//
// react-native-nfc-manager needs a development build: in Expo Go (and on web) its native module is missing and
// importing it throws, so it is loaded lazily and the hook reports 'geen-module' instead.
// Android reads in the background while the screen is open (useKaartScanner with actief = true); iOS can only read
// in a system sheet, so there the screen shows a button that calls scan().

import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type NfcManagerType from 'react-native-nfc-manager';
import type { NfcTech as NfcTechType } from 'react-native-nfc-manager';

type NfcModule = { NfcManager: typeof NfcManagerType; NfcTech: typeof NfcTechType };

let nfcModule: NfcModule | null | undefined;

/** The library, or null when the app has no NFC module (Expo Go, web). */
function laadNfc(): NfcModule | null {
  if (nfcModule !== undefined) return nfcModule;
  if (Platform.OS === 'web') return (nfcModule = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-nfc-manager');
    nfcModule = { NfcManager: mod.default, NfcTech: mod.NfcTech };
  } catch {
    nfcModule = null;
  }
  return nfcModule;
}

/**
 * - klaar: NFC can read
 * - geen-module: Expo Go or web, needs a development build
 * - geen-nfc: this device has no NFC
 * - uit: NFC is turned off (Android settings)
 */
export type NfcStatus = 'laden' | 'klaar' | 'geen-module' | 'geen-nfc' | 'uit';

/** The UID as the backend stores it: uppercase hex without separators ("04:a2:…" → "04A2…"). */
export function normaliseerUid(uid: string): string {
  return uid.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
}

let gestart = false;

async function nfcStatus(): Promise<NfcStatus> {
  const nfc = laadNfc();
  if (!nfc) return 'geen-module';
  try {
    if (!(await nfc.NfcManager.isSupported())) return 'geen-nfc';
    if (!gestart) {
      await nfc.NfcManager.start();
      gestart = true;
    }
    // iOS has no NFC switch: isEnabled only matters on Android.
    if (Platform.OS === 'android' && !(await nfc.NfcManager.isEnabled())) return 'uit';
    return 'klaar';
  } catch {
    return 'geen-nfc';
  }
}

/**
 * Waits for one kaart and returns its UID, or null when the read was cancelled (iOS sheet closed, screen left,
 * stopLezen()). On iOS this opens the system sheet with `melding`.
 */
async function leesUid(melding: string): Promise<string | null> {
  const nfc = laadNfc();
  if (!nfc) return null;
  const { NfcManager, NfcTech } = nfc;
  try {
    // Android: NfcA (14443-3A). iOS: MIFARE tags (Ultralight, NTAG, DESFire) are read as 'mifare'.
    await NfcManager.requestTechnology(Platform.OS === 'ios' ? NfcTech.MifareIOS : NfcTech.NfcA, {
      alertMessage: melding,
    });
    const tag = await NfcManager.getTag();
    const uid = tag?.id ? normaliseerUid(tag.id) : '';
    if (Platform.OS === 'ios' && uid) await NfcManager.setAlertMessageIOS('Kaart gelezen').catch(() => {});
    return uid || null;
  } catch {
    // Cancelled, or the kaart moved away too soon.
    return null;
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}

async function stopLezen(): Promise<void> {
  await laadNfc()?.NfcManager.cancelTechnologyRequest().catch(() => {});
}

interface KaartScannerOpties {
  /** Read (Android: in the background, iOS: scan() allowed) only while true, e.g. not while a request is running. */
  actief: boolean;
  /** iOS sheet text. */
  melding?: string;
}

/**
 * Reads kaarten while the screen is focused and `actief`, and calls onUid with each UID. The next read starts once
 * the promise of onUid has finished, so a kaart isn't handled twice at the same time.
 * Returns the NFC status, `scan` (iOS: opens the sheet; Android reads by itself) and `handmatig` = the screen
 * should show a scan button (iOS).
 */
export function useKaartScanner(onUid: (uid: string) => Promise<void> | void, opties: KaartScannerOpties) {
  const { actief, melding = 'Houd de kaart tegen de bovenkant van je telefoon' } = opties;
  const [status, setStatus] = useState<NfcStatus>('laden');
  const [focus, setFocus] = useState(false);
  const onUidRef = useRef(onUid);
  onUidRef.current = onUid;

  useFocusEffect(
    useCallback(() => {
      setFocus(true);
      void nfcStatus().then(setStatus);
      return () => setFocus(false);
    }, []),
  );

  const handmatig = Platform.OS === 'ios';
  const kanLezen = status === 'klaar' && focus && actief;

  // Android: one read after another for as long as the screen may read.
  useEffect(() => {
    if (handmatig || !kanLezen) return;
    let levend = true;
    void (async () => {
      while (levend) {
        const uid = await leesUid(melding);
        if (!levend) break;
        if (uid) {
          // onUid usually turns actief off while its request runs, which ends this loop; a new one starts after.
          await onUidRef.current(uid);
          continue;
        }
        // Cancelled without a kaart (e.g. NFC turned off): wait a moment and check before reading again.
        await new Promise((klaar) => setTimeout(klaar, 400));
        if (!levend) break;
        const nu = await nfcStatus();
        if (nu !== 'klaar') {
          setStatus(nu);
          break;
        }
      }
    })();
    return () => {
      levend = false;
      void stopLezen();
    };
  }, [handmatig, kanLezen, melding]);

  const scan = async () => {
    if (!kanLezen) return;
    const uid = await leesUid(melding);
    if (uid) await onUidRef.current(uid);
  };

  /** Recheck, e.g. after the user turned NFC on. */
  const opnieuw = () => void nfcStatus().then(setStatus);

  return { status, scan, handmatig, opnieuw };
}
