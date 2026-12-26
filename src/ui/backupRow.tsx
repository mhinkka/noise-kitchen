// Backup in Settings: a file of everything kept in this browser, and putting one back, which asks first as it cannot be undone.
import { useState } from 'react';
import { backupSummary, readBackup, writeBackup, type BackupContents } from '../core/backup';
import { timestamp } from '../core/fileName';
import { backups } from './backup';
import { chooseFiles } from './chooseFiles';
import { saveFile } from './download';
import type { Note } from './fileTab';

/** The file's ending: its own rather than .zip, which some browsers unpack as they save it. */
const ENDING = '.nkbackup';

/** The row with the buttons, and the question before a backup is put back. */
export function BackupRow() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  /** The backup chosen, while it is asked whether to put it back. */
  const [chosen, setChosen] = useState<{ file: string; contents: BackupContents } | null>(null);
  /** Does something that takes a while, and shows what it says or what went wrong. */
  const run = async (fn: () => Promise<Note | null>) => {
    setBusy(true);
    setNote(null);
    try { setNote(await fn()); } catch (e) { setNote({ t: e instanceof Error && e.message ? e.message : 'That did not work.', bad: true }); }
    setBusy(false);
  };
  const make = () => run(async () => {
    const made = new Date(), all = await backups.collect(made), name = `noise-kitchen-${timestamp(made)}${ENDING}`;
    const file = writeBackup(all);
    let saved: string;
    try { saved = await saveFile(name, file); } catch { return { t: 'The download was blocked or declined.', bad: true }; }
    const has = `Made ${saved}, with ${backupSummary(all)}.`;
    if (all.missed.includes('lists')) return { t: `${has} This browser would not let the app read your saved songs and instruments, so they are missing. Reload the page and try again.`, bad: true };
    return all.missed.includes('samples') ? { t: `${has} This browser would not let the app read its samples, so they are missing.`, bad: true } : { t: has };
  });
  const choose = async () => {
    const [f] = await chooseFiles();
    if (f) await run(async () => { setChosen({ file: f.name, contents: await readBackup(f) }); return null; });
  };
  const restore = () => run(async () => {
    await backups.restore(chosen!.contents);
    location.reload();
    return { t: 'Opening what was in the backup…' };
  });
  return (
    <fieldset className="set-row">
      <legend>Backup</legend>
      <p className="empty">Everything the app keeps in this browser, in one file: the open song, all you have saved, your samples and recordings, settings, and the assistant’s
        conversation (but never an API key). Browsers can delete what a page keeps, so make a backup now and then, or to move to another browser.</p>
      <div className="filebtns">
        <button disabled={busy} onClick={() => void make()}>Make a backup</button>
        <button disabled={busy} onClick={() => void choose()}>Restore a backup…</button>
      </div>
      {chosen && (
        <div className="set-ask" role="group" aria-label="Restore the backup?">
          <p><b>Replace everything here with this backup?</b></p>
          <p className="empty">{chosen.file}, made {chosen.contents.made.toLocaleString()}, has {backupSummary(chosen.contents)}. The song open now and all songs, instruments and settings
            kept in this browser are replaced, and Undo cannot bring them back: make a backup of them first if you may need them. Close other tabs with the app too.</p>
          <div className="filebtns">
            <button disabled={busy} onClick={() => void restore()}>Replace everything</button>
            <button disabled={busy} onClick={() => setChosen(null)}>Cancel</button>
          </div>
        </div>
      )}
      <p className={'empty' + (note?.bad ? ' bad' : '')} role="status">{busy ? 'Working…' : note?.t}</p>
    </fieldset>
  );
}
