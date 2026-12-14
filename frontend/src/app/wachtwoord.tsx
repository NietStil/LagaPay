// Wachtwoord wijzigen (from Profiel). No design: same look as the Profiel and login screens.

import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Button, ErrorBanner, InfoNote, Screen, ScreenHeader, goBack, kleuren } from '@/components/lagapay';
import { veldFouten } from '@/components/tabs/veld-fouten';
import { WachtwoordVeld } from '@/components/tabs/wachtwoord-veld';
import { useAuth } from '@/context/auth-context';
import { foutmelding, updateWachtwoord, wachtwoordVergeten } from '@/lib/api/lagapay';
import { bevestig, meld } from '@/lib/melding';

type Veld = 'huidig_wachtwoord' | 'wachtwoord' | 'wachtwoord_confirmation';
type Fouten = Partial<Record<Veld, string>>;

const MIN_LENGTE = 8;

export default function WachtwoordScreen() {
  const { user, refreshUser } = useAuth();
  // heeft_wachtwoord only comes from GET /user (not from the login response), so load it fresh here.
  useEffect(() => {
    void refreshUser();
  }, []);
  // Unknown (not loaded yet / older backend): ask for it, the backend decides whether it's needed.
  const heeftWachtwoord = user?.heeft_wachtwoord !== false;

  const [linkBezig, setLinkBezig] = useState(false);
  const [huidig, setHuidig] = useState('');
  const [nieuw, setNieuw] = useState('');
  const [herhaal, setHerhaal] = useState('');
  const [fouten, setFouten] = useState<Fouten>({});
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);

  const wis = (veld: Veld) => {
    if (fouten[veld]) setFouten((f) => ({ ...f, [veld]: undefined }));
  };

  const bewaar = async () => {
    if (bezig) return;
    const nieuweFouten: Fouten = {};
    if (nieuw.length < MIN_LENGTE) {
      nieuweFouten.wachtwoord = `Je nieuwe wachtwoord moet minimaal ${MIN_LENGTE} tekens hebben.`;
    }
    if (herhaal !== nieuw) nieuweFouten.wachtwoord_confirmation = 'De wachtwoorden komen niet overeen.';
    setFout(null);
    setFouten(nieuweFouten);
    if (Object.keys(nieuweFouten).length > 0) return;

    setBezig(true);
    try {
      const bericht = await updateWachtwoord({
        // Accounts that only log in with Google have no wachtwoord; the backend then doesn't need it.
        huidig_wachtwoord: (heeftWachtwoord && huidig) || undefined,
        wachtwoord: nieuw,
        wachtwoord_confirmation: herhaal,
      });
      setBezig(false);
      // A Google-only account now has a wachtwoord: next time ask for it.
      void refreshUser();
      meld(
        heeftWachtwoord ? 'Wachtwoord gewijzigd' : 'Wachtwoord ingesteld',
        heeftWachtwoord
          ? bericht || 'Je wachtwoord is gewijzigd.'
          : 'Je kunt nu ook inloggen met je e-mailadres en wachtwoord. Inloggen met Google blijft werken.',
      );
      goBack('/profiel');
    } catch (err) {
      const server = veldFouten(err);
      const perVeld: Fouten = {};
      if (server.huidig_wachtwoord) perVeld.huidig_wachtwoord = server.huidig_wachtwoord;
      if (server.wachtwoord) perVeld.wachtwoord = server.wachtwoord;
      if (server.wachtwoord_confirmation) perVeld.wachtwoord_confirmation = server.wachtwoord_confirmation;
      if (Object.keys(perVeld).length > 0) setFouten(perVeld);
      else setFout(foutmelding(err, 'Wachtwoord wijzigen lukt niet. Probeer het later opnieuw.'));
      setBezig(false);
    }
  };

  /** Huidige wachtwoord kwijt: mails the reset link (set on the website) to my own email. */
  const stuurHerstellink = async () => {
    if (!user || linkBezig) return;
    const ok = await bevestig(
      'Wachtwoord vergeten?',
      `We sturen een link naar ${user.email} waarmee je op de website een nieuw wachtwoord instelt.`,
      { bevestigLabel: 'Link versturen' },
    );
    if (!ok) return;

    setLinkBezig(true);
    try {
      await wachtwoordVergeten(user.email);
      meld('Link verstuurd', `Controleer de inbox van ${user.email}. De link is 60 minuten geldig.`);
    } catch (err: any) {
      meld(
        'Versturen mislukt',
        err?.response?.status === 429
          ? 'Te veel pogingen. Wacht een minuut en probeer het opnieuw.'
          : foutmelding(err, 'Versturen mislukt. Probeer het opnieuw.'),
      );
    } finally {
      setLinkBezig(false);
    }
  };

  return (
    <Screen gap={22}>
      <ScreenHeader title={heeftWachtwoord ? 'Wachtwoord wijzigen' : 'Wachtwoord instellen'} fallbackHref="/profiel" />

      {fout ? <ErrorBanner message={fout} /> : null}

      {!heeftWachtwoord ? (
        <InfoNote>
          Je logt in met Google. Stel een wachtwoord in om ook met je e-mailadres in te loggen. Inloggen met Google
          blijft werken.
        </InfoNote>
      ) : null}

      <View className="gap-5">
        {heeftWachtwoord ? (
          <View>
            <WachtwoordVeld
              label="Huidig wachtwoord"
              value={huidig}
              onChangeText={(w) => {
                setHuidig(w);
                wis('huidig_wachtwoord');
              }}
              fout={fouten.huidig_wachtwoord}
              autoComplete="current-password"
              textContentType="password"
            />
            <Pressable
              onPress={() => void stuurHerstellink()}
              disabled={linkBezig || !user}
              accessibilityRole="button"
              hitSlop={8}
              className="mt-2 flex-row items-center gap-2 self-start active:opacity-70"
            >
              <Text className="text-[13px] font-semibold text-purple-300">Wachtwoord vergeten?</Text>
              {linkBezig ? <ActivityIndicator size="small" color={kleuren.purple300} /> : null}
            </Pressable>
          </View>
        ) : null}
        <WachtwoordVeld
          label="Nieuw wachtwoord"
          hint={`Minimaal ${MIN_LENGTE} tekens.`}
          value={nieuw}
          onChangeText={(w) => {
            setNieuw(w);
            wis('wachtwoord');
          }}
          fout={fouten.wachtwoord}
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <WachtwoordVeld
          label="Herhaal nieuw wachtwoord"
          value={herhaal}
          onChangeText={(w) => {
            setHerhaal(w);
            wis('wachtwoord_confirmation');
          }}
          fout={fouten.wachtwoord_confirmation}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={() => void bewaar()}
        />
      </View>

      <Button
        title="Wachtwoord opslaan"
        onPress={() => void bewaar()}
        loading={bezig}
        disabled={!nieuw || !herhaal}
      />
    </Screen>
  );
}
