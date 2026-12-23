// Screens 5 + 7: evenement Persoonlijk (Overzicht.dc.html when open, OverzichtGesloten.dc.html when gesloten).
// The evenement opens here; when I switched to the Groep page last time (betaalbron), it moves on to Groep.

import { useEffect } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { GereserveerdNotitie, MuntenDelenKnop } from '@/components/evenement/munten-delen';
import { EvenementKop, GeenTerugstortNotitie, KaartRij, TerugstortKnop } from '@/components/evenement/onderdelen';
import {
  ErrorBanner,
  ErrorState,
  HeroButton,
  HeroCard,
  LoadingState,
  Screen,
  SectionLabel,
  Timeline,
  startTab,
  wisselEvenementTab,
} from '@/components/lagapay';
import { useApiData } from '@/hooks/use-api-data';
import { getEvenementOverzicht } from '@/lib/api/lagapay';
import type { Transactie } from '@/lib/api/types';
import { formatDagTijd, parseDatum } from '@/lib/format';

const dagTijdMeta = (t: Transactie) => formatDagTijd(t.datum);

export default function EvenementOverzichtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, refreshing, reload, refresh } = useApiData(() => getEvenementOverzicht(id), [id]);
  const naarGroep = data !== null && startTab(id, data.betaalbron) === 'groep';

  useEffect(() => {
    if (naarGroep) wisselEvenementTab(id, 'overzicht', 'groep');
  }, [naarGroep, id]);

  // Reload when my shared munten stop being reserved (the last active link expires), so the red notice goes away.
  const reserveringTot = data?.gereserveerd?.tot;
  useEffect(() => {
    if (!reserveringTot) return;
    const wacht = Math.max(0, parseDatum(reserveringTot).getTime() - Date.now()) + 1000;
    const timer = setTimeout(reload, wacht);
    return () => clearTimeout(timer);
  }, [reserveringTot, reload]);

  if (!data || naarGroep) {
    return (
      <Screen>
        <EvenementKop evenementId={id} actief="persoonlijk" />
        {loading || naarGroep ? <LoadingState /> : <ErrorState message={error ?? ''} onRetry={reload} />}
      </Screen>
    );
  }

  const { evenement, saldo, activiteit, kaart, gereserveerd } = data;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <EvenementKop evenementId={id} evenement={evenement} actief="persoonlijk" />
      {error ? <ErrorBanner message={error} /> : null}

      {evenement.open ? (
        <HeroCard munten={saldo}>
          <View className="flex-row gap-2.5">
            <HeroButton
              title="Opwaarderen"
              onPress={() => router.push(`/evenement/${id}/opwaarderen?voor=persoonlijk`)}
              className="flex-[3]"
            />
            <MuntenDelenKnop
              evenementId={id}
              evenementNaam={evenement.naam}
              beschikbaar={saldo - (gereserveerd?.munten ?? 0)}
              onGedeeld={reload}
            />
          </View>
        </HeroCard>
      ) : (
        <HeroCard munten={saldo}>
          {!evenement.munten_terugstorten ? (
            <GeenTerugstortNotitie />
          ) : saldo > 0 ? (
            <TerugstortKnop title="Munten terugstorten" notitie="Alle munten gaan terug naar je bankkaart." />
          ) : null}
        </HeroCard>
      )}

      {evenement.open && gereserveerd ? <GereserveerdNotitie munten={gereserveerd.munten} tot={gereserveerd.tot} /> : null}

      {evenement.open ? <KaartRij evenementId={id} kaart={kaart} actief="persoonlijk" /> : null}

      <View className="mt-1">
        <SectionLabel
          spacing={14}
          action={
            activiteit.length > 0
              ? { label: 'Alles bekijken', onPress: () => router.push(`/evenement/${id}/transacties`) }
              : undefined
          }
        >
          Activiteit
        </SectionLabel>
        <Timeline
          items={activiteit}
          meta={evenement.open ? undefined : dagTijdMeta}
          emptyText="Nog geen activiteit bij dit evenement."
        />
      </View>
    </Screen>
  );
}
