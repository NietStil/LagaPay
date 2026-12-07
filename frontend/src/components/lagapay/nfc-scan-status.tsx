import { ActivityIndicator, Text, View } from 'react-native';

import type { NfcStatus } from '@/lib/nfc';

import { Button } from './button';
import { kleuren } from './kleuren';

export interface NfcScanStatusProps {
  status: NfcStatus;
  /** A scanned kaart is being handled (request running). */
  bezig: boolean;
  /** Shown with the spinner while bezig. */
  bezigTekst?: string;
  /** iOS: reading starts with a button (system sheet). */
  handmatig: boolean;
  onScan: () => void;
  onOpnieuw: () => void;
}

/**
 * Under the scan rings (Kaart koppelen, terminal Afrekenen): what the NFC reader (useKaartScanner in lib/nfc.ts) is
 * doing, or why it can't read; on iOS the "Scan kaart" button that opens the system sheet.
 */
export function NfcScanStatus({ status, bezig, bezigTekst = 'Kaart koppelen…', handmatig, onScan, onOpnieuw }: NfcScanStatusProps) {
  if (bezig) {
    return (
      <View className="mt-4 flex-row items-center gap-2">
        <ActivityIndicator size="small" color={kleuren.purple300} />
        <Text className="text-[13px] text-zinc-400">{bezigTekst}</Text>
      </View>
    );
  }

  const melding: Record<Exclude<NfcStatus, 'klaar' | 'laden'>, string> = {
    'geen-module': 'Kaarten scannen kan niet in deze versie van de app (Expo Go of web).',
    'geen-nfc': 'Deze telefoon heeft geen NFC.',
    uit: 'NFC staat uit. Zet NFC aan in je instellingen.',
  };

  if (status === 'laden') return null;

  if (status !== 'klaar') {
    return (
      <View className="mt-4 items-center gap-3 px-6">
        <Text className="text-center text-[13px] text-zinc-400">{melding[status]}</Text>
        {status === 'uit' ? (
          <Button title="Opnieuw proberen" variant="secondary" size="sm" onPress={onOpnieuw} />
        ) : null}
      </View>
    );
  }

  return handmatig ? (
    <View className="mt-5">
      <Button title="Scan kaart" icon="nfc" size="sm" onPress={onScan} />
    </View>
  ) : null;
}
