// What kind of device the app runs on, where audio behaves differently.

/** Whether this is an iPhone or iPad (iPadOS Safari calls itself a Mac, but has a touch screen); false outside a browser. */
export function isAppleTouch(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}
