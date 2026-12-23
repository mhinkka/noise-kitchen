// The little menu of Humanize: how much the timing and the loudness of notes vary. It changes the notes as it opens and with every move of its
// sliders, so that a playing song tells what it does, all as one undo step.
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_HUMAN, humanized, MOST_HUMAN, putTargets, newSeed, type HumanTarget } from '../core/humanize';
import type { Note } from '../core/song';
import { clipsLabel, notesLabel } from '../core/undoLabels';
import { ModuleMenu } from './moduleMenu';
import { setSettings, useSettings } from './settings';
import type { SongEdits } from './tracks/songEdits';

/** What the menu is open for, and where. */
export interface HumanizeAt { x: number; y: number; targets: readonly HumanTarget[] }

/** The slider of one amount. usual: what a double click sets. */
function Amount({ label, tip, value, max, step, usual, text, onChange }: { label: string; tip: string; value: number; max: number; step: number; usual: number; text: string; onChange(v: number): void }) {
  return (
    <label className="hum-line" data-tip-title={label} data-tip={tip} data-tip-side="right">
      <span>{label}</span>
      <input type="range" min={0} max={max} step={step} value={value} aria-valuetext={text} onChange={e => onChange(+e.target.value)} onDoubleClick={() => onChange(usual)} />
      <output>{text}</output>
    </label>
  );
}

/** The menu. onNotes: told the changed notes of each target after every change, to keep them selected. */
export function HumanizeMenu({ x, y, targets, edits, onNotes, onClose }: HumanizeAt & { edits: SongEdits; onNotes?(notes: readonly (readonly Note[])[]): void; onClose(): void }) {
  const { human } = useSettings(), [seed, setSeed] = useState(newSeed), begun = useRef(false);
  const count = targets.reduce((n, t) => n + t.notes.length, 0);
  const apply = (by = human, from = seed) => {
    if (!begun.current) { begun.current = true; edits.begin(targets.length > 1 ? clipsLabel('Humanized', targets.length) : notesLabel('Humanized', count)); }
    const notes = humanized(targets, by, from);
    edits.set(s => putTargets(s, targets, notes));
    onNotes?.(notes);
  };
  const first = useRef(apply);
  useEffect(() => { first.current(); }, []);
  const turn = (change: Partial<typeof human>) => { const by = { ...human, ...change }; setSettings({ human: by }); apply(by); };
  return (
    <ModuleMenu x={x} y={y} title={`Humanize ${targets.length > 1 ? `${targets.length} clips` : `${count} ${count === 1 ? 'note' : 'notes'}`}`} items={[]} onPick={() => {}} onClose={onClose}>
      <div className="hum">
        <Amount label="Timing" tip="How early or late notes may come. Notes that start together stay nearly together. Double-click for the usual amount."
          value={human.ms} max={MOST_HUMAN.ms} step={1} usual={DEFAULT_HUMAN.ms} text={`±${human.ms} ms`} onChange={ms => turn({ ms })} />
        <Amount label="Loudness" tip="How much softer or louder notes may be played. Double-click for the usual amount."
          value={human.vel} max={MOST_HUMAN.vel} step={0.01} usual={DEFAULT_HUMAN.vel} text={`±${Math.round(human.vel * 100)}%`} onChange={vel => turn({ vel })} />
        {targets.some(t => t.rounds) && <p className="hum-note">Every repeat gets changes of its own, so the repeats are written out as notes.</p>}
        <div className="hum-end">
          <button onClick={() => { const next = newSeed(); setSeed(next); apply(human, next); }} title="Tries other random changes of the same size">Try again</button>
          <button onClick={onClose} title="Keeps the notes as they are now. Undo brings the old ones back.">Done</button>
        </div>
      </div>
    </ModuleMenu>
  );
}
