// Shared LagaPay UI. Import from '@/components/lagapay'.

export { Avatar, type AvatarProps } from './avatar';
export {
  Button,
  HeroButton,
  type ButtonProps,
  type ButtonSize,
  type ButtonVariant,
  type HeroButtonProps,
} from './button';
export {
  Card,
  IconBox,
  InfoNote,
  ListRow,
  Tile,
  type CardProps,
  type CardRadius,
  type CardVariant,
  type IconBoxProps,
  type IconBoxVariant,
  type InfoNoteProps,
  type ListRowProps,
  type ListRowVariant,
  type TileProps,
} from './card';
export { HeroCard, type HeroCardProps, type HeroCardVariant } from './hero-card';
export { Icon, ICON_NAMES, type IconName, type IconProps } from './icon';
export { kleuren } from './kleuren';
export { MeldingHost } from './melding-host';
export { QrCode, type QrCodeProps } from './qr-code';
export { QrScanner, type QrScannerProps } from './qr-scanner';
export { ScanRingen, type ScanRingenProps } from './scan-ringen';
export { NfcScanStatus, type NfcScanStatusProps } from './nfc-scan-status';
export {
  Pill,
  StatusPill,
  type PillProps,
  type PillSize,
  type PillTone,
  type Status,
  type StatusPillProps,
} from './pill';
export {
  BackButton,
  Screen,
  ScreenHeader,
  TabTitle,
  goBack,
  type BackButtonProps,
  type ScreenHeaderProps,
  type ScreenProps,
} from './screen';
export { SectionLabel, type SectionLabelProps } from './section-label';
export {
  EvenementTabs,
  PersoonlijkGroepTabs,
  SegmentedTabs,
  WISSEL_PARAM,
  startTab,
  evenementTabHref,
  wisselEvenementTab,
  type EvenementTabPair,
  type EvenementTabsProps,
  type PersoonlijkGroep,
  type PersoonlijkGroepTabsProps,
  type SegmentedTabsProps,
} from './segmented-tabs';
export {
  EmptyState,
  ErrorBanner,
  ErrorState,
  LoadingState,
  type EmptyStateProps,
  type ErrorBannerProps,
  type ErrorStateProps,
  type LoadingStateProps,
} from './states';
export { LagaTabBar } from './tab-bar';
export { Timeline, type TimelineProps, type TimelineSection } from './timeline';
