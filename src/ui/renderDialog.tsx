// What the Export audio dialogs for a rack and for a song share: the file format, rendering with a progress
// bar and a Cancel button, and saving the file.
import { useEffect, useRef, useState } from 'react';
import { RenderCancelled, type RenderOptions } from '../audio/offline';
import { encodeBuffer } from '../audio/Recorder';
import { exportName } from '../core/fileName';
import { extension, FORMATS, loadRecSettings, saveRecSettings, type RecFormat } from '../audio/recordSettings';
import { prepareDownloads, saveFile } from './download';

/**
 * An Export audio dialog. noun: what is rendered, "song" or "instrument"; name: its name, for the file's. about: what it does, at the top; length: the controls for what to render;
 * children: remarks under them. Both get whether a render is under way. seconds: how long the file will be,
 * or 0 while nothing can be rendered; render makes its sound.
 */
export function RenderDialog({ title, noun, name: what, about, length, children, seconds, sampleRate, render, onClose }: {
  title: string; noun: string; name: string; about: string; length(busy: boolean): React.ReactNode; children(busy: boolean): React.ReactNode;
  seconds: number; sampleRate: number; render(o: RenderOptions): Promise<AudioBuffer>; onClose(): void;
}) {
  const [format, setFormatNow] = useState<RecFormat>(() => loadRecSettings().format);
  const setFormat = (f: RecFormat) => { setFormatNow(f); saveRecSettings({ ...loadRecSettings(), format: f }); };
  const [progress, setProgress] = useState<number | null>(null);
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const cancel = useRef(false);
  const busy = progress !== null;

  useEffect(() => {
    prepareDownloads();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { cancel.current = true; onClose(); } };
    addEventListener('keydown', esc);
    return () => { cancel.current = true; removeEventListener('keydown', esc); };
  }, [onClose]);

  const run = async () => {
    const settings = { ...loadRecSettings(), format };
    cancel.current = false;
    setNote(null);
    setProgress(0);
    const t0 = performance.now();
    let made = false;
    try {
      const buf = await render({ sampleRate, onProgress: setProgress, cancelled: () => cancel.current });
      const file = encodeBuffer(buf, settings), name = exportName(what, noun, extension(format), new Date());
      const took = (performance.now() - t0) / 1000;
      made = true;
      await saveFile(name, file);
      setNote({ t: `Saved ${name}: ${Math.round(buf.duration * 10) / 10} s of audio in ${took.toFixed(1)} s, ${Math.max(1, Math.round(buf.duration / took))}× real time.` });
    } catch (e) {
      if (e instanceof RenderCancelled) { setNote({ t: 'Cancelled.' }); return; }
      // What went wrong is said too, as it tells a full memory from a fault in the app
      console.error(e);
      const why = e instanceof Error && e.message ? ` (${e.message})` : '';
      setNote({ t: made ? `The file was made, but could not be saved: the browser may have blocked the download${why}.` : `The sound could not be rendered${why}.`, bad: true });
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
          </div>
          {children(busy)}
          {busy && <progress value={progress} max={1} aria-label="Rendering" />}
          {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
          <div className="filebtns">
            {busy
              ? <button onClick={() => { cancel.current = true; }}>Cancel</button>
              : <button className="primary" disabled={!(seconds > 0)} onClick={run}>Render and save</button>}
          </div>
        </section>
      </div>
    </div>
  );
}
