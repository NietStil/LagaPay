// Remembers on this phone which evenementen I opened, newest first: the Evenementen tab shows the last one big.

import AsyncStorage from '@react-native-async-storage/async-storage';

const MAXIMUM = 20;
const sleutel = (gebruikerId: number) => `lagapay.geopend.${gebruikerId}`;

export async function leesGeopend(gebruikerId: number): Promise<number[]> {
  try {
    const waarde: unknown = JSON.parse((await AsyncStorage.getItem(sleutel(gebruikerId))) ?? '[]');
    return Array.isArray(waarde) ? waarde.filter((id): id is number => typeof id === 'number') : [];
  } catch {
    return [];
  }
}

export async function onthoudGeopend(gebruikerId: number, evenementId: number): Promise<void> {
  try {
    const rest = (await leesGeopend(gebruikerId)).filter((id) => id !== evenementId);
    await AsyncStorage.setItem(sleutel(gebruikerId), JSON.stringify([evenementId, ...rest].slice(0, MAXIMUM)));
  } catch {}
}
