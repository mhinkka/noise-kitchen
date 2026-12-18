// Saving files from the page: through the artifact's downloads capability where there is one, otherwise a plain download link.

type Downloads = { save(o: { filename: string; data: string | Blob }): Promise<unknown> };
type ClaudeWin = { claude?: { use?(n: string): Promise<unknown> } };

let capability: Promise<Downloads | null> | null = null;

/** The downloads capability of a published artifact, or null on an ordinary page. Asked for once. */
function downloads(): Promise<Downloads | null> {
  capability ??= (window as ClaudeWin).claude?.use?.('downloads').then(d => (d as Downloads) ?? null, () => null) ?? Promise.resolve(null);
  return capability;
}

/** Starts asking for the downloads capability early, so a later save is not delayed. */
export function prepareDownloads() { void downloads(); }

/** Saves data as a file named filename. Rejects if the download was blocked or declined. */
export async function saveFile(filename: string, data: string | Blob, type = 'application/octet-stream') {
  const d = await downloads();
  if (d) { await d.save({ filename, data }); return; }
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
