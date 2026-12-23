// Account verwijderen (from Profiel). No design: same look as Wachtwoord wijzigen.

import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, ErrorBanner, Screen, ScreenHeader } from '@/components/lagapay';
import { veldFouten } from '@/components/tabs/veld-fouten';
import { WachtwoordVeld } from '@/components/tabs/wachtwoord-veld';
import { useAuth } from '@/context/auth-context';
import { foutmelding, verwijderAccount } from '@/lib/api/lagapay';
import { bevestig, meld } from '@/lib/melding';

const GEVOLGEN = [
  'Je naam en e-mailadres worden gewist.',
  'Je munten die je nog hebt, ben je kwijt.',
  'Je kaarten werken niet meer en je verlaat al je evenementen en groepen.',
  'Links die je hebt gedeeld voor tickets of munten werken niet meer.',
];

export default function AccountVerwijderenScreen() {
  const { user, refreshUser, logout } = useAuth();
  // heeft_wachtwoord only comes from GET /user (not from the login response), so load it fresh here.
  useEffect(() => {
    void refreshUser();
  }, []);
  // Unknown (not loaded yet): ask for it, the backend decides whether it's needed.
  const heeftWachtwoord = user?.heeft_wachtwoord !== false;

  const [wachtwoord, setWachtwoord] = useState('');
  const [wachtwoordFout, setWachtwoordFout] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);

  const verwijder = async () => {
    if (bezig) return;
    if (heeftWachtwoord && !wachtwoord) {
      setWachtwoordFout('Vul je wachtwoord in.');
      return;
    }
    const zeker = await bevestig(
      'Account verwijderen',
      'Weet je het zeker? Dit kan niet ongedaan worden gemaakt.',
      { bevestigLabel: 'Verwijderen', destructief: true },
    );
    if (!zeker) return;

    setFout(null);
    setWachtwoordFout(null);
    setBezig(true);
    try {
      await verwijderAccount(heeftWachtwoord ? wachtwoord : undefined);
      meld('Account verwijderd', 'Je account is verwijderd.');
      await logout(); // The auth guard in _layout.tsx navigates to /login.
    } catch (err) {
      const server = veldFouten(err);
      if (server.wachtwoord) setWachtwoordFout(server.wachtwoord);
      else setFout(server.account ?? foutmelding(err, 'Verwijderen lukt niet. Probeer het later opnieuw.'));
      setBezig(false);
    }
  };

  return (
    <Screen gap={22}>
      <ScreenHeader title="Account verwijderen" fallbackHref="/profiel" />

      {fout ? <ErrorBanner message={fout} /> : null}

      <Card className="gap-2.5 p-5">
        <Text className="text-[17px] font-semibold text-ocean-tekst">Wat er gebeurt</Text>
        {GEVOLGEN.map((regel) => (
          <View key={regel} className="flex-row gap-2">
            <Text className="text-[15px] leading-[22px] text-rose-300">•</Text>
            <Text className="flex-1 text-[15px] leading-[22px] text-ocean-tekst">{regel}</Text>
          </View>
        ))}
      </Card>

      {heeftWachtwoord ? (
        <WachtwoordVeld
          label="Wachtwoord"
          hint="Vul je wachtwoord in om te bevestigen."
          value={wachtwoord}
          onChangeText={(w) => {
            setWachtwoord(w);
            setWachtwoordFout(null);
          }}
          fout={wachtwoordFout ?? undefined}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="done"
          onSubmitEditing={() => void verwijder()}
        />
      ) : null}

      <Button
        title="Account definitief verwijderen"
        variant="definitief"
        onPress={() => void verwijder()}
        loading={bezig}
        disabled={heeftWachtwoord && !wachtwoord}
      />
    </Screen>
  );
}
