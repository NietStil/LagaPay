import { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/lagapay';
import { AuthScherm } from '@/components/tabs/auth-scherm';
import { TekstVeld } from '@/components/tabs/tekst-veld';
import { foutmelding, wachtwoordVergeten } from '@/lib/api/lagapay';

/**
 * Wachtwoord vergeten: asks the backend to mail a reset link. The new wachtwoord is set on the website
 * (the link opens the browser), after which the user logs in here again.
 */
export default function WachtwoordVergetenScreen() {
  // The login screen passes on what was already typed there.
  const params = useLocalSearchParams<{ email?: string }>();

  const [email, setEmail] = useState(params.email ?? '');
  const [verstuurdNaar, setVerstuurdNaar] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const terugNaarLogin = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/login');
  };

  const handleVersturen = async () => {
    const adres = email.trim();
    if (!adres) {
      setError('Vul je e-mailadres in.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      setMelding(await wachtwoordVergeten(adres));
      setVerstuurdNaar(adres);
    } catch (err: any) {
      setError(
        err?.response?.status === 429
          ? 'Te veel pogingen. Wacht een minuut en probeer het opnieuw.'
          : foutmelding(err, 'Versturen mislukt. Probeer het opnieuw.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (verstuurdNaar) {
    return (
      <AuthScherm titel="Controleer je inbox" tekst={melding ?? undefined}>
        <Text className="text-[15px] leading-[22px] text-ocean-zacht">
          Verstuurd naar <Text className="font-semibold text-ocean-tekst">{verstuurdNaar}</Text>. Open de link, kies een
          nieuw wachtwoord en log daarna hier in.
        </Text>
        <View className="gap-3">
          <Button title="Terug naar inloggen" onPress={terugNaarLogin} />
          <Button title="Ander e-mailadres gebruiken" variant="secondary" onPress={() => setVerstuurdNaar(null)} />
        </View>
      </AuthScherm>
    );
  }

  return (
    <AuthScherm
      titel="Wachtwoord vergeten"
      tekst="Vul je e-mailadres in, dan sturen we je een link om een nieuw wachtwoord in te stellen."
      fout={error}
      voet={{ vraag: 'Weet je het weer?', actie: 'Inloggen', onPress: terugNaarLogin }}
    >
      <TekstVeld
        label="E-mailadres"
        placeholder="naam@voorbeeld.nl"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        returnKeyType="send"
        onSubmitEditing={() => void handleVersturen()}
      />
      <Button title="Herstellink versturen" onPress={() => void handleVersturen()} loading={isSubmitting} />
    </AuthScherm>
  );
}
