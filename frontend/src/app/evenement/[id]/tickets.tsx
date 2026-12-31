// Screen 13 — Tickets kopen (Tickets.dc.html): join the queue, and when it's my turn choose how many of each ticket
// type and buy them in one go, within ten minutes. The tickets I can choose are held for me until then.
// Until Mollie exists, Afrekenen is a test betaling: the tickets (and their munten) are yours straight away,
// and the app opens "Mijn tickets" with their QR codes. Every ticket there has its own link to give it to a friend.
// It is also where an evenement link with tickets lands before you're a deelnemer: the status card on top
// says what's needed: buy a ticket, then have it scanned at the entrance (the scan makes you a deelnemer).

import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  ErrorState,
  Icon,
  IconBox,
  InfoNote,
  ListRow,
  LoadingState,
  Pill,
  Screen,
  ScreenHeader,
  kleuren,
} from '@/components/lagapay';
import { Beurt, Wachten } from '@/components/evenement/wachtrij';
import { useApiData } from '@/hooks/use-api-data';
import { deelnemen, foutmelding, getEvenementTickets, koopTickets, sluitAanInWachtrij, verlaatWachtrij } from '@/lib/api/lagapay';
import type { Deelname, EvenementBasis, EvenementTickets, TicketType } from '@/lib/api/types';
import { formatDatumTijd, formatEuro, formatMunten } from '@/lib/format';
import { bevestig, meld } from '@/lib/melding';

type TicketsResultaat = { soort: 'ok'; data: EvenementTickets } | { soort: 'geweigerd'; melding: string };

/** 403 (heeft_tickets off) is a normal outcome here, not a retryable error. */
async function laadTickets(evenementId: string): Promise<TicketsResultaat> {
  try {
    return { soort: 'ok', data: await getEvenementTickets(evenementId) };
  } catch (err: any) {
    if (err?.response?.status === 403) return { soort: 'geweigerd', melding: foutmelding(err) };
    throw err;
  }
}

