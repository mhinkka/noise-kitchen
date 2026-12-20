// A notice pinned to the top of the page, made without React: for when the app may no longer be
// able to render, such as after a script stalled the audio thread.

/** Shows text in a notice at the top of the page until it is dismissed. action: a further button. Returns a function that takes the notice away. */
export function showNotice(text: string, action?: { label: string; run(): void }): () => void {
  const box = document.createElement('div');
  box.className = 'page-notice';
  box.setAttribute('role', 'alert');
  const p = document.createElement('p');
  p.textContent = text;
  const close = document.createElement('button');
  close.textContent = 'Dismiss';
  close.onclick = () => box.remove();
  box.append(p);
  if (action) {
    const act = document.createElement('button');
    act.textContent = action.label;
    act.onclick = action.run;
    box.append(act);
  }
  box.append(close);
  document.body.append(box);
  return () => box.remove();
}
