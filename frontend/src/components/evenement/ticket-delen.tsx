// "Geef aan een vriend" on a ticket card (Mijn tickets): makes a new link for exactly this ticket and opens the share
// sheet with a preset message. The backend only keeps the hash of the link's code, so the link exists only in that
// message: it can't be shown again, and sharing again makes a new link (the previous one stops working).

import { useState } from 'react';
import { Text, View } from 'react-native';

import { deelLink } from '@/components/evenement/uitnodigingslink';
import { Button } from '@/components/lagapay';
import { deelTicket, foutmelding } from '@/lib/api/lagapay';
import { meld } from '@/lib/melding';

export interface TicketDelenKnopProps {
  evenementId: number | string;
  ticketId: number;
  ticketNaam: string;
  evenementNaam: string;
}

/** The text in the share sheet; the friend taps the link to claim the ticket. */
export function ticketBericht(ticketNaam: string, evenementNaam: string, link: string): string {
  return `Ik geef je mijn ticket "${ticketNaam}" voor ${evenementNaam}! Tik op de link om het op te halen in de LagaPay-app: ${link}`;
}

export function TicketDelenKnop({ evenementId, ticketId, ticketNaam, evenementNaam }: TicketDelenKnopProps) {
  const [bezig, setBezig] = useState(false);

  const delen = async () => {
    setBezig(true);
    try {
      const { link } = await deelTicket(evenementId, ticketId);
      await deelLink(link, ticketBericht(ticketNaam, evenementNaam, link));
    } catch (err) {
      // 409 used in the meantime, 422 gesloten.
      meld('Delen lukt niet', foutmelding(err, 'Probeer het opnieuw.'));
    } finally {
      setBezig(false);
    }
  };

  return (
    <View className="w-full gap-2">
      <Button title="Geef aan een vriend" icon="share" variant="outline" loading={bezig} onPress={() => void delen()} />
      <Text className="text-center text-sm text-ocean-zacht">
        Je vriend krijgt dit ticket via de link in je bericht. Deel je opnieuw, dan werkt de vorige link niet meer.
      </Text>
    </View>
  );
}