export default function TicketsKopenScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, refreshing, reload, refresh, setData } = useApiData(() => laadTickets(id), [id]);
  // Chosen number per ticket id: nothing until I choose.
  const [gekozen, setGekozen] = useState<Record<number, number>>({});
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  const kop = (subtitle?: string) => <ScreenHeader title="Tickets" subtitle={subtitle} fallbackHref="/tickets" />;

  if (loading) {
    return (
      <Screen gap={20}>
        {kop()}
        <LoadingState />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen gap={20}>
        {kop()}
        <ErrorState message={error ?? ''} onRetry={reload} />
      </Screen>
    );
  }
  if (data.soort === 'geweigerd') {
    return (
      <Screen gap={20} onRefresh={refresh} refreshing={refreshing}>
        {kop()}
        <ErrorState title="Geen tickets te koop" message={data.melding} />
      </Screen>
    );
  }

  const { evenement, tickets, verkoop_start, verkoop_afgelopen, wachtrij, deelname } = data.data;
  const uitverkocht = tickets.length > 0 && tickets.every((t) => t.uitverkocht);
  const kanKopen = evenement.open && !verkoop_afgelopen && !verkoop_start && !uitverkocht;
  const aanDeBeurt = kanKopen && wachtrij?.status === 'kiest';

  if (tickets.length === 0 && !verkoop_start && !verkoop_afgelopen) {
    return (
      <Screen gap={20} onRefresh={refresh} refreshing={refreshing}>
        {kop(evenement.naam)}
        <DeelnameStatus evenement={evenement} deelname={deelname} />
        <EmptyState icon="ticket" title="Nog geen tickets" text="Er zijn nog geen tickets voor dit evenement." />
      </Screen>
    );
  }

  const zetAantal = (ticket: TicketType, n: number) =>
    setGekozen({ ...gekozen, [ticket.id]: Math.max(0, Math.min(ticket.max ?? 0, n)) });

  const bestelling = tickets
    .filter((t) => (gekozen[t.id] ?? 0) > 0)
    .map((t) => ({ id: t.id, aantal: gekozen[t.id] }));
  const aantalGekozen = bestelling.reduce((som, regel) => som + regel.aantal, 0);
  // In cents, so 3 × € 12,10 doesn't become € 36,300000000000004.
  const totaalCenten = tickets.reduce((som, t) => som + Math.round(Number(t.prijs) * 100) * (gekozen[t.id] ?? 0), 0);
  const inBezit = tickets.reduce((som, t) => som + t.aantal_gekocht, 0);

  const sluitAan = async () => {
    setBezig(true);
    setFout(null);
    setGekozen({});
    try {
      await sluitAanInWachtrij(id);
      setData(await laadTickets(id));
    } catch (err) {
      setFout(foutmelding(err, 'Aansluiten lukt niet. Probeer het opnieuw.'));
      reload();
    } finally {
      setBezig(false);
    }
  };

  const verlaat = async (titel: string) => {
    const zeker = await bevestig(
      titel,
      'Je plek en je gereserveerde tickets gaan naar de volgende. Wil je toch tickets, dan sluit je achteraan aan.',
      { bevestigLabel: titel, destructief: true },
    );
    if (!zeker) return;
    try {
      await verlaatWachtrij(id);
      setFout(null);
    } catch (err) {
      setFout(foutmelding(err));
    }
    setGekozen({});
    reload();
  };

  /** No longer my turn, or out of the queue: say why, and show what's for sale now. */
  const vervallen = (reden: string) => {
    setGekozen({});
    setFout(reden);
    reload();
  };

  const afrekenen = async () => {
    if (aantalGekozen === 0) return;
    setBezig(true);
    setFout(null);
    try {
      setData({ soort: 'ok', data: await koopTickets(id, bestelling) });
      setGekozen({});
      meld(
        aantalGekozen === 1 ? 'Ticket gekocht' : `${aantalGekozen} tickets gekocht`,
        'Testmodus: er is nog niet echt betaald.',
      );
      // Straight to the QR codes (each with its link for a friend).
      router.push(`/evenement/${id}/mijn-tickets`);
    } catch (err) {
      setFout(foutmelding(err, 'Afrekenen lukt niet. Probeer het opnieuw.'));
      // E.g. 409, my time is up: show where I am now.
      reload();
    } finally {
      setBezig(false);
    }
  };

  return (
    <Screen
      gap={20}
      onRefresh={refresh}
      refreshing={refreshing}
      footer={
        aanDeBeurt ? (
          <View className="flex-row items-center justify-between gap-4">
            <View>
              <Text className="text-sm text-ocean-zacht">
                {aantalGekozen > 0
                  ? `Totaal · ${aantalGekozen} ${aantalGekozen === 1 ? 'ticket' : 'tickets'}`
                  : 'Kies eerst een ticket'}
              </Text>
              <Text className="text-[22px] font-bold text-ocean-tekst">{formatEuro(totaalCenten / 100)}</Text>
            </View>
            <Button
              title="Afrekenen"
              className="max-w-[220px] flex-1"
              disabled={aantalGekozen === 0}
              loading={bezig}
              onPress={() => void afrekenen()}
            />
          </View>
        ) : kanKopen && !wachtrij ? (
          <Button title="Tickets kopen" loading={bezig} onPress={() => void sluitAan()} />
        ) : undefined
      }
    >
      {kop(evenement.naam)}

      {/* Not "Koop een ticket" when there's nothing to buy, nor "laat je ticket scannen" once the evenement has ended. */}
      {(kanKopen && !wachtrij) || (deelname.heeft_ticket && !verkoop_afgelopen) ? <DeelnameStatus evenement={evenement} deelname={deelname} /> : null}

      {inBezit > 0 ? (
        <ListRow
          icon="qr"
          title="Mijn tickets"
          subtitle={`${inBezit} ${inBezit === 1 ? 'ticket' : 'tickets'} · bekijk de QR-codes`}
          onPress={() => router.push(`/evenement/${id}/mijn-tickets`)}
        />
      ) : null}

      {fout ? <ErrorBanner message={fout} /> : null}

      {aanDeBeurt ? (
        <Beurt
          secondenOver={wachtrij.seconden_over}
          onVoorbij={() => vervallen('Je tijd is om, dus je tickets zijn weer vrijgegeven. Sluit opnieuw aan om tickets te kopen.')}
        />
      ) : null}

      {/* Nothing for sale yet, or no more: one clear message instead of the ticket types. */}
      {verkoop_afgelopen ? (
        <EmptyState
          icon="info"
          title="Dit evenement is afgelopen"
          text={`Het eindigde op ${formatDatumTijd(evenement.eind_datum)}. Je kunt geen tickets meer kopen.`}
        />
      ) : evenement.open && verkoop_start ? (
        <EmptyState
          icon="ticket"
          title="De ticketverkoop is nog niet gestart"
          text={`Tickets zijn te koop vanaf ${formatDatumTijd(verkoop_start)}.`}
        />
      ) : evenement.open && uitverkocht ? (
        <EmptyState icon="ticket" title="Uitverkocht" text="Er zijn geen tickets meer voor dit evenement." />
      ) : kanKopen && wachtrij?.status === 'wacht' ? (
        <Wachten
          evenementId={id}
          plaats={wachtrij.plaats}
          vraagOver={wachtrij.vraag_over}
          onKlaar={(nieuw) => {
            if (nieuw) {
              setFout(null);
              reload();
            } else {
              vervallen('Je plek in de wachtrij is vervallen. Sluit opnieuw aan om tickets te kopen.');
            }
          }}
          onVerlaat={() => void verlaat('Wachtrij verlaten')}
        />
      ) : (
        <>
          {evenement.open ? null : (
            <InfoNote>Dit evenement is gesloten. Je kunt geen tickets meer kopen.</InfoNote>
          )}
          <View className="gap-3">
            {tickets.map((ticket) => (
              <TicketKaart
                key={ticket.id}
                ticket={ticket}
                aantal={gekozen[ticket.id] ?? 0}
                onAantal={aanDeBeurt && ticket.max ? (n) => zetAantal(ticket, n) : undefined}
              />
            ))}
          </View>
          {aanDeBeurt ? (
            <Button title="Stoppen met kopen" variant="secondary" onPress={() => void verlaat('Stoppen met kopen')} />
          ) : kanKopen ? (
            <Text className="text-center text-sm text-ocean-zacht">Is het druk? Dan kom je eerst in de wachtrij.</Text>
          ) : null}
        </>
      )}
    </Screen>
  );
}

