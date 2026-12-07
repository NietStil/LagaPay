// Deep link: https://lagapay.nl/m/{code} or lagapay://m/{code} → a friend shares munten with me.
// No screen of its own: opening the link claims the munten straight away (only as a deelnemer of the evenement,
// within 10 minutes of sharing), opens the evenement and shows "x munten ontvangen van y". A refused link shows why
// and goes to the evenementen. Opened while logged out, the auth guard (src/app/_layout.tsx) stores this path and
// returns here after login.

import { useEffect, useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { LoadingState, Screen } from '@/components/lagapay';
import { useAuth } from '@/context/auth-context';
import { foutmelding, haalMuntenOp } from '@/lib/api/lagapay';
import { formatMunten } from '@/lib/format';
import { meld } from '@/lib/melding';

export default function MuntenOphalenLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { isAuthenticated } = useAuth();
  // The effect can run again (e.g. auth refresh); claim once.
  const bezigRef = useRef(false);

  useEffect(() => {
    // Not logged in: the auth guard redirects to /login and comes back here afterwards.
    if (!isAuthenticated || !code || bezigRef.current) return;
    bezigRef.current = true;

    haalMuntenOp(code).then(
      ({ resultaat, hoeveelheid, evenement, van }) => {
        router.replace(`/evenement/${evenement.id}`);
        if (resultaat === 'eigen_link') {
          meld('Dit is je eigen link', 'Stuur hem naar de vriend die de munten krijgt.');
        } else {
          meld('Munten ontvangen', `${formatMunten(hoeveelheid)} ontvangen van ${van ?? 'een vriend'}.`);
        }
      },
      (err: unknown) => {
        // 404 unknown, 410 verlopen, 409 al opgehaald / gever heeft te weinig, 403 geen toegang / gesloten, 429.
        router.replace('/');
        meld('Munten ophalen lukt niet', foutmelding(err, 'Probeer het opnieuw.'));
      },
    );
  }, [code, isAuthenticated]);

  return (
    <Screen>
      <LoadingState label="Munten ophalen…" />
    </Screen>
  );
}
