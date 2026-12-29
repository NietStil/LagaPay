// "Betaling verwerken": from the moment the checkout opens until the payment is finished. Also the deep link
// https://lagapay.nl/betaald/{id} or lagapay://betaald/{id} that Mollie's checkout ends on.
// That link says nothing about whether I paid. The backend knows: this screen keeps asking it until the payment is
// finished. Leaving is fine, the munten are added anyway.

import { useEffect, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';
import { router, useIsFocused, useLocalSearchParams, type Href } from 'expo-router';

import { Button, ErrorState, IconBox, LoadingState, SaldoGetal, Screen, ScreenHeader } from '@/components/lagapay';
import { useAuth } from '@/context/auth-context';
import { foutmelding, getOpwaardering } from '@/lib/api/lagapay';
import type { Opwaardering, OpwaarderingStatus } from '@/lib/api/types';
import { openBetaalpagina, sluitBetaalpagina } from '@/lib/betaalpagina';
import { formatEuro, formatMunten } from '@/lib/format';

const isKlaar = (status: OpwaarderingStatus) => status !== 'open' && status !== 'pending';

const MISLUKT: Record<'failed' | 'canceled' | 'expired', string> = {
  failed: 'Betaling mislukt',
  canceled: 'Betaling geannuleerd',
  expired: 'Betaling verlopen',
};

/** Back to the evenement with only the tabs below it, so "terug" doesn't lead to a finished payment. */
function gaNaar(href: Href) {
  if (router.canDismiss()) {
    router.dismissAll();
    router.push(href);
  } else {
    router.replace(href);
  }
}

export default function BetaaldScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Another payment starts from scratch.
  return <Betaling key={id} id={id} />;
}

function Betaling({ id }: { id: string }) {
  const { isAuthenticated } = useAuth();
  const isFocused = useIsFocused();
  const [opwaardering, setOpwaardering] = useState<Opwaardering | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [duurtLang, setDuurtLang] = useState(false);
  const [poging, setPoging] = useState(0);
  const klaar = opwaardering !== null && isKlaar(opwaardering.status);

  // Ask the backend every 2 seconds (after a minute every 5) until the payment is finished.
  useEffect(() => {
    if (!isAuthenticated || !isFocused || klaar) return;

    const begin = Date.now();
    let gestopt = false;
    let bezig = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const straks = () => {
      const duur = Date.now() - begin;
      setDuurtLang(duur > 30_000);
      timer = setTimeout(vraag, duur < 60_000 ? 2000 : 5000);
    };

    const vraag = () => {
      if (gestopt || bezig) return;
      clearTimeout(timer);
      bezig = true;
      getOpwaardering(id).then(
        (nieuw) => {
          bezig = false;
          if (gestopt) return;
          setFout(null);
          setOpwaardering(nieuw);
          if (!isKlaar(nieuw.status)) straks();
        },
        (err: unknown) => {
          bezig = false;
          if (gestopt) return;
          setFout(foutmelding(err, 'We kunnen je betaling nu niet ophalen.'));
          // Not mine or doesn't exist: asking again won't help. Anything else (no internet) may pass.
          if ((err as { status?: number }).status !== 404) straks();
        },
      );
    };

    vraag();
    // Back from the browser or the bank app: don't wait for the timer.
    const app = AppState.addEventListener('change', (staat) => {
      if (staat === 'active') vraag();
    });

    return () => {
      gestopt = true;
      clearTimeout(timer);
      app.remove();
    };
  }, [id, isAuthenticated, isFocused, klaar, poging]);

  // Close the checkout when it's done, or when its last page sends me back here.
  useEffect(() => {
    if (klaar) sluitBetaalpagina();
    const link = Linking.addEventListener('url', sluitBetaalpagina);
    return () => link.remove();
  }, [klaar]);

  if (!opwaardering) {
    return (
      <Screen gap={18}>
        <ScreenHeader title="Betaling" fallbackHref="/" />
        {fout ? (
          <ErrorState message={fout} onRetry={() => setPoging((n) => n + 1)} />
        ) : (
          <LoadingState label="Betaling verwerken…" />
        )}
      </Screen>
    );
  }

  const { status, munten, bedrag, voor, evenement_id, checkout_url } = opwaardering;
  const evenementHref: Href = voor === 'groep' ? `/evenement/${evenement_id}/groep` : `/evenement/${evenement_id}`;
  const saldoNaam = voor === 'groep' ? 'het saldo van je groep' : 'je saldo';
  const naarEvenement = (variant: 'primary' | 'secondary') => (
    <Button title="Naar het evenement" variant={variant} onPress={() => gaNaar(evenementHref)} />
  );

  if (status === 'paid') {
    return (
      <Screen gap={18} footer={naarEvenement('primary')}>
        <ScreenHeader title="Betaald" fallbackHref={evenementHref} />
        <View
          accessible
          accessibilityLabel={`${formatMunten(munten)} toegevoegd aan ${saldoNaam}, ${formatEuro(Number(bedrag))} betaald`}
          accessibilityLiveRegion="polite"
          className="gap-4 rounded-[28px] bg-ocean-vlak p-5"
        >
          <View className="flex-row items-center gap-3">
            <IconBox icon="check" variant="accent" />
            <Text className="min-w-0 flex-1 text-[17px] font-semibold text-ocean-tekst">Toegevoegd aan {saldoNaam}</Text>
          </View>
          <SaldoGetal munten={munten} />
          <View className="flex-row justify-between border-t border-ocean-lijn pt-4">
            <Text className="text-[15px] text-ocean-zacht">Betaald</Text>
            <Text className="text-[15px] font-semibold text-ocean-tekst">{formatEuro(Number(bedrag))}</Text>
          </View>
        </View>
      </Screen>
    );
  }

  if (status === 'failed' || status === 'canceled' || status === 'expired') {
    return (
      <Screen
        gap={18}
        footer={
          <View className="gap-3">
            <Button
              title="Opnieuw proberen"
             
              onPress={() => gaNaar(`/evenement/${evenement_id}/opwaarderen?voor=${voor}`)}
            />
            {naarEvenement('secondary')}
          </View>
        }
      >
        <ScreenHeader title="Niet betaald" fallbackHref={evenementHref} />
        <ErrorState title={MISLUKT[status]} message="Er zijn geen munten toegevoegd." />
      </Screen>
    );
  }

  return (
    <Screen
      gap={18}
      footer={
        <View className="gap-3">
          {status === 'open' && checkout_url ? (
            <Button title="Naar de betaalpagina" onPress={() => openBetaalpagina(checkout_url)} />
          ) : null}
          {naarEvenement('secondary')}
        </View>
      }
    >
      <ScreenHeader title="Betaling" fallbackHref={evenementHref} />
      <LoadingState label="Betaling verwerken…" />
      <Text className="text-center text-sm leading-5 text-ocean-zacht" accessibilityLiveRegion="polite">
        {fout
          ? 'Geen verbinding. We proberen het vanzelf opnieuw.'
          : duurtLang
            ? `Dit duurt langer dan normaal. Je hoeft niet te wachten: zodra je betaling binnen is, krijg je ${formatMunten(munten)}.`
            : `Zodra je betaling binnen is, krijg je ${formatMunten(munten)}.`}
      </Text>
    </Screen>
  );
}
