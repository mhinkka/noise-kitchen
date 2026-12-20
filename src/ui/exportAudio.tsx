// The Export audio dialog: renders the rack to a file faster than real time, without playing it.
import { useEffect, useRef, useState } from 'react';
import { renderPatch, RenderCancelled } from '../audio/offline';
import { encodeBuffer } from '../audio/Recorder';
import { FORMATS, loadRecSettings, recordingName, saveRecSettings, type RecFormat } from '../audio/recordSettings';
import type { ModType, Patch } from '../core/types';
import { getDef } from '../modules';
import { flatten } from '../core/subpatch';
import { prepareDownloads, saveFile } from './download';
import { loadExportSettings, MAX_SECONDS, saveExportSettings } from './exportSettings';

/** Modules that only make sound from someone playing them live, so they are silent in an export. */
const LIVE: ModType[] = ['keys', 'midicv', 'trackin', 'input'];

/** The Export audio dialog for the rack `patch`, rendered at sampleRate. */
export function ExportDialog({ patch, sampleRate, onClose }: { patch: Patch; sampleRate: number; onClose(): void }) {
  // Every choice is kept as it is made, so the dialog opens with the same ones next time, even after a reload
  const [saved] = useState(loadExportSettings);
  const [seconds, setSecondsNow] = useState(saved.seconds);
  const [format, setFormatNow] = useState<RecFormat>(() => loadRecSettings().format);
  const [progress, setProgress] = useState<number | null>(null);
  /** Whether to start sequencers and clocks whose Run switch is off, in the file only. */
  const [startStopped, setStartStoppedNow] = useState(saved.startStopped);
  const setSeconds = (v: number) => {
    setSecondsNow(v);
    if (v >= 1) saveExportSettings({ seconds: Math.min(MAX_SECONDS, v), startStopped });
  };
  const setStartStopped = (v: boolean) => { setStartStoppedNow(v); saveExportSettings({ seconds: seconds >= 1 ? seconds : saved.seconds, startStopped: v }); };
  const setFormat = (f: RecFormat) => { setFormatNow(f); saveRecSettings({ ...loadRecSettings(), format: f }); };
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const cancel = useRef(false);
  const busy = progress !== null;
  // Checked on the patch as it plays, so modules inside sub-patches count too
  const flat = flatten(patch);
  const live = [...new Set(flat.modules.filter(m => LIVE.includes(m.type) && !m.bypass).map(m => getDef(m.type).name))];
  const hasOutput = flat.modules.some(m => m.type === 'audio' && !m.bypass);
  // Sequencers and clocks with their Run switch off play nothing, which is easy to miss before an export
  const stopped = flat.modules.filter(m => !m.bypass && m.params.run !== undefined && m.params.run < 0.5 && getDef(m.type).params.some(p => p.id === 'run'));
  const stoppedNames = [...new Set(stopped.map(m => getDef(m.type).name))];
  /** The patch to render: with stopped sequencers started, if asked. The rack itself is not changed. */
  const toRender = (): Patch => !startStopped || !stopped.length ? patch
    : { ...flat, modules: flat.modules.map(m => stopped.includes(m) ? { ...m, params: { ...m.params, run: 1 } } : m) };
  const settings = { ...loadRecSettings(), format };

  useEffect(() => {
    prepareDownloads();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { cancel.current = true; onClose(); } };
    addEventListener('keydown', esc);
    return () => { cancel.current = true; removeEventListener('keydown', esc); };
  }, [onClose]);

  const run = async () => {
    const len = Math.min(MAX_SECONDS, Math.max(1, seconds || 1));
    cancel.current = false;
    setNote(null);
    setProgress(0);
    saveRecSettings(settings);
    const t0 = performance.now();
    try {
      const buf = await renderPatch(toRender(), len, { sampleRate, onProgress: setProgress, cancelled: () => cancel.current });
      const file = encodeBuffer(buf, settings), name = recordingName(settings.prefix, format);
      const took = (performance.now() - t0) / 1000;
      await saveFile(name, file);
      setNote({ t: `Saved ${name}: ${len} s of audio in ${took.toFixed(1)} s, ${Math.max(1, Math.round(len / took))}× real time.` });
    } catch (e) {
      setNote(e instanceof RenderCancelled ? { t: 'Cancelled.' } : { t: 'The file could not be made or saved: the download may have been blocked.', bad: true });
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="lib small" role="dialog" aria-modal="true" aria-labelledby="export-title">
        <header>
          <h2 id="export-title">Export audio</h2>
          <button className="close" onClick={() => { cancel.current = true; onClose(); }} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <p className="empty">Renders the rack to a file without playing it, usually many times faster than real time. Sequencers and clocks start from their first step, so the same rack always gives the same file.</p>
          <div className="exportrow">
            <label>Length <input type="number" min={1} max={MAX_SECONDS} value={seconds} disabled={busy}
              onChange={e => setSeconds(Math.round(Number(e.target.value)))} /> seconds</label>
            <label>Format <select value={format} disabled={busy} onChange={e => setFormat(e.target.value as RecFormat)}>
              {FORMATS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select></label>
          </div>
          {!hasOutput && <p className="note bad">There is no AUDIO module in the rack, so the file would be silent.</p>}
          {live.length > 0 && <p className="note">{live.join(', ')} only {live.length === 1 ? 'sounds' : 'sound'} when played live, so {live.length === 1 ? 'it is' : 'they are'} silent in the file. Use a sequencer to play notes, or the Rec button on AUDIO to record yourself playing.</p>}
          {stopped.length > 0 && (
            <label className="note checkrow"><input type="checkbox" checked={startStopped} disabled={busy} onChange={e => setStartStopped(e.target.checked)} />
              {stoppedNames.join(', ')} {stopped.length === 1 ? 'is' : 'are'} stopped (Run is off). Start {stopped.length === 1 ? 'it' : 'them'} in the file; the rack stays as it is.</label>
          )}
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
