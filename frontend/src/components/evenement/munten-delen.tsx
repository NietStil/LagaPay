// "Delen" next to my persoonlijke saldo: pick how many munten (slider, 1 up to all of them), then share a link
// ({link_url}/m/{code}, valid 10 minutes) with a preset message, or show that link as a QR code for a friend nearby
// to scan with the LagaPay app. The munten leave my saldo only when a friend opens the link in the app (as a
// deelnemer of the evenement).

import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';

import { deelLink } from '@/components/evenement/uitnodigingslink';
import { Button, ErrorBanner, QrCode, kleuren } from '@/components/lagapay';
import { deelMunten, foutmelding } from '@/lib/api/lagapay';
import type { MuntenDeelLink } from '@/lib/api/types';
import { formatMunten, formatTijd } from '@/lib/format';

export interface MuntenDelenProps {
  evenementId: number | string;
  evenementNaam: string;
  /** What I can share: my persoonlijke saldo minus the munten in my active links. */
  beschikbaar: number;
  /** Called after a link was made, e.g. to reload the saldo card (its reserved munten). */
  onGedeeld?: () => void;
}

/** Small white "Delen" button for the HeroCard, opening the munten popup. Hidden without munten to share. */
export function MuntenDelenKnop({ evenementId, evenementNaam, beschikbaar, onGedeeld }: MuntenDelenProps) {
  const [zichtbaar, setZichtbaar] = useState(false);

  if (beschikbaar < 1) return null;

  return (
    <>
      <Button title="Delen" icon="share" variant="light" size="sm" onPress={() => setZichtbaar(true)} />
      {zichtbaar ? (
        <MuntenDelenPopup
          evenementId={evenementId}
          evenementNaam={evenementNaam}
          beschikbaar={beschikbaar}
          onGedeeld={onGedeeld}
          onSluiten={() => setZichtbaar(false)}
        />
      ) : null}
    </>
  );
}

/** The text in the share sheet; the friend taps the link to claim the munten. */
export function muntenBericht(hoeveelheid: number, evenementNaam: string, link: string, geldigMinuten: number): string {
  return `Ik deel ${formatMunten(hoeveelheid)} met je voor ${evenementNaam}! Tik binnen ${geldigMinuten} minuten op de link om ze op te halen in de LagaPay-app: ${link}`;
}

