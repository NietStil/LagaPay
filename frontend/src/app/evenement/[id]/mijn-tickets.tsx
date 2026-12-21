// Mijn tickets: my bought tickets of one evenement as QR codes, one per page; swipe through them.
// The QR codes are made on the phone and change every 15 seconds (lib/ticket-qr.ts): a screenshot stops working.
// A ticket that was scanned at the entrance turns grey with a "Gebruikt" tag. While the screen is open it refetches
// every few seconds, so that happens right after the scan.
// Every unused ticket can be given to one friend with "Geef aan een vriend" on its card: that makes a link for exactly
// that ticket and shares it (the link is only in the message, it can't be shown again); also a ticket I got from
// someone else can be passed on. Below the tickets: which ticket I gave to whom.
// The scan makes the holder a deelnemer. In development builds "Scan (dev)" scans a ticket without a scanner.

import { useEffect, useRef, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';

import { TicketDelenKnop } from '@/components/evenement/ticket-delen';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  ErrorState,
  Icon,
  LoadingState,
  QrCode,
  Screen,
  ScreenHeader,
  SectionLabel,
  StatusPill,
  kleuren,
} from '@/components/lagapay';
import { useApiData } from '@/hooks/use-api-data';
import { useDevModus } from '@/hooks/use-dev-modus';
import { devScanTicket, foutmelding, getMijnEvenementTickets } from '@/lib/api/lagapay';
import type { TicketQr, TicketWeggegeven } from '@/lib/api/types';
import { formatDatum, formatMunten, formatTijd } from '@/lib/format';
import { useTicketQr } from '@/lib/ticket-qr';

/** How often the tickets are refetched while the screen is open, to show a scan at the entrance. */
const VERVERS_MS = 5000;
const MAX_QR = 260;

export default function MijnTicketsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, refreshing, reload, refresh, setData } = useApiData(() => getMijnEvenementTickets(id), [id]);
  const isFocused = useIsFocused();
  const [bezigId, setBezigId] = useState<number | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const devModus = useDevModus();

  // Poll while visible. The ref always holds the latest reload (useApiData returns new functions every render).
  const herlaadRef = useRef(reload);
  useEffect(() => {
    herlaadRef.current = reload;
  });
  useEffect(() => {
    if (!isFocused) return;
    const timer = setInterval(() => herlaadRef.current(), VERVERS_MS);
    return () => clearInterval(timer);
  }, [isFocused]);

  const kop = <ScreenHeader title="Mijn tickets" subtitle={data?.evenement.naam} fallbackHref="/tickets" />;

  if (loading) {
    return (
      <Screen>
        {kop}
        <LoadingState />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen>
        {kop}
        <ErrorState message={error ?? ''} onRetry={reload} />
      </Screen>
    );
  }

  const { evenement, tickets, weggegeven, deelname } = data;

  // Development only: scans the ticket as if at the entrance (backend lagapay.is_local).
  const devScan = async (ticket: TicketQr) => {
    setBezigId(ticket.id);
    setFout(null);
    try {
      setData(await devScanTicket(id, ticket.id));
    } catch (err) {
      setFout(foutmelding(err, 'Scannen lukt niet. Probeer het opnieuw.'));
    } finally {
      setBezigId(null);
    }
  };

  // Everything handed out: nothing left to show except who took them.
  if (tickets.length === 0 && weggegeven.length === 0) {
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        {kop}
        <EmptyState
          icon="ticket"
          title="Nog geen tickets"
          text="Je hebt nog geen tickets voor dit evenement."
          action={
            evenement.open ? (
              <Button title="Tickets kopen" onPress={() => router.replace(`/evenement/${id}/tickets`)} />
            ) : undefined
          }
        />
      </Screen>
    );
  }

  return (
    <Screen
      onRefresh={refresh}
      refreshing={refreshing}
      footer={
        // Not a deelnemer yet: the tickets screen says when you can join (and has "Deelnemen").
        <Button
          title={deelname.is_deelnemer ? 'Naar het evenement' : 'Bekijk evenement'}
          variant="secondary"
          size="lg"
          onPress={() => router.push(deelname.is_deelnemer ? `/evenement/${id}` : `/evenement/${id}/tickets`)}
        />
      }
    >
      {kop}
      {fout ?? error ? <ErrorBanner message={(fout ?? error) as string} /> : null}
      {tickets.length > 0 ? (
        <TicketPager
          tickets={tickets}
          evenementNaam={evenement.naam}
          verlopen={!evenement.open}
          bezigId={bezigId}
          onDevScan={devModus ? (ticket) => void devScan(ticket) : undefined}
        />
      ) : (
        <EmptyState
          icon="ticket"
          title="Geen tickets meer bij jou"
          text="Al je tickets zijn aan vrienden gegeven. Hieronder zie je wie ze heeft."
        />
      )}
      {weggegeven.length > 0 ? <WeggegevenPaneel weggegeven={weggegeven} /> : null}
    </Screen>
  );
}

