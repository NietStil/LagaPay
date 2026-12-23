import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from './icon';
import { kleuren } from './kleuren';

export type ButtonVariant = 'primary' | 'light' | 'secondary' | 'outline' | 'danger' | 'definitief';
export type ButtonSize = 'sm' | 'md';

const VARIANT: Record<ButtonVariant, { box: string; text: string; tint: string }> = {
  // accent, dark text ("Munten terugstorten", "Kaart koppelen", "Koop ticket", "Delen")
  primary: { box: 'bg-ocean-accent', text: 'text-ocean-bg', tint: kleuren.bg },
  // white, dark text: the main action on a big card (Opwaarderen)
  light: { box: 'bg-ocean-tekst', text: 'text-ocean-bg', tint: kleuren.bg },
  // grey outline: the way out ("Annuleren") or a quiet second action on the page
  secondary: { box: 'border-[1.5px] border-ocean-rand', text: 'text-ocean-tekst', tint: kleuren.tekst },
  // teal outline: the second action next to a main one ("Delen")
  outline: { box: 'border-[1.5px] border-ocean-accent', text: 'text-ocean-tekst', tint: kleuren.tekst },
  // rose border, rose text ("Uitloggen")
  danger: { box: 'border-[1.5px] border-rose-300/50', text: 'text-rose-300', tint: kleuren.rose },
  // filled red: for what can't be undone ("Account definitief verwijderen", the red button of a pop-up)
  definitief: { box: 'bg-ocean-rood', text: 'text-ocean-tekst', tint: kleuren.tekst },
};

const SIZE: Record<ButtonSize, { box: string; text: string; icon: number }> = {
  // small one inside a row ("Delen")
  sm: { box: 'min-h-11 px-3.5 py-2 rounded-xl gap-1.5', text: 'text-sm', icon: 16 },
  // most buttons
  md: { box: 'min-h-[54px] px-3 py-3 rounded-2xl gap-2', text: 'text-[17px]', icon: 20 },
};

export interface ButtonProps {
  title: string;
  onPress?: () => void;
  /** Default 'primary'. */
  variant?: ButtonVariant;
  /** Default 'md'. */
  size?: ButtonSize;
  /** Icon left of the title, e.g. 'plus'. */
  icon?: IconName;
  /** Shows a spinner instead of the content and blocks presses. */
  loading?: boolean;
  disabled?: boolean;
  /** Stretch to the parent's width. Default: true for md, false for sm. */
  fullWidth?: boolean;
  /** Extra classes for the outer Pressable (layout only, e.g. "flex-1 max-w-[220px]"). */
  className?: string;
  accessibilityLabel?: string;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  fullWidth,
  className = '',
  accessibilityLabel,
}: ButtonProps) {
  const v = VARIANT[variant];
  const s = SIZE[size];
  const breed = fullWidth ?? size !== 'sm';
  const uit = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={uit}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: uit, busy: loading }}
      className={`flex-row items-center justify-center ${breed ? 'self-stretch' : 'self-start'} ${v.box} ${s.box} ${
        disabled && !loading ? 'opacity-50' : 'active:opacity-80'
      } ${className}`}
    >
      {loading ? (
        <View className="items-center justify-center" style={{ height: s.icon }}>
          <ActivityIndicator size="small" color={v.tint} />
        </View>
      ) : (
        <>
          {icon ? <Icon name={icon} size={s.icon} color={v.tint} strokeWidth={2.4} /> : null}
          <Text numberOfLines={1} className={`${v.text} ${s.text} font-bold`}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export type HeroButtonProps = Omit<ButtonProps, 'variant' | 'size'>;

/** White main button inside the HeroCard, e.g. `<HeroButton title="Opwaarderen" icon="plus" />`. */
export function HeroButton(props: HeroButtonProps) {
  return <Button {...props} variant="light" />;
}
