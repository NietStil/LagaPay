// Tickets tab, same style as the Evenementen tab: my tickets as equal cards with a tear line (Gekocht, Geweest) and
// evenementen without a ticket as plain rows (Bekeken evenementen). "Toevoegen" (QR code or evenement code) is on top, to buy tickets.

import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';

import { DatumRij, RijSectie } from '@/components/evenement/datum-rij';
import { Button, EmptyState, ErrorBanner, ErrorState, Icon, LoadingState, Screen, kleuren } from '@/components/lagapay';
import { useApiData } from '@/hooks/use-api-data';
import { getMijnTickets } from '@/lib/api/lagapay';
import type { GekochteTickets, RecentBekeken } from '@/lib/api/types';
import { formatDatum, formatDatumBereikKort, formatEuro, formatWanneer, parseDatum } from '@/lib/format';

const start = (gekocht: GekochteTickets) => parseDatum(gekocht.evenement.start_datum).getTime();
const alleGebruikt = (gekocht: GekochteTickets) => gekocht.aantal_gebruikt === gekocht.aantal;

/** "2× Dagticket, VIP" */
const soortenTekst = (gekocht: GekochteTickets) =>
  gekocht.soorten.map((soort) => (soort.aantal > 1 ? `${soort.aantal}× ${soort.naam}` : soort.naam)).join(', ');

const naarToevoegen = () => router.push('/toevoegen');

export default function TicketsScreen() {
  const { data, error, loading, refreshing, reload, refresh } = useApiData(getMijnTickets, []);
  const leeg = data !== null && data.gekocht.length === 0 && data.recent_bekeken.length === 0;

  let inhoud: ReactNode;
  if (loading) {
    inhoud = <LoadingState />;
  } else if (!data) {
    inhoud = <ErrorState message={error ?? ''} title="Tickets laden lukt niet" onRetry={reload} />;
  } else if (leeg) {
    inhoud = (
      <EmptyState
        icon="ticket"
        title="Nog geen tickets"
        text="Tickets die je koopt verschijnen hier. Scan de QR-code van een evenement of vul de code in om een ticket te kopen."
        action={<Button title="Evenement toevoegen" icon="scan" onPress={naarToevoegen} />}
      />
    );
  } else {
    // Still to use first, then by start; what is completely used goes last.
    const geldig = data.gekocht
      .filter((g) => g.status === 'geldig')
      .sort((a, b) => Number(alleGebruikt(a)) - Number(alleGebruikt(b)) || start(a) - start(b));
    const geweest = data.gekocht.filter((g) => g.status !== 'geldig');

    inhoud = (
      <>
        {error ? <ErrorBanner message={error} /> : null}
        {geldig.length > 0 ? (
          <RijSectie titel="Gekocht">
            {geldig.map((g) => (
              <TicketKaart key={g.evenement.id} gekocht={g} />
            ))}
          </RijSectie>
        ) : null}
        {data.recent_bekeken.length > 0 ? (
          <RijSectie titel="Bekeken evenementen">
            {data.recent_bekeken.map((evenement) => (
              <RecentRij key={evenement.id} evenement={evenement} />
            ))}
          </RijSectie>
        ) : null}
        {geweest.length > 0 ? (
          <RijSectie titel="Geweest">
            {geweest.map((g) => (
              <TicketKaart key={g.evenement.id} gekocht={g} />
            ))}
          </RijSectie>
        ) : null}
      </>
    );
  }

  return (
    <Screen gap={18} onRefresh={loading ? undefined : refresh} refreshing={refreshing}>
      <View className="flex-row items-center justify-between gap-3">
        <Text accessibilityRole="header" className="text-[32px] font-bold tracking-[-0.5px] text-ocean-tekst">
          Tickets
        </Text>
        {leeg ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Evenement toevoegen: scan een QR-code of vul de code in"
            onPress={naarToevoegen}
            className="-my-1 h-11 flex-row items-center gap-2 rounded-2xl border-[1.5px] border-ocean-accent px-3.5 active:opacity-80"
          >
            <Icon name="scan" size={18} color={kleuren.accent} />
            <Text className="text-[15px] font-bold text-ocean-tekst">Toevoegen</Text>
          </Pressable>
        )}
      </View>
      {inhoud}
    </Screen>
  );
}

