import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from './icon';
import { kleuren } from './kleuren';

// ---------------------------------------------------------------------------------------------
// Card

export type CardVariant = 'default' | 'muted' | 'raised' | 'dashed';

const CARD_VARIANT: Record<CardVariant, string> = {
  // most cards
  default: 'bg-ocean-vlak',
  // bg / lijn border (closed evenement on the Evenementen tab)
  muted: 'bg-ocean-bg border border-ocean-lijn',
  // lijn / rand border (Bankkaart)
  raised: 'bg-ocean-lijn border border-ocean-rand',
  // bg / 1.5px dashed rand (empty kaart slot)
  dashed: 'bg-ocean-bg border-[1.5px] border-dashed border-ocean-rand',
};

export interface CardProps {
  children: ReactNode;
  /** Default 'default'. */
  variant?: CardVariant;
  /** Makes the card pressable (pressed = 80% opacity). */
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Padding / layout classes, e.g. "px-4 py-3.5 gap-3" or "overflow-hidden" for divided lists. No padding by default. */
  className?: string;
}

/** Surface with 18px corners. Put divided rows (`ListRow variant="inset"`) inside with `className="overflow-hidden"`. */
export function Card({
  children,
  variant = 'default',
  onPress,
  accessibilityLabel,
  className = '',
}: CardProps) {
  const klassen = `${CARD_VARIANT[variant]} rounded-[18px] ${className}`;
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        className={`${klassen} active:opacity-80`}
      >
        {children}
      </Pressable>
    );
  }
  return <View className={klassen}>{children}</View>;
}

// ---------------------------------------------------------------------------------------------
// IconBox

export type IconBoxVariant = 'dark' | 'raised' | 'accent' | 'muted';

const ICONBOX_VARIANT: Record<IconBoxVariant, { box: string; color: string }> = {
  // bg bg, accent icon (inside vlak cards: tiles, Groepskaart row)
  dark: { box: 'bg-ocean-bg', color: kleuren.accent },
  // vlak bg, accent icon (on the page background: "Evenement toevoegen")
  raised: { box: 'bg-ocean-vlak', color: kleuren.accent },
  // accent/15 bg, accent border, accent icon (kaarten: permanente kaart, gekoppelde kaart)
  accent: { box: 'bg-ocean-accent/15 border border-ocean-accent', color: kleuren.accent },
  // vlak bg, zacht icon (empty states)
  muted: { box: 'bg-ocean-vlak', color: kleuren.zacht },
};

export interface IconBoxProps {
  icon: IconName;
  /** Default 'dark'. */
  variant?: IconBoxVariant;
  /** Box size in px. Design: 40 (rows/tiles), 44 (kaart slot), 52 (empty state). Default 40. */
  size?: number;
  /** Icon size. Default: 20 for 40px boxes, 22 for 44, 26 for 52+. */
  iconSize?: number;
  /** Override the icon color (hex). */
  color?: string;
}

