export type Apparaat = 'android' | 'ios' | 'anders';

export function apparaat(): Apparaat {
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) return 'android';
    // iPadOS reports itself as a Mac, but has touch.
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    return 'anders';
}

/**
 * Android: an intent link opens the app when it's installed; when it isn't, Chrome goes to the fallback URL itself.
 */
export function androidLink(appLink: string, androidPackage: string, fallback: string): string {
    const [scheme, pad] = appLink.split('://');
    return `intent://${pad}#Intent;scheme=${scheme};package=${androidPackage};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
}
