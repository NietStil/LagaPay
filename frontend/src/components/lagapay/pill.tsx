import { Text, View } from 'react-native';

export type PillTone = 'success' | 'neutral' | 'accent';
export type PillSize = 'sm' | 'md';

const TONE: Record<PillTone, { box: string; text: string }> = {
  // accent/15 / accent / accent (Open, Geldig, Actief)
  success: { box: 'bg-ocean-accent/15 border-ocean-accent', text: 'text-ocean-accent' },
  // lijn / lijn / tekst (Gesloten, Verlopen, "Incl. 20 munten")
  neutral: { box: 'bg-ocean-lijn border-ocean-lijn', text: 'text-ocean-tekst' },
  // accent/15 / accent / accent ("Voor: Persoonlijk", selected "Incl. 10 munten")
  accent: { box: 'bg-ocean-accent/15 border-ocean-accent', text: 'text-ocean-accent' },
};

const SIZE: Record<PillSize, { box: string; text: string }> = {
  // padding 3px 10px, 12px semibold (status pills)
  sm: { box: 'px-2.5 py-[3px]', text: 'text-xs' },
  // padding 6px 12px, 13px semibold ("Voor: Groep · Team Rood")
  md: { box: 'px-3 py-1.5', text: 'text-sm' },
};

export interface PillProps {
  label: string;
  /** Default 'neutral'. */
  tone?: PillTone;
  /** Default 'sm'. */
  size?: PillSize;
}

/** Rounded-full label with a colored border. For statuses use `StatusPill`. */
export function Pill({ label, tone = 'neutral', size = 'sm' }: PillProps) {
  return (
    <View className={`self-start rounded-full border ${TONE[tone].box} ${SIZE[size].box}`}>
      <Text numberOfLines={1} className={`font-semibold ${TONE[tone].text} ${SIZE[size].text}`}>
        {label}
      </Text>
    </View>
  );
}

export type Status = 'open' | 'geldig' | 'actief' | 'gesloten' | 'verlopen' | 'inactief';

const STATUS: Record<Status, { label: string; tone: PillTone }> = {
  open: { label: 'Open', tone: 'success' },
  geldig: { label: 'Geldig', tone: 'success' },
  actief: { label: 'Actief', tone: 'success' },
  gesloten: { label: 'Gesloten', tone: 'neutral' },
  verlopen: { label: 'Verlopen', tone: 'neutral' },
  inactief: { label: 'Inactief', tone: 'neutral' },
};

export interface StatusPillProps {
  /** Matches the API values: evenement open/gesloten, ticket geldig/verlopen, kaart actief/inactief/verlopen. */
  status: Status;
  /** Override the default Dutch label ("Open", "Gesloten", ...). */
  label?: string;
}

/** Green pill for open/geldig/actief, grey for gesloten/verlopen/inactief. */
export function StatusPill({ status, label }: StatusPillProps) {
  const s = STATUS[status];
  return <Pill label={label ?? s.label} tone={s.tone} />;
}
