import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { TekstVeld, type TekstVeldProps } from './tekst-veld';

/** `TekstVeld` for a wachtwoord, with a Toon/Verberg button. */
export function WachtwoordVeld({ label, ...input }: Omit<TekstVeldProps, 'rechts'>) {
  const [zichtbaar, setZichtbaar] = useState(false);

  return (
    <TekstVeld
      returnKeyType="next"
      placeholder="••••••••"
      {...input}
      label={label}
      secureTextEntry={!zichtbaar}
      autoCapitalize="none"
      autoCorrect={false}
      rechts={
        <Pressable
          onPress={() => setZichtbaar((z) => !z)}
          accessibilityRole="button"
          accessibilityLabel={zichtbaar ? `${label} verbergen` : `${label} tonen`}
          className="min-h-11 justify-center px-3 active:opacity-70"
        >
          <Text className="text-sm font-semibold text-ocean-accent">{zichtbaar ? 'Verberg' : 'Toon'}</Text>
        </Pressable>
      }
    />
  );
}
