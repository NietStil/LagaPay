// Evenementen tab, Ocean teal: the evenement I opened last as a big card with my saldo, the others as small rows
// (Nu open, Binnenkort, Geweest). Which one is big: lib/start-kaart.ts. "Evenement toevoegen" is on the Tickets tab.

import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';

import { DatumRij, RijSectie } from '@/components/evenement/datum-rij';
import { ErrorBanner, ErrorState, InfoNote, LoadingState, Screen, startTab } from '@/components/lagapay';
import { MuntStapel } from '@/components/lagapay/munt-stapel';
import { useAuth } from '@/context/auth-context';
import { useApiData } from '@/hooks/use-api-data';
import { getEvenementen } from '@/lib/api/lagapay';
import type { EvenementSamenvatting } from '@/lib/api/types';
import { formatDatumBereik, formatMunten, formatOverDagen, formatWanneer, parseDatum } from '@/lib/format';
import { leesGeopend } from '@/lib/laatst-geopend';
import { nietBeschikbaar } from '@/lib/melding';
import { kiesGroot } from '@/lib/start-kaart';

const tijd = (datum: string) => parseDatum(datum).getTime();

export default function EvenementenScreen() {
  const gebruikerId = useAuth().user?.id;
  const { data, error, loading, refreshing, reload, refresh } = useApiData(async () => {
    const [evenementen, geopend] = await Promise.all([
      getEvenementen(),
      gebruikerId ? leesGeopend(gebruikerId) : Promise.resolve([]),
    ]);
    return { evenementen, geopend };
  }, [gebruikerId]);

  let inhoud: ReactNode;
  if (loading) {
    inhoud = <LoadingState />;
  } else if (!data) {
    inhoud = <ErrorState message={error ?? ''} title="Evenementen laden lukt niet" onRetry={reload} />;
  } else if (data.evenementen.length === 0) {
    inhoud = (
      <InfoNote icon="ticket">Nog geen evenementen. Laat je ticket scannen bij de ingang om toegang te krijgen tot een evenement.</InfoNote>
    );
  } else {
    const nu = Date.now();
    const groot = kiesGroot(data.evenementen, data.geopend, nu, tijd);
    const overige = data.evenementen.filter((e) => e.id !== groot?.id);
    const loopt = overige.filter((e) => e.open && tijd(e.start_datum) <= nu);
    const straks = overige
      .filter((e) => e.open && tijd(e.start_datum) > nu)
      .sort((a, b) => tijd(a.start_datum) - tijd(b.start_datum));
    const geweest = overige.filter((e) => !e.open).sort((a, b) => tijd(b.eind_datum) - tijd(a.eind_datum));

    inhoud = (
      <>
        {error ? <ErrorBanner message={error} /> : null}
        {groot ? <GroteKaart evenement={groot} /> : null}
        <Sectie titel="Nu open" evenementen={loopt} />
        <Sectie titel="Binnenkort" evenementen={straks} />
        <Sectie titel="Geweest" evenementen={geweest} />
      </>
    );
  }

  return (
    <Screen gap={18} onRefresh={loading ? undefined : refresh} refreshing={refreshing}>
      <Text accessibilityRole="header" className="text-[32px] font-bold tracking-[-0.5px] text-ocean-tekst">
        Evenementen
      </Text>
      {inhoud}
    </Screen>
  );
}

/** The rekening I pay from in this evenement (the Persoonlijk|Groep side I last switched to) and its saldo. */
function rekening({ id, saldo, groep, betaalbron }: EvenementSamenvatting) {
  const opGroep = groep !== null && startTab(id, betaalbron) === 'groep';
  return opGroep ? { groepNaam: groep.naam, saldo: groep.saldo } : { groepNaam: null, saldo };
}

const openEvenement = (id: number) => router.push(`/evenement/${id}`);

