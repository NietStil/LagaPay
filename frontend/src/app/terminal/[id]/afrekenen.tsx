// Bar terminal — Afrekenen: the same scan screen as Kaart koppelen (pulsing rings), with the bestelling and total.
// The munten are taken from the wallet of the scanned kaart (its slot in this evenement: persoonlijk or groep).
// The kaart is read by its NFC UID only (lib/nfc.ts): Android reads while this screen is open, iOS with the
// "Scan kaart" button. Development builds also get "Scan polsband (dev)", which books the sale on the logged-in
// account (its selected Persoonlijk or Groep wallet) when its saldo is enough (backend lagapay.is_local); it
// books nothing when that account isn't a deelnemer of this evenement.
// After paying the rings turn into a teal circle with a check ("Betaald"). Tapping it, or waiting BETAALD_MS,
// returns to the producten. A payment that fails gets the same in red with a cross ("Niet betaald") and the reason;
// after that (MISLUKT_MS) the terminal waits for a kaart again, with the same bestelling.

import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import {
  Button,
  Card,
  EmptyState,
  Icon,
  NfcScanStatus,
  ScanRingen,
  Screen,
  ScreenHeader,
  goBack,
  kleuren,
} from '@/components/lagapay';
import { AantalLabel } from '@/components/terminal/aantal-label';
import { useWinkelwagen, type Bestelregel, useTerminalId } from '@/components/terminal/winkelwagen';
import { useDevModus } from '@/hooks/use-dev-modus';
import { afrekenen, devAfrekenen, foutmelding } from '@/lib/api/lagapay';
import type { AfrekenResultaat } from '@/lib/api/types';

/** How long "Betaald" stays before the terminal returns to the producten. */
const BETAALD_MS = 2500;
/** How long "Niet betaald" stays: a bit longer, there is a reason to read. */
const MISLUKT_MS = 4000;
import { formatMunten } from '@/lib/format';
import { useKaartScanner } from '@/lib/nfc';

export default function AfrekenenScreen() {
  const id = useTerminalId();
  const terug = `/terminal/${id}` as const;
  const { regels, totaal, leeg } = useWinkelwagen();
  const devModus = useDevModus();

  const [bezig, setBezig] = useState(false);
  const [mislukt, setMislukt] = useState<{ titel: string; tekst: string } | null>(null);
  // Kept after paying, since the bestelling is emptied then.
  const [betaald, setBetaald] = useState<{ resultaat: AfrekenResultaat; regels: Bestelregel[] } | null>(null);

  const bestelling = () => regels.map((r) => ({ id: r.product.id, aantal: r.aantal }));

  const gescand = async (uid: string) => {
    if (bezig) return;
    setBezig(true);
    try {
      const resultaat = await afrekenen(id, uid, bestelling());
      setBetaald({ resultaat, regels });
      leeg();
    } catch (err) {
      // e.g. 404 kaart onbekend / niet gekoppeld, 403 gedeactiveerd, 422 te weinig saldo.
      setMislukt(waaromMislukt(err));
    } finally {
      setBezig(false);
    }
  };

  const scanner = useKaartScanner(gescand, {
    actief: !betaald && !mislukt && regels.length > 0 && !bezig,
    melding: 'Houd de kaart tegen de bovenkant van dit toestel',
  });

  const kop = <ScreenHeader title="Afrekenen" backLabel="Wijzigen" fallbackHref={terug} />;

  if (betaald) {
    const { transactie } = betaald.resultaat;
    return (
      <Screen gap={20}>
        {kop}
        <BestellingOverzicht regels={betaald.regels} totaal={transactie.totaal} />
        <Uitslag
          gelukt
          titel="Betaald"
          tekst={`${formatMunten(transactie.totaal)} afgeschreven · ${transactie.naam}${
            transactie.groep ? ` (${transactie.groep.naam})` : ''
          }`}
          onKlaar={() => goBack(terug)}
        />
      </Screen>
    );
  }

  if (mislukt) {
    return (
      <Screen gap={20}>
        {kop}
        <BestellingOverzicht regels={regels} totaal={totaal} />
        <Uitslag gelukt={false} titel={mislukt.titel} tekst={mislukt.tekst} onKlaar={() => setMislukt(null)} />
      </Screen>
    );
  }

  if (regels.length === 0) {
    return (
      <Screen gap={20}>
        {kop}
        <EmptyState
          icon="info"
          title="Geen producten geselecteerd"
          text="Tik eerst op de producten van de bestelling."
          action={<Button title="Naar producten" variant="secondary" onPress={() => goBack(terug)} />}
        />
      </Screen>
    );
  }

  const devScan = async () => {
    if (bezig) return;
    setBezig(true);
    try {
      const resultaat = await devAfrekenen(id, bestelling());
      setBetaald({ resultaat, regels });
      leeg();
    } catch (err) {
      // e.g. 403 evenement gesloten, or I'm not a deelnemer of this evenement.
      setMislukt(waaromMislukt(err));
    } finally {
      setBezig(false);
    }
  };

  return (
    <Screen gap={20}>
      {kop}
      <BestellingOverzicht regels={regels} totaal={totaal} />

      <View className="items-center py-2">
        <ScanRingen label="Wachten op een kaart of telefoon" />
        <Text className="mt-6 text-center text-2xl font-bold tracking-[-0.3px] text-ocean-tekst">
          Houd kaart of telefoon tegen dit toestel
        </Text>
        <Text className="mt-1.5 text-[15px] text-ocean-zacht">Wachten op betaling…</Text>
        <NfcScanStatus
          status={scanner.status}
          bezig={bezig}
          bezigTekst="Betaling verwerken…"
          handmatig={scanner.handmatig}
          onScan={() => void scanner.scan()}
          onOpnieuw={scanner.opnieuw}
        />
      </View>

      {devModus ? (
        <Button
          title="Scan polsband (dev)"
          variant="secondary"
          icon="nfc"
          onPress={() => void devScan()}
          loading={bezig}
          accessibilityLabel="Scan polsband, alleen in ontwikkeling"
        />
      ) : null}
    </Screen>
  );
}