/**
 * My tickets of one evenement: the day on a stub, a tear line with two notches, then the name, which types and when.
 * Opens their QR codes. Grey when the evenement is gesloten.
 */
function TicketKaart({ gekocht }: { gekocht: GekochteTickets }) {
  const { evenement, status, aantal, aantal_gebruikt } = gekocht;
  const voorbij = status !== 'geldig';
  const [dag, maand] = formatDatum(evenement.start_datum).split(' ');
  const soorten = soortenTekst(gekocht);
  const gebruikt = alleGebruikt(gekocht);
  // One line, so all tickets are equally high.
  const regel = gebruikt
    ? 'gebruikt'
    : voorbij
      ? 'verlopen'
      : aantal_gebruikt > 0
        ? `${aantal_gebruikt} van ${aantal} gebruikt`
        : formatWanneer(evenement.start_datum, evenement.eind_datum);
  const dagKleur = voorbij ? 'text-ocean-zacht' : 'text-ocean-accent';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${evenement.naam}, ${formatDatumBereikKort(evenement.start_datum, evenement.eind_datum)}, ${soorten}, ${regel}. Bekijk tickets`}
      onPress={() => router.push(`/evenement/${evenement.id}/mijn-tickets`)}
      className={`min-h-[92px] flex-row overflow-hidden rounded-[18px] active:opacity-80 ${voorbij ? 'bg-ocean-vlak/50' : 'bg-ocean-vlak'}`}
    >
      <View className="w-[72px] items-center justify-center">
        <Text className={`text-[26px] font-bold leading-7 ${dagKleur}`}>{dag}</Text>
        <Text className={`text-sm font-semibold ${dagKleur}`}>{maand}</Text>
      </View>

      {/* Tear line between two notches in the page's color. RN (iOS) draws dashed borders only when all sides have the
          same width, so a dashed box is drawn of which only the left edge is visible. */}
      <View className="w-4 items-center">
        <View className="my-3 w-[2px] flex-1 overflow-hidden">
          <View className="h-full w-6 border-2 border-dashed border-ocean-lijn" />
        </View>
        <View className="absolute -top-2 h-4 w-4 rounded-full bg-ocean-bg" />
        <View className="absolute -bottom-2 h-4 w-4 rounded-full bg-ocean-bg" />
      </View>

      <View className="min-w-0 flex-1 flex-row items-center gap-3 py-3.5 pl-2.5 pr-4">
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className={`text-[17px] font-semibold ${voorbij ? 'text-ocean-zacht' : 'text-ocean-tekst'}`}>
            {evenement.naam}
          </Text>
          <Text numberOfLines={1} className={`mt-0.5 text-sm ${voorbij ? 'text-ocean-zacht' : 'text-ocean-tekst'}`}>
            {soorten}
          </Text>
          <Text numberOfLines={1} className="mt-0.5 text-sm text-ocean-zacht">
            {regel}
          </Text>
        </View>
        {voorbij || gebruikt ? null : <Icon name="chevron-right" size={22} color={kleuren.accent} />}
      </View>
    </Pressable>
  );
}

/** Evenement without a ticket: day, name, lowest price, "Koop ticket". */
function RecentRij({ evenement }: { evenement: RecentBekeken }) {
  const prijs = evenement.vanaf_prijs !== null ? `vanaf ${formatEuro(evenement.vanaf_prijs)}` : null;
  const wanneer = formatWanneer(evenement.start_datum, evenement.eind_datum);

  return (
    <DatumRij
      start={evenement.start_datum}
      titel={evenement.naam}
      sub={prijs ?? wanneer}
      dagKleur="tekst"
      accessibilityLabel={[evenement.naam, wanneer, prijs, 'Koop ticket'].filter(Boolean).join(', ')}
      onPress={() => router.push(`/evenement/${evenement.id}/tickets`)}
      rechts={
        // Looks like a button, but the whole row is the button (no <button> inside a <button> on web).
        <View className="shrink-0 rounded-xl bg-ocean-accent px-3.5 py-[9px]">
          <Text className="text-sm font-bold text-ocean-bg">Koop ticket</Text>
        </View>
      }
    />
  );
}
