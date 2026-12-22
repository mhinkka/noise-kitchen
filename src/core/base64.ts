// Bytes as base64 text and back, for files and links that hold only text, and for what is sent to the assistant.

/** Bytes as base64. Made in pieces, as a call takes only so many arguments. */
export function bytesToBase64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The bytes of a base64 text. Throws if it is none. */
export function base64ToBytes(b64: string): Uint8Array {
  const s = atob(b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
