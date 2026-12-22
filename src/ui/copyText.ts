// Puts a text on the clipboard, also where the page may not use the browser's clipboard, as inside another site's frame.

/** The old way: copies the selection of a field made for it, and gives the focus back. Works only right after a click or a key. */
function copyBySelection(text: string): boolean {
  const field = document.createElement('textarea'), had = document.activeElement;
  field.value = text;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.append(field);
  field.select();
  let done = false;
  try { done = document.execCommand('copy'); } catch { /* not possible here either */ }
  field.remove();
  if (had instanceof HTMLElement) had.focus({ preventScroll: true });
  return done;
}

/** Copies a text. Resolves to whether it worked. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return copyBySelection(text); }
}
