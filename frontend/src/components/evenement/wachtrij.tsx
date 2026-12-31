// The queue for tickets (evenement/[id]/tickets.tsx): my place while I wait, and the time left when it's my turn.

import { useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';

import { Button } from '@/components/lagapay';
import { getWachtrij } from '@/lib/api/lagapay';
import type { Wachtrij } from '@/lib/api/types';

interface WachtenProps {
  evenementId: string;
  plaats: number;
  /** After how many seconds to ask for my place again; the backend asks people further back less often. */
  vraagOver: number;
  /** It's my turn, or (null) I'm no longer in the queue. */
  onKlaar: (wachtrij: Wachtrij | null) => void;
  onVerlaat: () => void;
}

/** Waiting. Only asks while the screen is visible: whoever is away is skipped and loses the place after ten minutes. */
export function Wachten({ evenementId, plaats, vraagOver, onKlaar, onVerlaat }: WachtenProps) {
  const isFocused = useIsFocused();
  const [nu, setNu] = useState(plaats);

  const secondenRef = useRef(vraagOver);
  const klaarRef = useRef(onKlaar);
  useEffect(() => {
    klaarRef.current = onKlaar;
  });

  useEffect(() => {
    if (!isFocused) return;
    let gestopt = false;
    let bezig = false;
    let timer: ReturnType<typeof setTimeout>;

    const plan = () => {
      clearTimeout(timer);
      if (!gestopt) timer = setTimeout(() => void vraag(), secondenRef.current * 1000);
    };
    const vraag = async () => {
      if (bezig) return;
      bezig = true;
      clearTimeout(timer);
      try {
        const wachtrij = await getWachtrij(evenementId);
        if (gestopt) return;
        if (wachtrij?.status === 'wacht') {
          setNu(wachtrij.plaats);
          secondenRef.current = wachtrij.vraag_over;
        } else {
          klaarRef.current(wachtrij);
        }
      } catch {
        // No connection for a moment: the next one tries again, and my place stays for ten minutes.
      }
      bezig = false;
      plan();
    };

    plan();
    // Back in the app: don't wait for the next one.
    const terug = AppState.addEventListener('change', (staat) => {
      if (staat === 'active') void vraag();
    });

    return () => {
      gestopt = true;
      clearTimeout(timer);
      terug.remove();
    };
  }, [evenementId, isFocused]);

  return (
    <View className="gap-5 rounded-[28px] bg-ocean-vlak p-5">
      <View accessible accessibilityLabel={`Jouw plek in de wachtrij: ${nu}`} accessibilityLiveRegion="polite" className="items-center">
        <Text className="text-[15px] font-semibold text-ocean-zacht">Jouw plek in de wachtrij</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit className="text-[80px] font-bold text-ocean-tekst">
          {nu}
        </Text>
      </View>
      <Text className="text-center text-sm leading-5 text-ocean-zacht">
        Houd dit scherm open. Zodra je aan de beurt bent, kies je hier je tickets. Ben je langer dan 10 minuten weg, dan
        vervalt je plek.
      </Text>
      <Button title="Wachtrij verlaten" variant="secondary" onPress={onVerlaat} />
    </View>
  );
}

interface BeurtProps {
  secondenOver: number;
  /** The time is up: the tickets are no longer held for me. */
  onVoorbij: () => void;
}

/** My turn: how much time is left to choose and pay. Counts from the clock, so it's right after leaving the app too. */
export function Beurt({ secondenOver, onVoorbij }: BeurtProps) {
  const [over, setOver] = useState(secondenOver);

  const voorbijRef = useRef(onVoorbij);
  useEffect(() => {
    voorbijRef.current = onVoorbij;
  });

  useEffect(() => {
    const einde = Date.now() + secondenOver * 1000;
    const timer = setInterval(() => {
      const rest = Math.max(0, Math.ceil((einde - Date.now()) / 1000));
      setOver(rest);
      if (rest === 0) {
        clearInterval(timer);
        voorbijRef.current();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [secondenOver]);

  const klok = `${Math.floor(over / 60)}:${String(over % 60).padStart(2, '0')}`;

  return (
    <View className="flex-row items-center justify-between gap-4 rounded-[18px] bg-ocean-vlak px-4 py-3.5">
      <View className="min-w-0 flex-1">
        <Text className="text-[17px] font-semibold text-ocean-tekst">Je bent aan de beurt</Text>
        <Text className="mt-0.5 text-sm text-ocean-zacht">Kies en betaal voordat de tijd om is.</Text>
      </View>
      <Text
        accessibilityRole="timer"
        accessibilityLabel={`Nog ${klok}`}
        style={{ fontVariant: ['tabular-nums'] }}
        className={`text-2xl font-bold ${over <= 60 ? 'text-ocean-geel' : 'text-ocean-tekst'}`}
      >
        {klok}
      </Text>
    </View>
  );
}