/**
 * What stands between me and taking part: no ticket yet, or a ticket that wasn't scanned at the entrance yet.
 * The scan makes me a deelnemer; "Deelnemen" is only a fallback when that didn't happen.
 * Nothing for deelnemers, and nothing for a gesloten evenement (that has its own note).
 */
function DeelnameStatus({ evenement, deelname }: { evenement: EvenementBasis; deelname: Deelname }) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  if (deelname.is_deelnemer || !evenement.open) return null;

  if (!deelname.heeft_ticket) {
    return (
      <InfoNote icon="ticket">
        Koop een ticket om mee te doen. Bij de ingang wordt je ticket gescand, daarna doe je mee en kun je munten kopen.
      </InfoNote>
    );
  }

  if (!deelname.kan_deelnemen) {
    return (
      <Card className="flex-row items-center gap-3 p-4">
        <IconBox icon="check" variant="accent" />
        <View className="min-w-0 flex-1">
          <Text className="text-[17px] font-semibold text-ocean-tekst">Je hebt een ticket</Text>
          <Text className="mt-0.5 text-sm text-ocean-zacht">
            Laat je ticket scannen bij de ingang. Daarna doe je mee en kun je munten kopen.
          </Text>
        </View>
      </Card>
    );
  }

  const doeMee = async () => {
    setBezig(true);
    setFout(null);
    try {
      await deelnemen(evenement.id);
      router.replace(`/evenement/${evenement.id}`);
    } catch (err) {
      setFout(foutmelding(err, 'Deelnemen lukt niet. Probeer het opnieuw.'));
      setBezig(false);
    }
  };

  return (
    <Card className="gap-4 p-4">
      <View className="flex-row items-center gap-3">
        <IconBox icon="check" variant="accent" />
        <View className="min-w-0 flex-1">
          <Text className="text-[17px] font-semibold text-ocean-tekst">Je ticket is gescand</Text>
          <Text className="mt-0.5 text-sm text-ocean-zacht">Doe mee om je munten en kaart te gebruiken.</Text>
        </View>
      </View>
      {fout ? <ErrorBanner message={fout} /> : null}
      <Button title="Deelnemen" variant="light" onPress={() => void doeMee()} loading={bezig} />
    </Card>
  );
}

