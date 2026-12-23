import { useEffect } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';

import { WISSEL_PARAM, kleuren } from '@/components/lagapay';
import { useAuth } from '@/context/auth-context';
import { onthoudGeopend } from '@/lib/laatst-geopend';

// Persoonlijk|Groep switches (wisselEvenementTab) replace the current screen and pass WISSEL_PARAM on
// native; those screens then fade in instead of sliding in like a push.
function wisselAnimatie({ route }: { route: { params?: object } }) {
  const params = route.params as Record<string, unknown> | undefined;
  return { animation: params?.[WISSEL_PARAM] ? 'fade' : 'default' } as const;
}

/** Stack for everything inside one evenement (/evenement/[id]/...). No headers; screens use ScreenHeader. */
export default function EvenementLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gebruikerId = useAuth().user?.id;

  // The Evenementen tab shows the evenement I opened last as its big card.
  useEffect(() => {
    if (gebruikerId && id) void onthoudGeopend(gebruikerId, Number(id));
  }, [gebruikerId, id]);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: kleuren.bg } }}>
      <Stack.Screen name="index" options={wisselAnimatie} />
      <Stack.Screen name="groep" options={wisselAnimatie} />
      <Stack.Screen name="groep-aanmaken" />
      <Stack.Screen name="transacties" />
      <Stack.Screen name="koppelen" />
      <Stack.Screen name="opwaarderen" />
      <Stack.Screen name="tickets" />
      <Stack.Screen name="mijn-tickets" />
    </Stack>
  );
}
