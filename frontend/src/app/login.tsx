import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button, Icon, kleuren } from '@/components/lagapay';
import { AuthScherm } from '@/components/tabs/auth-scherm';
import { TekstVeld } from '@/components/tabs/tekst-veld';
import { WachtwoordVeld } from '@/components/tabs/wachtwoord-veld';
import { useAuth } from '@/context/auth-context';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [wachtwoord, setWachtwoord] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login, loginWithGoogle } = useAuth();

  const handleLogin = async () => {
    if (!email || !wachtwoord) {
      setError('Vul a.u.b. alle velden in.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      await login(email, wachtwoord);
      // Navigation happens in the auth guard (src/app/_layout.tsx), which also continues a pending deep link.
    } catch (err: any) {
      console.error('Login error:', err);
      const serverMessage =
        err.response?.data?.errors?.email?.[0] ||
        err.response?.data?.message ||
        err.message ||
        'Inloggen mislukt. Controleer je gegevens.';
      setError(serverMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setIsSubmitting(true);

    try {
      await loginWithGoogle();
      // Navigation happens in the auth guard (src/app/_layout.tsx).
    } catch (err: any) {
      console.error('Google Login error:', err);
      setError(err.message || 'Inloggen met Google mislukt.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthScherm
      titel="Inloggen"
      fout={error}
      voet={{ vraag: 'Nog geen account?', actie: 'Registreren', onPress: () => router.push('/register') }}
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
        returnKeyType="next"
      />
      <WachtwoordVeld
        label="Wachtwoord"
        value={wachtwoord}
        onChangeText={setWachtwoord}
        autoComplete="current-password"
        returnKeyType="done"
        onSubmitEditing={() => void handleLogin()}
      />

      <View className="-my-2 flex-row flex-wrap items-center justify-between gap-x-3">
        <Pressable
          onPress={() => setRememberMe(!rememberMe)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: rememberMe }}
          accessibilityLabel="Onthoud mij"
          className="min-h-11 flex-row items-center gap-2.5 active:opacity-70"
        >
          <View
            className={`h-6 w-6 items-center justify-center rounded-lg border ${
              rememberMe ? 'border-ocean-accent bg-ocean-accent' : 'border-ocean-rand bg-ocean-vlak'
            }`}
          >
            {rememberMe ? <Icon name="check" size={16} color={kleuren.bg} strokeWidth={3} /> : null}
          </View>
          <Text className="text-[15px] text-ocean-tekst">Onthoud mij</Text>
        </Pressable>
        <Pressable
          onPress={() =>
            router.push({ pathname: '/wachtwoord-vergeten', params: email.trim() ? { email: email.trim() } : {} })
          }
          accessibilityRole="link"
          className="min-h-11 justify-center active:opacity-70"
        >
          <Text className="text-[15px] font-semibold text-ocean-accent">Wachtwoord vergeten?</Text>
        </Pressable>
      </View>

      <View className="gap-3">
        <Button title="Inloggen" onPress={() => void handleLogin()} loading={isSubmitting} />
        <Button
          title="Inloggen met Google"
          variant="secondary"
          onPress={() => void handleGoogleLogin()}
          disabled={isSubmitting}
        />
      </View>
    </AuthScherm>
  );
}
