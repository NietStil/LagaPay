// Screen 14 — Opwaarderen (Opwaarderen.dc.html): choose how many munten to buy.
// Params: id, voor = 'persoonlijk' (default) | 'groep'. Paying happens on Mollie's page; betaald/[id].tsx waits for it.
// Development builds also get "Zonder betalen (dev)", which adds the munten straight away (backend lagapay.is_local).

import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';

import {
  Button,
  EmptyState,
  ErrorBanner,
  ErrorState,
  Icon,
  InfoNote,
  LoadingState,
  SaldoGetal,
  Screen,
  ScreenHeader,
  kleuren,
  type IconName,
  type PersoonlijkGroep,
} from '@/components/lagapay';
import { useApiData } from '@/hooks/use-api-data';
import { useDevModus } from '@/hooks/use-dev-modus';
import { devOpwaarderen, foutmelding, getEvenementOverzicht, startOpwaardering } from '@/lib/api/lagapay';
import { openBetaalpagina } from '@/lib/betaalpagina';
import { formatEuro, formatMunten } from '@/lib/format';
import { nieuweUuid } from '@/lib/uuid';

const VASTE_AANTALLEN = [5, 10, 20, 50];
const STANDAARD_AANTAL = 20;
const MIN_AANTAL = 1;
const MAX_AANTAL = 500;

