import { Text, View } from 'react-native';

export interface AvatarProps {
  /** E.g. `lid.initialen` ("LV"). */
  initialen: string;
  /** accent background (the current user, `lid.is_ik`); otherwise lijn. */
  highlighted?: boolean;
  /** Size in px. Default 38. */
  size?: number;
}

/** Rounded-square initials avatar (Leden lists). */
export function Avatar({ initialen, highlighted = false, size = 38 }: AvatarProps) {
  return (
    <View
      className={`shrink-0 items-center justify-center rounded-xl ${highlighted ? 'bg-ocean-accent' : 'bg-ocean-lijn'}`}
      style={{ width: size, height: size }}
    >
      <Text className={`text-sm font-bold ${highlighted ? 'text-ocean-bg' : 'text-ocean-tekst'}`}>{initialen.slice(0, 2).toUpperCase()}</Text>
    </View>
  );
}
