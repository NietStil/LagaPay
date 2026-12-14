import { useState, type ComponentProps } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { kleuren } from '@/components/lagapay';

type WachtwoordVeldProps = ComponentProps<typeof TextInput> & {
  label: string;
  hint?: string;
  fout?: string;
};

/** Password input in the login screen's style (uppercase label, rounded-2xl box) with a Toon/Verberg toggle. */
export function WachtwoordVeld({ label, hint, fout, ...input }: WachtwoordVeldProps) {
  const [zichtbaar, setZichtbaar] = useState(false);
  const [focus, setFocus] = useState(false);
  const rand = fout ? 'border-rose-800' : focus ? 'border-purple-700' : 'border-zinc-800';

  return (
    <View>
      <Text className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">{label}</Text>
      <View className="justify-center">
        <TextInput
          returnKeyType="next"
          {...input}
          accessibilityLabel={label}
          placeholder="••••••••"
          placeholderTextColor={kleuren.zinc500}
          selectionColor={kleuren.purple300}
          secureTextEntry={!zichtbaar}
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          className={`w-full rounded-2xl border bg-zinc-900 py-4 pl-4 pr-20 text-base text-white ${rand}`}
          // Web: no browser focus ring; the border shows the focus instead.
          style={{ outlineWidth: 0 }}
        />
        <Pressable
          onPress={() => setZichtbaar((z) => !z)}
          accessibilityRole="button"
          accessibilityLabel={zichtbaar ? `${label} verbergen` : `${label} tonen`}
          hitSlop={8}
          className="absolute right-4 p-2 active:opacity-70"
        >
          <Text className="text-xs font-medium text-zinc-400">{zichtbaar ? 'Verberg' : 'Toon'}</Text>
        </Pressable>
      </View>
      {fout ? (
        <Text className="mt-2 text-[13px] text-rose-300">{fout}</Text>
      ) : hint ? (
        <Text className="mt-2 text-[13px] text-zinc-400">{hint}</Text>
      ) : null}
    </View>
  );
}
