// Shows the pop-ups from meld / bevestig (lib/melding.ts) in LagaPay's style. Mounted once in the root layout.

import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { luisterNaarPopups, type Popup } from '@/lib/melding';

import { Button } from './button';

export function MeldingHost() {
  const [wachtrij, setWachtrij] = useState<Popup[]>([]);
  useEffect(() => luisterNaarPopups(setWachtrij), []);

  // One at a time: the next one opens when this one closes.
  const popup = wachtrij[0];
  if (!popup) return null;

  // Tapping outside or Android's back button: cancel for bevestig, OK for meld (it only has one button).
  const annuleer = () => popup.sluit(false);

  return (
    <Modal key={popup.id} visible transparent animationType="fade" onRequestClose={annuleer} statusBarTranslucent>
      {/* No accessibilityRole on the two Pressables: on web that would nest <button>s. */}
      <Pressable onPress={annuleer} className="flex-1 items-center justify-center bg-black/70 px-6">
        {/* Swallows presses so tapping the card doesn't close the pop-up. */}
        <Pressable
          onPress={() => {}}
          accessibilityViewIsModal
          className="w-full max-w-[340px] gap-5 rounded-3xl border border-zinc-800 bg-zinc-900 p-5"
        >
          <View className="gap-1.5">
            <Text accessibilityRole="header" className="text-lg font-bold text-zinc-50">
              {popup.titel}
            </Text>
            {popup.tekst ? <Text className="text-sm leading-5 text-zinc-400">{popup.tekst}</Text> : null}
          </View>

          {popup.annuleerLabel ? (
            <View className="flex-row gap-3">
              <Button title={popup.annuleerLabel} variant="secondary" onPress={annuleer} className="flex-1" />
              <Button
                title={popup.bevestigLabel}
                variant={popup.destructief ? 'danger' : 'primary'}
                onPress={() => popup.sluit(true)}
                className="flex-1"
              />
            </View>
          ) : (
            <Button title={popup.bevestigLabel} onPress={() => popup.sluit(true)} />
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
