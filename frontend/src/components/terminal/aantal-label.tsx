import { Text, View } from 'react-native';

/** "2×" badge of a bestelling line (bg, lijn border, radius 8). */
export function AantalLabel({ aantal }: { aantal: number }) {
  return (
    <View className="h-[26px] min-w-[30px] items-center justify-center rounded-lg border border-ocean-lijn bg-ocean-bg px-1">
      <Text className="text-sm font-bold text-ocean-tekst">{aantal}×</Text>
    </View>
  );
}
