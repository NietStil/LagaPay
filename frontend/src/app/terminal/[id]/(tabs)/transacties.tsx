// Bar terminal — Transacties (app-design/terminal/Transacties.dc.html): the sales of this evenement, newest first.
// A row opens to show its products and "Terugbetalen", which pays the whole order back after a confirmation.

import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { EmptyState, ErrorState, Icon, LoadingState, Screen, TabTitle, kleuren } from '@/components/lagapay';
import { AantalLabel } from '@/components/terminal/aantal-label';
import { useTerminalId } from '@/components/terminal/winkelwagen';
import { useApiData } from '@/hooks/use-api-data';
import { betaalTerug, foutmelding, getTerminalTransacties } from '@/lib/api/lagapay';
import type { TerminalVerkoop } from '@/lib/api/types';
import { dagSleutel, formatDagTijd, formatMunten, formatTijd } from '@/lib/format';
import { bevestig, meld } from '@/lib/melding';

export default function TerminalTransactiesScreen() {
  const id = useTerminalId();
  const { data, error, loading, refreshing, reload, refresh, setData } = useApiData(() => getTerminalTransacties(id), [id]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [bezigId, setBezigId] = useState<number | null>(null);

  const terugbetalen = async (verkoop: TerminalVerkoop) => {
    if (bezigId !== null) return;
    const wie = verkoop.groep ? `de groep ${verkoop.groep.naam}` : verkoop.naam;
    const akkoord = await bevestig('Bestelling terugbetalen?', `${formatMunten(verkoop.totaal)} terug naar ${wie}.`, {
      bevestigLabel: 'Terugbetalen',
      destructief: true,
    });
    if (!akkoord) return;

    setBezigId(verkoop.id);
    // Keeps this row open: the first one is only open until another is chosen.
    setOpenId(verkoop.id);
    try {
      const terugbetaald = await betaalTerug(id, verkoop.id);
      if (data) setData(data.map((v) => (v.id === terugbetaald.id ? terugbetaald : v)));
    } catch (err) {
      // e.g. 409 already paid back by another terminal, or no internet. Without an answer it may have worked after all:
      // the new list shows it, and trying again can't pay it back twice.
      meld('Terugbetalen niet gelukt', foutmelding(err));
      reload();
    } finally {
      setBezigId(null);
    }
  };

  let inhoud;
  if (!data) {
    inhoud = loading ? <LoadingState /> : <ErrorState message={error ?? ''} onRetry={reload} />;
  } else if (data.length === 0) {
    inhoud = <EmptyState icon="info" title="Nog geen transacties" text="Afgerekende bestellingen komen hier te staan." />;
  } else {
    // The design's first row is open; afterwards one row at a time.
    const open = openId ?? data[0].id;
    inhoud = (
      <View className="overflow-hidden rounded-[18px] bg-ocean-vlak">
        {data.map((verkoop, i) => (
          <VerkoopRij
            key={verkoop.id}
            verkoop={verkoop}
            eerste={i === 0}
            open={verkoop.id === open}
            bezig={bezigId === verkoop.id}
            onTerugbetalen={() => void terugbetalen(verkoop)}
            onToggle={() => setOpenId(verkoop.id === open ? -1 : verkoop.id)}
          />
        ))}
      </View>
    );
  }

  return (
    <Screen gap={18} onRefresh={data ? refresh : undefined} refreshing={refreshing}>
      <TabTitle>Transacties</TabTitle>
      {inhoud}
    </Screen>
  );
}

interface VerkoopRijProps {
  verkoop: TerminalVerkoop;
  eerste: boolean;
  open: boolean;
  bezig: boolean;
  onTerugbetalen: () => void;
  onToggle: () => void;
}

function VerkoopRij({ verkoop, eerste, open, bezig, onTerugbetalen, onToggle }: VerkoopRijProps) {
  // Today only the time, like the design; older sales also get the day.
  const wanneer = (datum: string) =>
    dagSleutel(datum) === dagSleutel(new Date().toISOString()) ? formatTijd(datum) : formatDagTijd(datum);
  const tijd = wanneer(verkoop.datum);
  const terug = verkoop.terugbetaald_op;

  return (
    <View className={eerste ? '' : 'border-t border-ocean-lijn'}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${verkoop.naam}, ${tijd}, ${formatMunten(verkoop.totaal)}${terug ? ', terugbetaald' : ''}`}
        className="min-h-[58px] flex-row items-center gap-3 py-2 pl-4 pr-3.5 active:opacity-70"
      >
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[17px] font-semibold text-ocean-tekst">
            {verkoop.naam}
          </Text>
          <Text numberOfLines={1} className="text-sm text-ocean-zacht">
            {verkoop.groep ? `${tijd} · ${verkoop.groep.naam}` : tijd}
          </Text>
        </View>
        <View className="items-end">
          <Text className={`text-[17px] font-bold ${terug ? 'text-ocean-zacht line-through' : 'text-ocean-tekst'}`}>
            {formatMunten(verkoop.totaal)}
          </Text>
          {terug ? <Text className="text-sm font-semibold text-rose-300">Terugbetaald</Text> : null}
        </View>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron-right" size={18} color={kleuren.zacht} strokeWidth={2.4} />
        </View>
      </Pressable>

      {open ? (
        <View className="px-4 pb-3.5">
          {verkoop.producten.map((regel, i) => (
            <View key={i} className="min-h-11 flex-row items-center gap-3 border-t border-ocean-lijn">
              <AantalLabel aantal={regel.aantal} />
              <Text numberOfLines={1} className="min-w-0 flex-1 text-[15px] font-semibold text-ocean-tekst">
                {regel.naam}
              </Text>
              {regel.prijs !== null ? (
                <Text className="text-[15px] font-bold text-ocean-tekst">{formatMunten(regel.prijs * regel.aantal)}</Text>
              ) : null}
            </View>
          ))}
          {terug ? (
            <Text className="border-t border-ocean-lijn pt-3 text-center text-[15px] text-ocean-zacht">
              {`Terugbetaald · ${wanneer(terug)}`}
            </Text>
          ) : (
            <Pressable
              onPress={onTerugbetalen}
              disabled={bezig}
              accessibilityRole="button"
              accessibilityState={{ disabled: bezig, busy: bezig }}
              className={`mt-2 min-h-[54px] items-center justify-center rounded-2xl border-[1.5px] border-rose-300/50 active:opacity-70 ${bezig ? 'opacity-50' : ''}`}
            >
              <Text className="text-[17px] font-bold text-rose-300">
                {bezig ? 'Terugbetalen…' : `Terugbetalen · ${formatMunten(verkoop.totaal)}`}
              </Text>
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}
