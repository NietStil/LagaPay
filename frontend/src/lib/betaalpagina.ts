// Mollie's checkout page, in a browser on top of the app.

import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

export function openBetaalpagina(url: string): void {
  // No in-app browser available: the normal one.
  WebBrowser.openBrowserAsync(url).catch(() => Linking.openURL(url).catch(() => {}));
}

/** iOS keeps its browser on top of the app until we close it. Android closes it itself, web uses a tab. */
export function sluitBetaalpagina(): void {
  if (Platform.OS !== 'ios') return;
  // There may be none open.
  Promise.resolve(WebBrowser.dismissBrowser()).catch(() => {});
}
