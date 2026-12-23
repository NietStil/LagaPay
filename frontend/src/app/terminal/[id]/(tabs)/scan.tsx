// Bar terminal — Scan (app-design/terminal/Scan.dc.html): scans ticket QR codes of this evenement at the entrance
// (same as POST /tickets/scan, allowed for an actieve terminal). Only ticket codes are sent; any other QR code
// (an evenement or terminal link, ...) gets a message instead. The result is shown under the camera.

import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { ErrorBanner, Icon, QrScanner, Screen, TabTitle, kleuren } from '@/components/lagapay';
import { useTerminalId } from '@/components/terminal/winkelwagen';
import { foutmelding, scanTicketBijTerminal } from '@/lib/api/lagapay';
import type { GescandTicket } from '@/lib/api/types';
import { parseLagaPayLink, ticketCodeUit } from '@/lib/links';

export default function TerminalScanScreen() {
  const id = useTerminalId();
  const [bezig, setBezig] = useState(false);
  const [gescand, setGescand] = useState<GescandTicket | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const bezigRef = useRef(false);

  const scan = async (data: string) => {
    if (bezigRef.current) return;

    const code = ticketCodeUit(data);
    if (!code) {
      setGescand(null);
      setFout(
        parseLagaPayLink(data)
          ? 'Dit is geen ticket maar een LagaPay-link. Scan de QR-code op het ticket van de bezoeker.'
          : 'Deze QR-code is geen LagaPay-ticket.',
      );
      return;
    }

    bezigRef.current = true;
    setBezig(true);
    setFout(null);
    setGescand(null);
    try {
      setGescand(await scanTicketBijTerminal(id, code));
    } catch (err: any) {
      // 409 already used / 422 other evenement also return the ticket.
      const ticket: GescandTicket | undefined = err?.response?.data?.ticket;
      setFout(ticket ? `${foutmelding(err)} (${ticket.naam} van ${ticket.eigenaar})` : foutmelding(err));
    } finally {
      bezigRef.current = false;
      setBezig(false);
    }
  };

  return (
    <Screen scroll={false} gap={16}>
      <TabTitle>Scannen</TabTitle>

      <View className="flex-1 items-center justify-center overflow-hidden rounded-[28px] bg-ocean-vlak">
        <QrScanner
          onScan={(data) => void scan(data)}
          bezig={bezig}
          bezigLabel="Ticket controleren…"
          waarom="De terminal gebruikt de camera om tickets bij de ingang te scannen."
          geenCameraTekst="Dit toestel heeft geen camera. Scan tickets met een telefoon."
        />
      </View>

      {fout ? (
        <ErrorBanner message={fout} />
      ) : gescand ? (
        <View className="flex-row items-center gap-3.5 rounded-[18px] bg-ocean-vlak p-4">
          <View className="h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ocean-accent">
            <Icon name="check" size={22} color={kleuren.bg} strokeWidth={3} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="text-[17px] font-bold text-ocean-accent">Ticket geldig</Text>
            <Text className="text-sm text-ocean-tekst">{`${gescand.naam} · ${gescand.eigenaar}`}</Text>
          </View>
        </View>
      ) : (
        <View className="items-center">
          <Text className="text-[17px] font-bold text-ocean-tekst">Richt de camera op een QR-code</Text>
          <Text className="mt-1 text-sm text-ocean-zacht">De code wordt automatisch herkend.</Text>
        </View>
      )}
    </Screen>
  );
}