function MuntenDelenPopup({
  evenementId,
  evenementNaam,
  beschikbaar,
  onGedeeld,
  onSluiten,
}: MuntenDelenProps & { onSluiten: () => void }) {
  const saldo = beschikbaar;
  const [hoeveelheid, setHoeveelheid] = useState(Math.min(saldo, Math.max(1, Math.round(saldo / 2))));
  const [bezig, setBezig] = useState<'link' | 'qr' | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  // The link shown as a QR code, with when it stops working (counted on this device, so its clock doesn't matter).
  const [qr, setQr] = useState<{ deel: MuntenDeelLink; tot: number } | null>(null);

  const delen = async (als: 'link' | 'qr') => {
    setBezig(als);
    setFout(null);
    try {
      const deel = await deelMunten(evenementId, hoeveelheid);
      if (als === 'qr') {
        setQr({ deel, tot: Date.now() + deel.geldig_minuten * 60_000 });
        setBezig(null);
        return;
      }
      onSluiten();
      onGedeeld?.();
      await deelLink(deel.link, muntenBericht(hoeveelheid, evenementNaam, deel.link, deel.geldig_minuten));
    } catch (err) {
      // e.g. 422 niet genoeg munten (spent in the meantime), or gesloten.
      setFout(foutmelding(err, 'Munten delen lukt niet. Probeer het opnieuw.'));
      setBezig(null);
    }
  };

  if (qr) {
    // The saldo card reloads only now: its reserved munten would otherwise hide the "Delen" button (and this popup)
    // when all munten are in the QR code.
    const klaar = () => {
      onSluiten();
      onGedeeld?.();
    };
    return (
      <Modal visible transparent animationType="fade" onRequestClose={klaar} statusBarTranslucent>
        {/* No close on the backdrop: the QR code can't be shown again once closed (only its hash is stored). */}
        <View className="flex-1 items-center justify-center bg-black/80 px-5">
          <MuntenQr
            deel={qr.deel}
            tot={qr.tot}
            onDelen={() =>
              void deelLink(qr.deel.link, muntenBericht(qr.deel.hoeveelheid, evenementNaam, qr.deel.link, qr.deel.geldig_minuten))
            }
            onKlaar={klaar}
          />
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onSluiten} statusBarTranslucent>
      {/* No accessibilityRole on the two Pressables: on web that would nest <button>s. */}
      <Pressable onPress={onSluiten} className="flex-1 items-center justify-center bg-black/80 px-5">
        {/* Swallows presses so tapping the card doesn't close the modal. */}
        <Pressable
          onPress={() => {}}
          className="w-full max-w-[360px] gap-5 rounded-3xl border border-zinc-800 bg-zinc-900 p-5"
        >
          <View className="items-center">
            <Text className="text-lg font-bold text-zinc-50">Munten delen</Text>
            <Text className="mt-1 text-center text-[13px] text-zinc-400">
              Stuur je vriend een link of laat een QR-code scannen; die is 10 minuten geldig. De munten gaan pas van je saldo af als je vriend ze ophaalt in de app.
            </Text>
          </View>

          <RodeNotitie>
            Gedeelde munten kun je niet uitgeven tot je vriend ze ophaalt. Haalt niemand ze binnen 10 minuten op, dan kun je
            ze weer gebruiken.
          </RodeNotitie>

          {fout ? <ErrorBanner message={fout} /> : null}

          <View className="items-center">
            <Text className="text-[42px] font-extrabold leading-[46px] tracking-[-1px] text-zinc-50">{hoeveelheid}</Text>
            <Text className="text-[13px] text-zinc-400">
              van {formatMunten(saldo)}
            </Text>
          </View>

          {saldo > 1 ? (
            <View>
              <Slider
                minimumValue={1}
                maximumValue={saldo}
                step={1}
                value={hoeveelheid}
                onValueChange={(waarde) => setHoeveelheid(Math.round(waarde))}
                minimumTrackTintColor={kleuren.purple300}
                maximumTrackTintColor={kleuren.zinc700}
                thumbTintColor={kleuren.purple300}
                disabled={bezig !== null}
                accessibilityLabel="Aantal munten om te delen"
                style={{ height: 40 }}
              />
              <View className="flex-row justify-between px-1">
                <Text className="text-xs text-zinc-500">1</Text>
                <Text className="text-xs text-zinc-500">{saldo}</Text>
              </View>
            </View>
          ) : null}

          <View className="gap-2">
            <Button
              title={`Deel ${formatMunten(hoeveelheid)}`}
              icon="share"
              loading={bezig === 'link'}
              disabled={bezig !== null}
              onPress={() => void delen('link')}
            />
            <Button
              title="Toon QR-code"
              icon="qr"
              variant="secondary"
              loading={bezig === 'qr'}
              disabled={bezig !== null}
              onPress={() => void delen('qr')}
            />
            <Button title="Annuleren" variant="outline" onPress={onSluiten} disabled={bezig !== null} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/**
 * The munten link as a QR code, for a friend nearby to scan with the LagaPay app (Evenement toevoegen). Counts down
 * to when the link expires; after that the munten are mine to spend again.
 */
function MuntenQr({
  deel,
  tot,
  onDelen,
  onKlaar,
}: {
  deel: MuntenDeelLink;
  /** Epoch ms when the link expires. */
  tot: number;
  onDelen: () => void;
  onKlaar: () => void;
}) {
  const [nu, setNu] = useState(() => Date.now());
  const over = Math.max(0, tot - nu);
  const verlopen = over === 0;

  useEffect(() => {
    if (verlopen) return;
    const timer = setInterval(() => setNu(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [verlopen]);

  const seconden = Math.ceil(over / 1000);
  const resterend = `${Math.floor(seconden / 60)}:${String(seconden % 60).padStart(2, '0')}`;

  return (
    <View className="w-full max-w-[360px] items-center gap-4 rounded-3xl border border-zinc-800 bg-zinc-900 p-5">
      <View className="items-center">
        <Text className="text-lg font-bold text-zinc-50">{`${formatMunten(deel.hoeveelheid)} delen`}</Text>
        <Text className="mt-1 text-center text-[13px] text-zinc-400">
          Laat je vriend deze QR-code scannen met de LagaPay-app (Evenement toevoegen). Wie hem als eerste scant, krijgt de munten.
        </Text>
      </View>

      {verlopen ? (
        <View className="h-[256px] w-[256px] items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950 p-6">
          <Text className="text-center text-sm text-zinc-400">
            Deze QR-code is verlopen. Niet opgehaalde munten kun je weer gebruiken.
          </Text>
        </View>
      ) : (
        <View className="rounded-2xl bg-white p-2">
          <QrCode value={deel.link} size={240} />
        </View>
      )}

      <Text className={`text-sm font-semibold ${verlopen ? 'text-zinc-500' : 'text-purple-300'}`}>
        {verlopen ? 'Verlopen' : `Nog ${resterend} geldig`}
      </Text>

      <View className="gap-2 self-stretch">
        {verlopen ? null : <Button title="Toch als link delen" icon="share" variant="secondary" onPress={onDelen} />}
        <Button title={verlopen ? 'Sluiten' : 'Klaar'} variant="outline" onPress={onKlaar} />
      </View>
    </View>
  );
}

/**
 * Red notice under the saldo while munten are in an active link: "7 munten gedeeld: die kun je tot 19:17 niet
 * uitgeven." Gone once the link is claimed or expired (the screen reloads at `tot`).
 */
export function GereserveerdNotitie({ munten, tot }: { munten: number; tot: string }) {
  return (
    <RodeNotitie>
      {`${formatMunten(munten)} gedeeld: die kun je tot ${formatTijd(tot)} niet uitgeven. Worden ze niet opgehaald, dan kun je ze daarna weer gebruiken.`}
    </RodeNotitie>
  );
}

function RodeNotitie({ children }: { children: ReactNode }) {
  return (
    <View className="rounded-xl border border-rose-800/50 bg-rose-950/40 px-4 py-3">
      <Text className="text-[13px] font-medium leading-5 text-rose-300">{children}</Text>
    </View>
  );
}
