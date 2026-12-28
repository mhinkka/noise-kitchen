// Saving files from the page: through the artifact's downloads capability where there is one, otherwise a plain download link.
import { ZipWriter } from '../core/zip';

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

/** A file inside a ZIP file. One that is a ZIP file under another ending, as a backup is, stays as it is. */
async function zipped(name: string, data: string | Blob): Promise<Blob> {
  const file = new Blob([data]), start = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (start[0] === 0x50 && start[1] === 0x4b) return file;
  const zip = new ZipWriter(new Date()), head = await zip.addBlob(name, file);
  return new Blob([head as BlobPart, file, zip.finish() as BlobPart]);
}

/**
 * Saves data as a file named filename. Rejects if the download was blocked or declined. Returns the name it was saved under: an artifact
 * saves only files of some kinds, not WAV or MIDI among them, so there the others go into a ZIP file.
 */
export async function saveFile(filename: string, data: string | Blob, type = 'application/octet-stream'): Promise<string> {
  const d = await downloads();
  if (d) {
    try { await d.save({ filename, data }); return filename; } catch (e) {
      if ((e as { code?: unknown } | null)?.code !== 'rejected_extension') throw e;
    }
    await d.save({ filename: `${filename}.zip`, data: await zipped(filename, data) });
    return `${filename}.zip`;
  }
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return filename;
}
