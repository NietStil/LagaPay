import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { formatDatum } from '@/lib/format';

export interface DatumRijProps {
  /** ISO start of the evenement: the day in front of the row. */
  start: string;
  titel: string;
  sub: string;
  /** Right side: a saldo, a "Koop ticket" label, ... */
  rechts?: ReactNode;
  /** Outlined and grey, for what is over. */
  gedimd?: boolean;
  /** Color of the day: teal, or plain for an evenement without a ticket yet. Default 'accent'. */
  dagKleur?: 'accent' | 'tekst';
  accessibilityLabel: string;
  onPress: () => void;
}

/** Small row of an evenement on the Evenementen and Tickets tabs: day, name, one line under it and a right side. */
export function DatumRij({ start, titel, sub, rechts, gedimd = false, dagKleur = 'accent', accessibilityLabel, onPress }: DatumRijProps) {
  const [dag, maand] = formatDatum(start).split(' ');
  const kleur = gedimd ? 'text-ocean-zacht' : dagKleur === 'accent' ? 'text-ocean-accent' : 'text-ocean-tekst';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className={`min-h-[68px] flex-row items-center gap-3.5 rounded-[18px] border px-4 py-2.5 active:opacity-80 ${
        gedimd ? 'border-ocean-lijn' : 'border-ocean-vlak bg-ocean-vlak'
      }`}
    >
      <View className="w-10 items-center">
        <Text className={`text-[26px] font-bold leading-7 ${kleur}`}>{dag}</Text>
        <Text className={`text-sm font-semibold ${kleur}`}>{maand}</Text>
      </View>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className={`text-[17px] font-semibold ${gedimd ? 'text-ocean-zacht' : 'text-ocean-tekst'}`}>
          {titel}
        </Text>
        <Text numberOfLines={1} className="text-sm text-ocean-zacht">
          {sub}
        </Text>
      </View>
      {rechts}
    </Pressable>
  );
}

/** Heading with a list of rows under it. */
export function RijSectie({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="text-[15px] font-semibold text-ocean-zacht">
        {titel}
      </Text>
      {children}
    </View>
  );
}
