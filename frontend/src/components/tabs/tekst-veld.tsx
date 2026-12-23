import { useState, type ComponentProps, type ReactNode } from 'react';
import { Text, TextInput, View } from 'react-native';

import { kleuren } from '@/components/lagapay';

export type TekstVeldProps = ComponentProps<typeof TextInput> & {
  label: string;
  hint?: string;
  /** Error under the field; also turns the border red. */
  fout?: string;
  /** Something on top of the right end of the field, e.g. the Toon/Verberg button of a wachtwoord. */
  rechts?: ReactNode;
};

/** Labelled text input: 15px label above it, 54px high box whose border shows focus and errors. */
export function TekstVeld({ label, hint, fout, rechts, ...input }: TekstVeldProps) {
  const [focus, setFocus] = useState(false);
  const rand = fout ? 'border-rose-300' : focus ? 'border-ocean-accent' : 'border-ocean-rand';

  return (
    <View>
      <Text className="mb-2 text-[15px] font-semibold text-ocean-zacht">{label}</Text>
      <View className="justify-center">
        <TextInput
          {...input}
          accessibilityLabel={label}
          placeholderTextColor={kleuren.zacht}
          selectionColor={kleuren.accent}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          className={`min-h-[54px] w-full rounded-2xl border bg-ocean-vlak py-3.5 pl-4 text-base text-ocean-tekst ${
            rechts ? 'pr-24' : 'pr-4'
          } ${rand}`}
          // Web: no browser focus ring; the border shows the focus instead.
          style={{ outlineWidth: 0 }}
        />
        {rechts ? <View className="absolute right-1">{rechts}</View> : null}
      </View>
      {fout ? (
        <Text className="mt-2 text-sm text-rose-300">{fout}</Text>
      ) : hint ? (
        <Text className="mt-2 text-sm text-ocean-zacht">{hint}</Text>
      ) : null}
    </View>
  );
}