interface TicketKaartProps {
  ticket: TicketType;
  /** How many I'm about to buy. */
  aantal: number;
  /** Undefined when it can't be bought (not my turn, or uitverkocht). */
  onAantal?: (aantal: number) => void;
}

/** Ticket type card: naam + prijs, then a divider with the munten pill, how many I have, and the −/+ counter. */
function TicketKaart({ ticket, aantal, onAantal }: TicketKaartProps) {
  const gekozen = aantal > 0;

  return (
    <View
      className={`gap-3 rounded-[18px] border-[1.5px] bg-ocean-vlak px-4 py-3.5 ${
        gekozen ? 'border-ocean-accent' : 'border-ocean-vlak'
      }`}
    >
      {/* items-center instead of the design's flex-start: there is no description line under the naam. */}
      <View className="flex-row items-center justify-between gap-3">
        <Text className="min-w-0 flex-1 text-[17px] font-semibold text-ocean-tekst">{ticket.naam}</Text>
        <Text className="text-xl font-bold text-ocean-tekst">{formatEuro(ticket.prijs)}</Text>
      </View>
      <View className="min-h-11 flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-x-3 gap-y-1.5">
          {ticket.munten ? (
            <Pill label={`Incl. ${formatMunten(ticket.munten)}`} tone={gekozen ? 'accent' : 'neutral'} />
          ) : null}
          {ticket.aantal_gekocht > 0 ? (
            <View className="flex-row items-center gap-1.5">
              <Icon name="check" size={16} color={kleuren.accent} />
              <Text className="text-sm font-semibold text-ocean-accent">Je hebt er {ticket.aantal_gekocht}</Text>
            </View>
          ) : null}
          {ticket.uitverkocht ? (
            <Pill label="Uitverkocht" tone="neutral" />
          ) : ticket.over !== null ? (
            <Text className="text-sm font-semibold text-ocean-geel">Nog {ticket.over} over</Text>
          ) : ticket.max !== null ? (
            <Text className="text-sm text-ocean-zacht">Maximaal {ticket.max}</Text>
          ) : null}
        </View>
        {onAantal ? <Teller naam={ticket.naam} aantal={aantal} onAantal={onAantal} max={ticket.max ?? 0} /> : null}
      </View>
    </View>
  );
}

function Teller({
  naam,
  aantal,
  onAantal,
  max,
}: {
  naam: string;
  aantal: number;
  onAantal: (aantal: number) => void;
  max: number;
}) {
  return (
    <View className="flex-row items-center gap-2.5">
      <TellerKnop icon="minus" label={`Eén ${naam} minder`} disabled={aantal <= 0} onPress={() => onAantal(aantal - 1)} />
      <Text
        accessibilityLabel={`${aantal} × ${naam}`}
        accessibilityLiveRegion="polite"
        className={`min-w-[22px] text-center text-[17px] font-bold ${aantal > 0 ? 'text-ocean-tekst' : 'text-ocean-zacht'}`}
      >
        {aantal}
      </Text>
      <TellerKnop
        icon="plus"
        label={`Eén ${naam} meer`}
        disabled={aantal >= max}
        onPress={() => onAantal(aantal + 1)}
      />
    </View>
  );
}

function TellerKnop({ icon, label, disabled, onPress }: { icon: 'minus' | 'plus'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`h-11 w-11 items-center justify-center rounded-xl border-[1.5px] border-ocean-rand ${
        disabled ? 'opacity-30' : 'active:opacity-70'
      }`}
    >
      <Icon name={icon} size={18} color={kleuren.tekst} />
    </Pressable>
  );
}
