import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

export interface SectionLabelProps {
  children: string;
  /** Teal link on the right, e.g. `{ label: 'Alles bekijken', onPress }`. */
  action?: { label: string; onPress: () => void };
  /** Other right-hand content (e.g. a second label "Gekocht · aandeel"). Ignored when `action` is set. */
  right?: ReactNode;
  /**
   * Space below the label. 8px above lists (default), 14px above timelines → pass 14.
   * Use 0 when the parent already has a gap.
   */
  spacing?: number;
}

/** 15px semibold zacht section heading with an optional right action. */
export function SectionLabel({ children, action, right, spacing = 8 }: SectionLabelProps) {
  return (
    <View className="flex-row items-center justify-between gap-3" style={{ marginBottom: spacing }}>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        className="shrink text-[15px] font-semibold text-ocean-zacht"
      >
        {children}
      </Text>
      {action ? (
        <Pressable onPress={action.onPress} accessibilityRole="link" hitSlop={8} className="active:opacity-70">
          <Text className="text-[15px] font-semibold text-ocean-accent">{action.label}</Text>
        </Pressable>
      ) : typeof right === 'string' ? (
        <Text className="text-[15px] font-semibold text-ocean-zacht">{right}</Text>
      ) : (
        (right ?? null)
      )}
    </View>
  );
}