/** Square icon container (rounded 12px, 16px from 52px up). */
export function IconBox({ icon, variant = 'dark', size = 40, iconSize, color }: IconBoxProps) {
  const v = ICONBOX_VARIANT[variant];
  const grootte = iconSize ?? (size >= 52 ? 26 : size >= 44 ? 22 : 20);
  return (
    <View
      className={`shrink-0 items-center justify-center ${v.box}`}
      style={{ width: size, height: size, borderRadius: size >= 52 ? 16 : 12 }}
    >
      <Icon name={icon} size={grootte} color={color ?? v.color} />
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// ListRow

export type ListRowVariant = 'card' | 'plain' | 'inset';

const ROW_VARIANT: Record<ListRowVariant, string> = {
  // own card, like DatumRij (Kaart row of an evenement)
  card: 'min-h-[68px] bg-ocean-vlak rounded-[18px] px-4 py-2.5',
  // no background, bottom divider, padding-bottom 16 ("Evenement toevoegen" on the Evenementen tab)
  plain: 'pb-4 border-b border-ocean-lijn',
  // row inside a <Card className="overflow-hidden">: padding 12/16, divider unless `last`
  inset: 'min-h-[60px] px-4 py-2.5',
};

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Render the subtitle in a monospace font (UIDs: "UID ···· 7D31"). */
  subtitleMono?: boolean;
  /** Icon in an IconBox on the left. */
  icon?: IconName;
  /** IconBox variant. Default: 'raised' for variant="plain", otherwise 'dark'. */
  iconVariant?: IconBoxVariant;
  /** Custom left element instead of `icon` (e.g. `<Avatar />`). */
  leading?: ReactNode;
  /** Right element (pill, amount, button). Replaces the chevron. */
  right?: ReactNode;
  /** Show the chevron-right. Default: true when `onPress` is set and there's no `right`. */
  chevron?: boolean;
  onPress?: () => void;
  /** Default 'card'. */
  variant?: ListRowVariant;
  /** variant="inset": hides the bottom divider (last row of the card). */
  last?: boolean;
}

/** Icon box + title/subtitle + chevron (or `right`), optionally pressable. */
export function ListRow({
  title,
  subtitle,
  subtitleMono = false,
  icon,
  iconVariant,
  leading,
  right,
  chevron,
  onPress,
  variant = 'card',
  last = false,
}: ListRowProps) {
  const toonChevron = chevron ?? (!!onPress && !right);
  const divider = variant === 'inset' && !last ? 'border-b border-ocean-lijn' : '';
  const klassen = `flex-row items-center gap-3 ${ROW_VARIANT[variant]} ${divider}`;

  const inhoud = (
    <>
      {leading ?? (icon ? <IconBox icon={icon} variant={iconVariant ?? (variant === 'plain' ? 'raised' : 'dark')} /> : null)}
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[17px] font-semibold text-ocean-tekst">
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className={`text-sm text-ocean-zacht ${subtitleMono ? 'font-mono' : ''}`}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View className="shrink-0">{right}</View> : null}
      {toonChevron ? <Icon name="chevron-right" size={18} color={kleuren.zacht} /> : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" className={`${klassen} active:opacity-70`}>
        {inhoud}
      </Pressable>
    );
  }
  return <View className={klassen}>{inhoud}</View>;
}

// ---------------------------------------------------------------------------------------------
// Tile

export interface TileProps {
  icon: IconName;
  label: string;
  onPress?: () => void;
}

/**
 * Grid tile (Betalen / Kaarten on the evenement page): vlak, radius 18, padding 14, icon box + 15px label.
 * Takes `flex-1`; put two in `<View className="flex-row gap-3">`.
 */
export function Tile({ icon, label, onPress }: TileProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="min-w-0 flex-1 flex-row items-center gap-3 rounded-[18px] bg-ocean-vlak p-3.5 active:opacity-80"
    >
      <IconBox icon={icon} variant="dark" />
      <Text numberOfLines={1} className="shrink text-[15px] font-semibold text-ocean-tekst">
        {label}
      </Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------
// InfoNote

export interface InfoNoteProps {
  /** Default 'info'. Design uses 'link' (Toevoegen), 'info' (kaarten), 'lock' (Opwaarderen). */
  icon?: IconName;
  children: ReactNode;
}

/** Explanatory note: vlak card, accent icon, 14px tekst text. Strings are wrapped in Text. */
export function InfoNote({ icon = 'info', children }: InfoNoteProps) {
  return (
    <View className="flex-row gap-3 rounded-[18px] bg-ocean-vlak px-4 py-3.5">
      <View className="mt-px">
        <Icon name={icon} size={20} color={kleuren.accent} />
      </View>
      {typeof children === 'string' ? (
        <Text className="flex-1 text-sm leading-5 text-ocean-tekst">{children}</Text>
      ) : (
        <View className="flex-1">{children}</View>
      )}
    </View>
  );
}
