// The Export audio dialog: renders the rack to a file faster than real time, without playing it.
import { useState } from 'react';
import { renderPatch } from '../audio/offline';
import type { ModType, Patch } from '../core/types';
import { getDef } from '../modules';
import { flatten } from '../core/subpatch';
import { loadExportSettings, MAX_SECONDS, saveExportSettings } from './exportSettings';
import { RenderDialog } from './renderDialog';

/** Modules that only make sound from someone playing them live, so they are silent in an export. */
const LIVE: ModType[] = ['keys', 'midicv', 'trackin', 'input'];

/** The Export audio dialog for the rack `patch`, called name, rendered at sampleRate. */
export function ExportDialog({ name, patch, sampleRate, onClose }: { name: string; patch: Patch; sampleRate: number; onClose(): void }) {
  // Every choice is kept as it is made, so the dialog opens with the same ones next time, even after a reload
  const [saved] = useState(loadExportSettings);
  const [seconds, setSecondsNow] = useState(saved.seconds);
  /** Whether to start sequencers and clocks whose Run switch is off, in the file only. */
  const [startStopped, setStartStoppedNow] = useState(saved.startStopped);
  const setSeconds = (v: number) => {
    setSecondsNow(v);
    if (v >= 1) saveExportSettings({ seconds: Math.min(MAX_SECONDS, v), startStopped });
  };
  const setStartStopped = (v: boolean) => { setStartStoppedNow(v); saveExportSettings({ seconds: seconds >= 1 ? seconds : saved.seconds, startStopped: v }); };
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

  return (
    <RenderDialog title="Export audio" noun="instrument" name={name} sampleRate={sampleRate} onClose={onClose} seconds={seconds} part={`${seconds} ${startStopped}`}
      render={o => renderPatch(toRender(), Math.min(MAX_SECONDS, Math.max(1, seconds || 1)), o)}
      about="Renders the rack to a file without playing it, usually many times faster than real time. Sequencers and clocks start from their first step, so the same rack always gives the same file."
      length={busy => <label>Length <input type="number" min={1} max={MAX_SECONDS} value={seconds} disabled={busy}
        onChange={e => setSeconds(Math.round(Number(e.target.value)))} /> seconds</label>}>
      {busy => (
        <>
          {!hasOutput && <p className="note bad">There is no AUDIO module in the rack, so the file would be silent.</p>}
          {live.length > 0 && <p className="note">{live.join(', ')} only {live.length === 1 ? 'sounds' : 'sound'} when played live, so {live.length === 1 ? 'it is' : 'they are'} silent in the file. Use a sequencer to play notes, or the Rec button on AUDIO to record yourself playing. To hear the track’s clips, export the song from Song properties.</p>}
          {stopped.length > 0 && (
            <label className="note checkrow"><input type="checkbox" checked={startStopped} disabled={busy} onChange={e => setStartStopped(e.target.checked)} />
              {stoppedNames.join(', ')} {stopped.length === 1 ? 'is' : 'are'} stopped (Run is off). Start {stopped.length === 1 ? 'it' : 'them'} in the file; the rack stays as it is.</label>
          )}
        </>
      )}
    </RenderDialog>
  );
}
