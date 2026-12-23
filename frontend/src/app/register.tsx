import { useState } from 'react';
import { router } from 'expo-router';

import { Button } from '@/components/lagapay';
import { AuthScherm } from '@/components/tabs/auth-scherm';
import { TekstVeld } from '@/components/tabs/tekst-veld';
import { WachtwoordVeld } from '@/components/tabs/wachtwoord-veld';
import { useAuth } from '@/context/auth-context';

export default function RegisterScreen() {
  const [voornaam, setVoornaam] = useState('');
  const [tussenvoegsels, setTussenvoegsels] = useState('');
  const [achternaam, setAchternaam] = useState('');
  const [email, setEmail] = useState('');
  const [wachtwoord, setWachtwoord] = useState('');
  const [wachtwoordConfirmation, setWachtwoordConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { register } = useAuth();

  const handleRegister = async () => {
    if (!voornaam || !achternaam || !email || !wachtwoord || !wachtwoordConfirmation) {
      setError('Vul a.u.b. alle verplichte velden in.');
      return;
    }

    if (wachtwoord !== wachtwoordConfirmation) {
      setError('Wachtwoorden komen niet overeen.');
      return;
    }

    if (wachtwoord.length < 8) {
      setError('Het wachtwoord moet minimaal 8 tekens bevatten.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      await register({
        voornaam,
        tussenvoegsels: tussenvoegsels || undefined,
        achternaam,
        email,
        wachtwoord,
      });
      // Navigation happens in the auth guard (src/app/_layout.tsx), which also continues a pending deep link.
    } catch (err: any) {
      console.log('Register error details:', err.response?.data || err.message);

      const responseData = err.response?.data;
      let serverMessage = 'Registreren mislukt. Controleer je gegevens.';

      if (responseData?.errors) {
        const firstErrorKey = Object.keys(responseData.errors)[0];
        if (firstErrorKey && responseData.errors[firstErrorKey][0]) {
          serverMessage = responseData.errors[firstErrorKey][0];
        }
      } else if (responseData?.message) {
        serverMessage = responseData.message;
      }

      setError(serverMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthScherm
      titel="Account aanmaken"
      fout={error}
      voet={{ vraag: 'Al een account?', actie: 'Inloggen', onPress: () => router.push('/login') }}
    >
      <TekstVeld
        label="Voornaam"
        value={voornaam}
        onChangeText={setVoornaam}
        autoComplete="given-name"
        autoCapitalize="words"
        returnKeyType="next"
      />
      <TekstVeld
        label="Tussenvoegsel (als je dat hebt)"
        placeholder="Bijv. van der"
        value={tussenvoegsels}
        onChangeText={setTussenvoegsels}
        autoCapitalize="none"
        returnKeyType="next"
      />
      <TekstVeld
        label="Achternaam"
        value={achternaam}
        onChangeText={setAchternaam}
        autoComplete="family-name"
        autoCapitalize="words"
        returnKeyType="next"
      />
      <TekstVeld
        label="E-mailadres"
        placeholder="naam@voorbeeld.nl"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        returnKeyType="next"
      />
      <WachtwoordVeld
        label="Wachtwoord"
        hint="Minimaal 8 tekens."
        value={wachtwoord}
        onChangeText={setWachtwoord}
        autoComplete="new-password"
      />
      <WachtwoordVeld
        label="Herhaal wachtwoord"
        value={wachtwoordConfirmation}
        onChangeText={setWachtwoordConfirmation}
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={() => void handleRegister()}
      />

      <Button title="Account aanmaken" onPress={() => void handleRegister()} loading={isSubmitting} />
    </AuthScherm>
  );
}