export default function OpwaarderenScreen() {
  const params = useLocalSearchParams<{ id: string; voor?: string }>();
  const id = params.id;
  const voor: PersoonlijkGroep = params.voor === 'groep' ? 'groep' : 'persoonlijk';
  const terugHref: Href = voor === 'groep' ? `/evenement/${id}/groep` : `/evenement/${id}`;

  const { data, error, loading, refreshing, reload, refresh } = useApiData(() => getEvenementOverzicht(id), [id]);
  const [aantal, setAantal] = useState(STANDAARD_AANTAL);
  const [bezig, setBezig] = useState(false);
  const devModus = useDevModus();
  const [fout, setFout] = useState<string | null>(null);
  // The purchase I'm trying to start, kept when that fails so trying again can't make a second payment.
  const aankoopRef = useRef<{ sleutel: string; munten: number; voor: PersoonlijkGroep } | null>(null);

  const kop = (subtitle?: string) => (
    <ScreenHeader title="Opwaarderen" subtitle={subtitle} fallbackHref={terugHref} />
  );

  if (loading) {
    return (
      <Screen gap={18}>
        {kop()}
        <LoadingState />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen gap={18}>
        {kop()}
        <ErrorState message={error ?? ''} onRetry={reload} />
      </Screen>
    );
  }

  const { evenement, groep } = data;
  const subtitle = voor === 'groep' && groep ? `${evenement.naam} · ${groep.naam}` : evenement.naam;

  if (!evenement.open) {
    return (
      <Screen gap={18} onRefresh={refresh} refreshing={refreshing}>
        {kop(subtitle)}
        <EmptyState
          icon="lock"
          title="Opwaarderen kan niet meer"
          text="Dit evenement is gesloten, dus je kunt geen munten meer kopen."
        />
      </Screen>
    );
  }
  if (voor === 'groep' && !groep) {
    return (
      <Screen gap={18} onRefresh={refresh} refreshing={refreshing}>
        {kop(subtitle)}
        <EmptyState
          icon="user"
          title="Je zit niet in een groep"
          text="Je kunt alleen een groepssaldo opwaarderen als je in een groep van dit evenement zit."
        />
      </Screen>
    );
  }

  // Work in cents so 3 × € 1,10 doesn't become € 3,3000000000000003.
  const muntPrijsCenten = Math.round(Number(evenement.munt_prijs) * 100);
  const prijs = (n: number) => formatEuro((n * muntPrijsCenten) / 100);
  const zetAantal = (n: number) => setAantal(Math.min(MAX_AANTAL, Math.max(MIN_AANTAL, n)));

  const betaal = async () => {
    setBezig(true);
    setFout(null);
    // Another amount is another purchase, so a new key.
    if (aankoopRef.current?.munten !== aantal || aankoopRef.current.voor !== voor) {
      aankoopRef.current = { sleutel: nieuweUuid(), munten: aantal, voor };
    }
    try {
      const opwaardering = await startOpwaardering(id, aantal, voor, aankoopRef.current.sleutel);
      // Replaces this screen: "terug" from there doesn't come back to the pay button.
      router.replace(`/betaald/${opwaardering.id}`);
      if (opwaardering.checkout_url) openBetaalpagina(opwaardering.checkout_url);
    } catch (err) {
      // 422 / 502: this purchase is refused for good, so the next try is a new one. Otherwise (no internet, 503) the
      // backend may have started it already: the same key continues it.
      const status = (err as { status?: number }).status;
      if (status === 422 || status === 502) aankoopRef.current = null;
      setFout(foutmelding(err, 'Opwaarderen lukt niet. Probeer het opnieuw.'));
      setBezig(false);
    }
  };

  const devBetaal = async () => {
    setBezig(true);
    setFout(null);
    try {
      const opwaardering = await devOpwaarderen(id, aantal, voor);
      router.replace(`/betaald/${opwaardering.id}`);
    } catch (err) {
      setFout(foutmelding(err));
      setBezig(false);
    }
  };

  return (
    <Screen
      gap={18}
      onRefresh={refresh}
      refreshing={refreshing}
      footer={
        <View className="gap-3">
          <Button title={`Opwaarderen · ${prijs(aantal)}`} loading={bezig} onPress={() => void betaal()} />
          {devModus ? (
            <Button
              title="Zonder betalen (dev)"
              variant="secondary"
              loading={bezig}
              onPress={() => void devBetaal()}
              accessibilityLabel="Opwaarderen zonder betalen, alleen in ontwikkeling"
            />
          ) : null}
        </View>
      }
    >
      {kop(subtitle)}

      {fout ? <ErrorBanner message={fout} /> : null}

      <View className="flex-row items-center justify-between gap-2 rounded-[28px] bg-ocean-vlak p-5">
        <StapKnop
          icon="minus"
          label="Eén munt minder"
          disabled={aantal <= MIN_AANTAL}
          onPress={() => zetAantal(aantal - 1)}
        />
        <View
          accessible
          accessibilityLabel={formatMunten(aantal)}
          accessibilityLiveRegion="polite"
          className="min-w-0 shrink"
        >
          <SaldoGetal munten={aantal} />
        </View>
        <StapKnop
          icon="plus"
          label="Eén munt meer"
          disabled={aantal >= MAX_AANTAL}
          onPress={() => zetAantal(aantal + 1)}
        />
      </View>

      <View className="flex-row gap-2.5">
        {VASTE_AANTALLEN.map((n) => {
          const gekozen = n === aantal;
          return (
            <Pressable
              key={n}
              onPress={() => zetAantal(n)}
              accessibilityRole="button"
              accessibilityLabel={`${n} munten, ${prijs(n)}`}
              accessibilityState={{ selected: gekozen }}
              className={`min-h-[68px] min-w-0 flex-1 items-center justify-center rounded-[18px] border-[1.5px] bg-ocean-vlak ${
                gekozen ? 'border-ocean-accent' : 'border-ocean-vlak active:opacity-80'
              }`}
            >
              <Text className="text-xl font-bold text-ocean-tekst">{n}</Text>
              <Text numberOfLines={1} className="text-sm text-ocean-zacht">
                {prijs(n)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <InfoNote icon="info">
        Je betaalt veilig via Mollie. De munten staan op je saldo zodra je betaling binnen is.
      </InfoNote>
    </Screen>
  );
}

interface StapKnopProps {
  icon: IconName;
  label: string;
  disabled: boolean;
  onPress: () => void;
}

/** 48x48 minus/plus button of the custom amount stepper. */
function StapKnop({ icon, label, disabled, onPress }: StapKnopProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      className={`h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-[1.5px] border-ocean-rand ${
        disabled ? 'opacity-40' : 'active:opacity-70'
      }`}
    >
      <Icon name={icon} size={22} color={kleuren.tekst} />
    </Pressable>
  );
}
