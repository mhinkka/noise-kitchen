// Waiting for the page to be seen, for work that a hidden page would do slowly or wrongly, such as timing how heavy a rack is.

/** Resolves once the page is visible: at once if it is already. */
export const whenVisible = () => new Promise<void>(resolve => {
  if (document.visibilityState === 'visible') { resolve(); return; }
  const seen = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', seen);
    resolve();
  };
  document.addEventListener('visibilitychange', seen);
});
