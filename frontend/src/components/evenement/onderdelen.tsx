// Pieces shared by the evenement Persoonlijk and Groep pages (src/app/evenement/[id]/index.tsx and groep.tsx).

import { Text, View } from 'react-native';
import { router } from 'expo-router';

import {
  EvenementTabs,
  HeroButton,
  Icon,
  ListRow,
  ScreenHeader,
  StatusPill,
  kleuren,
  type PersoonlijkGroep,
} from '@/components/lagapay';
import type { EvenementBasis, Kaart, KaartStatus } from '@/lib/api/types';
import { formatDatumBereik, maskUid } from '@/lib/format';
import { nietBeschikbaar } from '@/lib/melding';

export interface EvenementKopProps {
  evenementId: string;
  /** Leave out while loading, after an error or while redirecting to Groep: only the back button is shown. */
  evenement?: EvenementBasis;
  actief: PersoonlijkGroep;
}

const KAART_STATUS: Record<KaartStatus, string> = {
  actief: 'Actief',
  verlopen: 'Verlopen',
  inactief: 'Inactief',
};

function kaartOmschrijving(kaart: Kaart | null): string {
  if (!kaart) return 'Nog niet gekoppeld';
  return `${maskUid(kaart.uid_laatste4)} · ${KAART_STATUS[kaart.status]}`;
}

/**
 * Header (naam, datums, "Gesloten" when it is) and the Persoonlijk | Groep tabs. Without `evenement` (loading,
 * error, or still finding out whether the evenement opens on Persoonlijk or Groep) only the back button shows, so
 * the tabs never flip from Persoonlijk to Groep.
 */
export function EvenementKop({ evenementId, evenement, actief }: EvenementKopProps) {
  if (!evenement) {
    return <ScreenHeader backLabel="Terug naar evenementen" />;
  }

  return (
    <>
      <ScreenHeader
        title={evenement.naam}
        subtitle={formatDatumBereik(evenement.start_datum, evenement.eind_datum)}
        right={evenement.open ? undefined : <StatusPill status="gesloten" />}
        backLabel="Terug naar evenementen"
      />
      <EvenementTabs evenementId={evenementId} pair="overzicht" active={actief} />
    </>
  );
}

/** My kaart of this evenement (null = none linked), under the saldo on both tabs. Only for an open evenement. */
export function KaartRij({ evenementId, kaart, actief }: { evenementId: string; kaart: Kaart | null; actief: PersoonlijkGroep }) {
  return (
    <ListRow
      icon="card"
      title="Kaart"
      subtitle={kaartOmschrijving(kaart)}
      onPress={() => router.push(`/evenement/${evenementId}/koppelen${actief === 'groep' ? '?terug=groep' : ''}`)}
    />
  );
}

export interface TerugstortKnopProps {
  /** Button label, e.g. "Munten terugstorten". Also the subject of the "nog niet beschikbaar" message. */
  title: string;
  /** Small centered line under the button. */
  notitie: string;
}

/** "Munten terugstorten" / "Aandeel terugstorten" inside the HeroCard of a gesloten evenement. */
export function TerugstortKnop({ title, notitie }: TerugstortKnopProps) {
  return (
    <View>
      <HeroButton title={title} onPress={() => nietBeschikbaar(title)} />
      <Text className="mt-2.5 text-center text-sm text-ocean-zacht">{notitie}</Text>
    </View>
  );
}

/** Shown in the HeroCard of a gesloten evenement that doesn't have `munten_terugstorten`. */
export function GeenTerugstortNotitie() {
  return (
    <View className="flex-row items-center gap-2">
      <Icon name="info" size={16} color={kleuren.zacht} />
      <Text className="flex-1 text-sm text-ocean-zacht">Dit evenement stort geen munten terug.</Text>
    </View>
  );
}
