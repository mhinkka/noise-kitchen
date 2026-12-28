// What the Export audio dialogs for a rack and for a song share: the file format, rendering with a progress
// bar and a Cancel button, checking how loud it is and bringing it to a usual loudness, and saving the file.
import { useEffect, useRef, useState } from 'react';
import { RenderCancelled, type RenderOptions } from '../audio/offline';
import { encodeSound } from '../audio/Recorder';
import { finished, master } from '../audio/masteringDesk';
import { LEVELS, targetOf, type LevelId, type Mastered } from '../core/mastering';
import { exportName } from '../core/fileName';
import { secondsOf, type Sound } from '../core/sound';
import { ZipWriter } from '../core/zip';
import { extension, FORMATS, loadRecSettings, saveRecSettings, type RecFormat } from '../audio/recordSettings';
import { prepareDownloads, saveFile } from './download';
import { loadLevel, saveLevel } from './exportSettings';
import { LoudnessReport } from './loudnessReport';

/** What was rendered last, and how high its mix peaked before the limiter: kept while the dialog is open, so that a file checked is saved without rendering it again. */
interface Rendered { part: string; sound: Sound; mixPeak: number }
/** What the check found, of what part and for which loudness. */
interface Checked { part: string; level: LevelId; mono: boolean; mixPeak: number; result: Mastered }

/** One of several sounds to be saved together, with the name of its file. */
export interface Take { name: string; render(o: RenderOptions): Promise<Sound> }

/**
 * An Export audio dialog. noun: what is rendered, "song" or "instrument"; name: its name, for the file's. about: what it does, at the top; length: the controls for what to render;
 * children: remarks under them. Both get whether a render is under way. seconds: how long the file will be,
 * or 0 while nothing can be rendered; render makes its sound, and part tells one choice of what to render from another. takes: sounds to make in its place, saved as files of their own in one ZIP file.
 */