/** What the red circle says. Without an answer (no internet) the payment may have gone through, so don't call it failed. */
function waaromMislukt(err: unknown): { titel: string; tekst: string } {
  if ((err as { response?: unknown }).response === undefined) {
    return { titel: 'Geen antwoord', tekst: 'Kijk eerst bij Transacties of er al betaald is.' };
  }
  return { titel: 'Niet betaald', tekst: foutmelding(err) };
}

interface UitslagProps {
  gelukt: boolean;
  titel: string;
  tekst: string;
  onKlaar: () => void;
}

/**
 * Takes the place of the rings after a payment: a circle (same 260px as ScanRingen) that fades in, teal with a check
 * or red with a cross, with `titel` and `tekst`. Tapping it, or waiting, calls onKlaar (once).
 */
function Uitslag({ gelukt, titel, tekst, onKlaar }: UitslagProps) {
  const klaarRef = useRef(false);
  const onKlaarRef = useRef(onKlaar);

  useEffect(() => {
    onKlaarRef.current = onKlaar;
  });

  const klaar = () => {
    // The timer and a tap must not both go back (that would leave the terminal).
    if (klaarRef.current) return;
    klaarRef.current = true;
    onKlaarRef.current();
  };

  useEffect(() => {
    const timer = setTimeout(klaar, gelukt ? BETAALD_MS : MISLUKT_MS);
    return () => clearTimeout(timer);
    // Runs once, when the uitslag appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Pressable
      onPress={klaar}
      accessibilityRole="button"
      accessibilityLabel={`${titel}, ${tekst} ${gelukt ? 'Tik om terug te gaan naar de producten.' : 'Tik om opnieuw te scannen.'}`}
      accessibilityLiveRegion="assertive"
      className="items-center py-2 active:opacity-80"
    >
      <View className="h-[260px] w-[260px] items-center justify-center">
        {/* A calm fade in (Reanimated; core Animated crashed here on Android). */}
        <Animated.View
          entering={FadeIn.duration(250)}
          style={{
            width: 220,
            height: 220,
            borderRadius: 110,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: gelukt ? kleuren.accent : kleuren.rood,
          }}
        >
          <Icon name={gelukt ? 'check' : 'x'} size={120} color={gelukt ? kleuren.bg : kleuren.tekst} strokeWidth={3} />
        </Animated.View>
      </View>
      <Animated.View entering={FadeIn.duration(250)} style={{ alignItems: 'center' }}>
        <Text
          className={`mt-6 text-center text-[28px] font-bold tracking-[-0.5px] ${gelukt ? 'text-ocean-accent' : 'text-rose-300'}`}
        >
          {titel}
        </Text>
        <Text numberOfLines={gelukt ? 2 : undefined} className="mt-1.5 text-center text-[15px] text-ocean-tekst">
          {tekst}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** "Bestelling": the lines (aantal × naam, subtotal) and the big total. */
function BestellingOverzicht({ regels, totaal }: { regels: Bestelregel[]; totaal: number }) {
  return (
    <Card className="gap-2.5 p-5">
      <Text className="text-[15px] font-semibold text-ocean-zacht">Bestelling</Text>
      {regels.map(({ product, aantal }) => (
        <View key={product.id} className="flex-row items-center gap-3">
          <AantalLabel aantal={aantal} />
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[17px] font-semibold text-ocean-tekst">
            {product.naam}
          </Text>
          <Text className="text-[17px] font-bold text-ocean-tekst">{product.prijs * aantal}</Text>
        </View>
      ))}
      <View className="mt-1.5 flex-row items-baseline justify-between border-t border-ocean-lijn pt-3.5">
        <Text className="text-[15px] text-ocean-zacht">Totaal</Text>
        <Text className="text-[40px] font-bold tracking-[-1px] text-ocean-tekst">{formatMunten(totaal)}</Text>
      </View>
    </Card>
  );
}
