import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { formatMunten } from '@/lib/format';

import { MuntStapel } from './munt-stapel';

export interface HeroCardProps {
  /** The saldo in munten. */
  munten: number;
  /** Small line above the number, e.g. groep name "Team Rood" or "Team Rood · jouw aandeel". */
  label?: string;
  /** Small line under the number, e.g. "van 40 munten in de groep". */
  caption?: string;
  /** Actions under the number, e.g. `<HeroButton title="Opwaarderen" />`. */
  children?: ReactNode;
}

/** Big saldo card of the evenement pages, the same as on the Evenementen tab: the number next to a stack of coins. */
export function HeroCard({ munten, label, caption, children }: HeroCardProps) {
  return (
    <View className="gap-4 rounded-[28px] bg-ocean-vlak p-5">
      <View accessible accessibilityLabel={[label, `Saldo: ${formatMunten(munten)}`, caption].filter(Boolean).join(', ')}>
        {label ? (
          <Text numberOfLines={1} className="text-[15px] font-semibold text-ocean-zacht">
            {label}
          </Text>
        ) : null}
        <SaldoGetal munten={munten} />
        {caption ? <Text className="text-sm text-ocean-zacht">{caption}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** A number of munten in big digits with the coins next to it. Give the parent an accessibilityLabel with "munten" in it. */
export function SaldoGetal({ munten }: { munten: number }) {
  return (
    <View className="flex-row items-center gap-4">
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        className="min-w-0 shrink text-[80px] font-bold leading-[88px] tracking-[-2px] text-ocean-tekst"
      >
        {munten}
      </Text>
      <MuntStapel />
    </View>
  );
}