export function RenderDialog({ title, noun, name: what, about, length, children, seconds, part, sampleRate, render, takes, onClose }: {
  title: string; noun: string; name: string; about: string; length(busy: boolean): React.ReactNode; children(busy: boolean): React.ReactNode;
  seconds: number; part: string; sampleRate: number; render(o: RenderOptions): Promise<Sound>; takes?: Take[]; onClose(): void;
}) {
  const [format, setFormatNow] = useState<RecFormat>(() => loadRecSettings().format);
  const setFormat = (f: RecFormat) => { setFormatNow(f); saveRecSettings({ ...loadRecSettings(), format: f }); };
  const [progress, setProgress] = useState<number | 'levels' | null>(null);
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const cancel = useRef(false);
  const busy = progress !== null;
  const [level, setLevelNow] = useState(loadLevel), [checked, setChecked] = useState<Checked | null>(null);
  const rendered = useRef<Rendered | null>(null);
  // Stems keep their loudness beside each other, so only a whole mix is brought to one
  const shown = !takes && checked?.part === part && checked.level === level ? checked : null;

  useEffect(() => {
    prepareDownloads();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { cancel.current = true; onClose(); } };
    addEventListener('keydown', esc);
    return () => { cancel.current = true; removeEventListener('keydown', esc); };
  }, [onClose]);

  /** The sound of the part chosen: rendered now, unless that was the last one rendered. */
  const soundOf = async (): Promise<Rendered> => {
    if (rendered.current?.part === part) return rendered.current;
    rendered.current = null;
    let mixPeak = 0;
    const sound = await render({ sampleRate, onProgress: setProgress, cancelled: () => cancel.current, onMix: p => { mixPeak = p; } });
    return rendered.current = { part, sound, mixPeak };
  };
  /** That sound at a loudness, with what the check says of it. */
  const masteredAt = async (to: LevelId): Promise<Checked & { sound: Sound }> => {
    const { sound, mixPeak } = await soundOf(), { mono } = loadRecSettings();
    if (shown && shown.level === to && shown.mono === mono) return { ...shown, sound };
    setProgress('levels');
    const result = await master(sound, mono, targetOf(to));
    if (cancel.current) throw new RenderCancelled();
    const found = { part, level: to, mono, mixPeak, result };
    setChecked(found);
    return { ...found, sound };
  };
  const failed = (e: unknown, says: string) => {
    if (e instanceof RenderCancelled) { setNote({ t: 'Cancelled.' }); return; }
    // What went wrong is said too, as it tells a full memory from a fault in the app
    console.error(e);
    setNote({ t: `${says}${e instanceof Error && e.message ? ` (${e.message})` : ''}.`, bad: true });
  };

  const check = async (to: LevelId) => {
    cancel.current = false;
    setNote(null);
    setProgress(0);
    try { await masteredAt(to); } catch (e) { failed(e, 'The sound could not be checked'); } finally { setProgress(null); }
  };
  const setLevel = (to: LevelId) => {
    setLevelNow(to);
    saveLevel(to);
    // Once checked, another loudness is shown at once, as nothing has to be rendered for it
    if (rendered.current?.part === part && checked) void check(to);
  };

  const run = async () => {
    const settings = { ...loadRecSettings(), format };
    cancel.current = false;
    setNote(null);
    setProgress(0);
    const t0 = performance.now();
    let made = false;
    try {
      const all: Take[] = takes ?? [{ name: '', render: async () => { const m = await masteredAt(level); return finished(m.sound, m.result); } }], date = new Date(), zip = new ZipWriter(date), files: BlobPart[] = [];
      let duration = 0;
      for (const [i, take] of all.entries()) {
        const sound = await take.render({ sampleRate, onProgress: p => setProgress((i + p) / all.length), cancelled: () => cancel.current });
        const file = encodeSound(sound, settings);
        duration += secondsOf(sound);
        if (takes) files.push(await zip.addBlob(`${take.name}.${extension(format)}`, file) as BlobPart);
        files.push(file);
      }
      if (takes) files.push(zip.finish());
      const name = exportName(what, noun, takes ? 'zip' : extension(format), date), file = takes ? new Blob(files, { type: 'application/zip' }) : files[0] as Blob;
      const took = (performance.now() - t0) / 1000, each = Math.round(duration / all.length * 10) / 10;
      made = true;
      const saved = await saveFile(name, file);
      setNote({ t: `Saved ${saved}: ${takes ? `${all.length} file${all.length === 1 ? '' : 's'} of ` : ''}${each} s of audio in ${took.toFixed(1)} s, ${Math.max(1, Math.round(duration / took))}× real time.` });
    } catch (e) {
      failed(e, made ? 'The file was made, but could not be saved: the browser may have blocked the download' : 'The sound could not be rendered');
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="lib small" role="dialog" aria-modal="true" aria-labelledby="export-title">
        <header>
          <h2 id="export-title">{title}</h2>
          <button className="close" onClick={() => { cancel.current = true; onClose(); }} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <p className="empty">{about}</p>
          <div className="exportrow">
            {length(busy)}
            <label>Format <select value={format} disabled={busy} onChange={e => setFormat(e.target.value as RecFormat)}>
              {FORMATS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select></label>
            {!takes && <label data-tip-title="Loudness" data-tip="How loud the whole file is to the ear. Streaming services play all music about equally loud. The highest peaks are held back smoothly, never cut off. The song itself does not change.">Loudness <select value={level} disabled={busy} onChange={e => setLevel(e.target.value as LevelId)}>
              {LEVELS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select></label>}
          </div>
          {children(busy)}
          {shown && <LoudnessReport found={shown.result} level={level} mixPeak={shown.mixPeak} />}
          {busy && (progress === 'levels' ? <progress aria-label="Measuring the loudness" /> : <progress value={progress} max={1} aria-label="Rendering" />)}
          {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
          <div className="filebtns">
            {busy
              ? <button onClick={() => { cancel.current = true; }}>Cancel</button>
              : <>
                <button className="primary" disabled={!(seconds > 0)} onClick={run}>Render and save</button>
                {!takes && <button disabled={!(seconds > 0) || !!shown} data-tip="Renders the sound without saving it, and tells how loud it is and how high it peaks." onClick={() => void check(level)}>Check the loudness</button>}
              </>}
          </div>
        </section>
      </div>
    </div>
  );
}