/** Name, the saldo I pay from next to a stack of coins (in a groep: also which rekening that is), and two actions: Opwaarderen (open) or Munten terugstorten (gesloten), and Openen. */
function GroteKaart({ evenement }: { evenement: EvenementSamenvatting }) {
  const { id, open, groep, start_datum, eind_datum } = evenement;
  const { groepNaam, saldo } = rekening(evenement);
  const rekeningNaam = groepNaam ? `Groepsrekening · ${groepNaam}` : 'Persoonlijke rekening';
  const status = open ? formatWanneer(start_datum, eind_datum) : 'gesloten';

  return (
    <View className="items-center gap-4 rounded-[28px] bg-ocean-vlak p-5">
      <View className="flex-row items-baseline justify-between gap-3 self-stretch">
        <Text numberOfLines={1} className="shrink text-2xl font-bold text-ocean-tekst">
          {evenement.naam}
        </Text>
        <Text className="shrink-0 text-sm text-ocean-zacht">{status}</Text>
      </View>

      <View
        accessible
        accessibilityLabel={`${groep ? rekeningNaam : 'Saldo'}: ${formatMunten(saldo)}`}
        className="self-stretch py-1"
      >
        {groep ? (
          <Text numberOfLines={1} className="text-[15px] font-semibold text-ocean-zacht">
            {rekeningNaam}
          </Text>
        ) : null}
        <View className="flex-row items-center gap-4">
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            className="min-w-0 shrink text-[80px] font-bold leading-[88px] tracking-[-2px] text-ocean-tekst"
          >
            {saldo}
          </Text>
          <MuntStapel />
        </View>
      </View>

      <View className="flex-row gap-2.5 self-stretch">
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            open ? router.push(`/evenement/${id}/opwaarderen?voor=${groepNaam ? 'groep' : 'persoonlijk'}`) : nietBeschikbaar('Munten terugstorten')
          }
          className="min-h-[54px] flex-1 items-center justify-center rounded-2xl bg-ocean-tekst px-2 active:opacity-80"
        >
          <Text className="text-center text-[17px] font-bold text-ocean-bg">
            {open ? 'Opwaarderen' : 'Munten terugstorten'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${evenement.naam} openen`}
          onPress={() => openEvenement(id)}
          className="min-h-[54px] flex-1 items-center justify-center rounded-2xl border-[1.5px] border-ocean-accent px-2 active:opacity-80"
        >
          <Text className="text-[17px] font-bold text-ocean-tekst">Openen</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Sectie({ titel, evenementen }: { titel: string; evenementen: EvenementSamenvatting[] }) {
  if (evenementen.length === 0) return null;

  return (
    <RijSectie titel={titel}>
      {evenementen.map((evenement) => (
        <KleineKaart key={evenement.id} evenement={evenement} />
      ))}
    </RijSectie>
  );
}

/** Start day, name, when and the saldo I pay from (with the groep's name when that is my groep). Gesloten ones are dimmed. */
function KleineKaart({ evenement }: { evenement: EvenementSamenvatting }) {
  const { open, start_datum, eind_datum } = evenement;
  const bereik = formatDatumBereik(start_datum, eind_datum);
  const { groepNaam, saldo: munten } = rekening(evenement);
  const saldo = formatMunten(munten);

  return (
    <DatumRij
      start={start_datum}
      titel={evenement.naam}
      sub={!open ? 'gesloten' : tijd(start_datum) > Date.now() ? formatOverDagen(start_datum) : bereik}
      gedimd={!open}
      accessibilityLabel={`${evenement.naam}, ${bereik}, ${groepNaam ? `groep ${groepNaam}, ` : ''}${saldo}${open ? '' : ', gesloten'}`}
      onPress={() => openEvenement(evenement.id)}
      rechts={
        <View className="max-w-[45%] items-end">
          <Text className={`text-[15px] font-semibold ${open ? 'text-ocean-tekst' : 'text-ocean-zacht'}`}>{saldo}</Text>
          {groepNaam ? (
            <Text numberOfLines={1} className="text-sm text-ocean-zacht">
              {groepNaam}
            </Text>
          ) : null}
        </View>
      }
    />
  );
}