/** One ticket per page, full width; swipe between them, dots under it. Starts at the first ticket that wasn't used yet. */
function TicketPager({
  tickets,
  evenementNaam,
  verlopen,
  bezigId,
  onDevScan,
}: {
  tickets: TicketQr[];
  evenementNaam: string;
  verlopen: boolean;
  bezigId: number | null;
  onDevScan?: (ticket: TicketQr) => void;
}) {
  const [breedte, setBreedte] = useState(0);
  // Opens on the first ticket that wasn't used yet.
  const [index, setIndex] = useState(() => Math.max(0, tickets.findIndex((t) => !t.gebruikt)));
  const huidig = Math.min(index, tickets.length - 1);

  return (
    <View onLayout={(e) => setBreedte(e.nativeEvent.layout.width)} className="gap-4">
      {breedte > 0 ? (
        <FlatList
          data={tickets}
          keyExtractor={(ticket) => String(ticket.id)}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={huidig}
          getItemLayout={(_, i) => ({ length: breedte, offset: breedte * i, index: i })}
          onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / breedte))}
          scrollEventThrottle={16}
          renderItem={({ item, index: i }) => (
            <View style={{ width: breedte }}>
              <TicketKaart
                ticket={item}
                nummer={i + 1}
                totaal={tickets.length}
                evenementNaam={evenementNaam}
                verlopen={verlopen}
                breedte={breedte}
                onDevScan={onDevScan && !item.gebruikt ? () => onDevScan(item) : undefined}
                bezig={bezigId === item.id}
              />
            </View>
          )}
        />
      ) : null}

      {tickets.length > 1 ? (
        <View className="flex-row flex-wrap items-center justify-center gap-1.5 px-2" accessibilityLabel={`Ticket ${huidig + 1} van ${tickets.length}`}>
          {tickets.map((ticket, i) => (
            <View
              key={ticket.id}
              className={`h-2 rounded-full ${i === huidig ? 'w-5 bg-purple-300' : ticket.gebruikt ? 'w-2 bg-zinc-800' : 'w-2 bg-zinc-600'}`}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

interface TicketKaartProps {
  ticket: TicketQr;
  nummer: number;
  totaal: number;
  evenementNaam: string;
  verlopen: boolean;
  breedte: number;
  /** Development builds only, for tickets that weren't used yet. */
  onDevScan?: () => void;
  bezig?: boolean;
}

/**
 * Ticket naam + status and the rotating QR code (greyed out with a "Gebruikt" tag once scanned). The QR code is made
 * on the phone and changes every few seconds (lib/ticket-qr.ts), so a screenshot of it doesn't get anyone in.
 */
function TicketKaart({ ticket, nummer, totaal, evenementNaam, verlopen, breedte, onDevScan, bezig = false }: TicketKaartProps) {
  const { id: evenementId } = useLocalSearchParams<{ id: string }>();
  const { qr, over } = useTicketQr(ticket.id, ticket.qr_sleutel, ticket.qr_stap);
  // Card padding (20 × 2) and the white quiet zone around the code (12 × 2).
  const qrGrootte = Math.min(MAX_QR, breedte - 64);
  const regel = [`Ticket ${nummer} van ${totaal}`, ticket.munten ? `Incl. ${formatMunten(ticket.munten)}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      className={`items-center gap-4 rounded-3xl border p-5 ${
        ticket.gebruikt ? 'border-zinc-800 bg-[#111113]' : 'border-zinc-800 bg-zinc-900'
      }`}
    >
      <View className="w-full flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className={`text-lg font-bold ${ticket.gebruikt ? 'text-zinc-400' : 'text-zinc-50'}`}>
            {ticket.naam}
          </Text>
          <Text className="mt-0.5 text-[13px] text-zinc-400">{regel}</Text>
        </View>
        <StatusPill
          status={ticket.gebruikt ? 'inactief' : verlopen ? 'verlopen' : 'geldig'}
          label={ticket.gebruikt ? 'Gebruikt' : undefined}
        />
      </View>

      <View accessibilityLabel={ticket.gebruikt ? 'QR-code, gebruikt' : 'QR-code om te scannen bij de ingang'}>
        <View className={`rounded-2xl bg-white p-3 ${ticket.gebruikt ? 'opacity-20' : ''}`}>
          <QrCode value={qr} size={qrGrootte} />
        </View>
        {ticket.gebruikt ? (
          <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
            <View className="-rotate-12 rounded-xl border-2 border-zinc-300 bg-zinc-950/90 px-5 py-2">
              <Text className="text-xl font-extrabold uppercase tracking-[3px] text-zinc-100">Gebruikt</Text>
            </View>
          </View>
        ) : null}
      </View>

      {!ticket.gebruikt ? (
        <Text className="text-xs text-zinc-500">Vernieuwt over {over} s · screenshots werken niet bij de ingang</Text>
      ) : null}
      <Text className="text-center text-[13px] text-zinc-400">
        {ticket.gebruikt
          ? ticket.gebruikt_op
            ? `Gescand op ${formatDatum(ticket.gebruikt_op)} om ${formatTijd(ticket.gebruikt_op)}.`
            : 'Dit ticket is gescand.'
          : ticket.gekregen_van
            ? `Gekregen van ${ticket.gekregen_van}. Laat deze QR-code scannen bij de ingang${ticket.kan_delen ? ', of geef hem door aan een vriend.' : '.'}`
            : ticket.kan_delen
              ? 'Laat deze QR-code scannen bij de ingang, of geef het ticket aan een vriend.'
              : 'Laat deze QR-code scannen bij de ingang.'}
      </Text>

      {ticket.kan_delen ? (
        <TicketDelenKnop evenementId={evenementId} ticketId={ticket.id} ticketNaam={ticket.naam} evenementNaam={evenementNaam} />
      ) : null}

      {onDevScan ? (
        <Button title="Scan (dev)" icon="scan" variant="secondary" size="sm" loading={bezig} onPress={onDevScan} />
      ) : null}
    </View>
  );
}

/** Which of my tickets friends claimed, and when. */
function WeggegevenPaneel({ weggegeven }: { weggegeven: TicketWeggegeven[] }) {
  return (
    <View className="gap-3">
      <SectionLabel>Gegeven aan vrienden</SectionLabel>
      <Card radius={16} className="overflow-hidden">
        {weggegeven.map((ticket, i) => (
          <View
            key={ticket.id}
            className={`flex-row items-center justify-between gap-3 px-4 py-3 ${i < weggegeven.length - 1 ? 'border-b border-zinc-800' : ''}`}
          >
            <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
              <Icon name="check" size={16} color={kleuren.emerald300} />
              <Text numberOfLines={1} className="flex-1 text-[15px] font-semibold text-zinc-50">
                {ticket.naam} <Text className="font-normal text-zinc-400">aan</Text> {ticket.aan ?? 'een vriend'}
              </Text>
            </View>
            <Text className="text-xs text-zinc-500">
              {formatDatum(ticket.datum)} om {formatTijd(ticket.datum)}
            </Text>
          </View>
        ))}
      </Card>
    </View>
  );
}
