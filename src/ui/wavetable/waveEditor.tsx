// The editor of WAVE's wavetable: a dialog where frames are drawn, or made of overtones, and put in a row. Every change is heard at once.
import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { blendOf, isLinedUp, linedUp, movedAlong, SHAPES, smoothed, turnedRound } from '../../core/waveEdits';
import type { Frame } from '../../core/waveFrame';
import { framesOf, isLoaded, waveName } from '../../core/wavetable';
import { BUILTIN_TABLES } from '../../core/wavetables/builtin';
import type { WaveAudio } from '../../modules/wave';
import { usePanel, useVoices } from '../context';
import { ResizeGrip } from '../dialogResize';
import { DropMenu } from '../dropMenu';
import { useRaf } from '../hooks';
import type { MenuEntry, MenuItem } from '../menuLists';
import { sampleName } from '../../audio/samples';
import { tabPanelProps, Tabs, type TabDef } from '../tabs';
import { FrameRow } from './frameRow';
import { ToneBars } from './toneBars';
import { useWaveEdit, type WaveEdit } from './useWaveEdit';
import { useWavePlace } from './useWavePlace';
import { WaveDrawing } from './waveDrawing';
import { WaveKeys } from './waveKeys';

type Tab = 'draw' | 'points' | 'tones';
const TABS: readonly TabDef<Tab>[] = [{ id: 'draw', label: 'Draw' }, { id: 'points', label: 'Points' }, { id: 'tones', label: 'Overtones' }];
/** Below this much of their loudness, two neighbours are said to cancel each other. */
const CANCELS = 0.35;

/** A button that is on or off, with a light as elsewhere. */
function Light({ on, label, tip, onChange }: { on: boolean; label: string; tip: string; onChange(on: boolean): void }) {
  return <button className={'tl-metro' + (on ? ' on' : '')} aria-pressed={on} data-tip={tip} data-tip-title={label} onClick={() => onChange(!on)}><i className="swled" />{label}</button>;
}

/** What the chosen frame, or the whole table, can start from. */
function StartFrom({ edit, onSound }: { edit: WaveEdit; onSound(): void }) {
  const entries = (): MenuEntry[] => [
    { kind: 'head', key: 'frame', label: `Frame ${edit.at + 1}` },
    ...SHAPES.map((s): MenuItem => ({ key: s.id, label: s.name, onSelect: () => edit.setFrame(s.frame, `Made frame ${edit.at + 1} a ${s.name.toLowerCase()}`) })),
    { kind: 'head', key: 'all', label: 'All frames' },
    { kind: 'sub', key: 'app', label: 'A wavetable of the app', items: BUILTIN_TABLES.map(t => ({ key: t.id, label: t.name, tipTitle: t.name, title: t.about, holdTip: true, onSelect: () => edit.setFrames(framesOf(t), 0, `Copied the wavetable “${t.name}”`) })) },
    { key: 'sound', label: 'A recording…', tipTitle: 'A recording', title: 'Takes single waves out of a sample, such as a sung vowel, and makes frames of them.', holdTip: true, onSelect: onSound },
  ];
  return <DropMenu overPage label="Start from" button="Start from" entries={entries}
    buttonTip={{ tipTitle: 'Start from', title: 'Puts a simple shape in place of the chosen frame, or a copy of one of the app’s wavetables in place of all of them.' }} />;
}

/** What tidies the chosen frame, or all. */
function Tidy({ edit }: { edit: WaveEdit }) {
  const { frame, frames, at } = edit, of = `frame ${at + 1}`;
  const one = (key: string, label: string, title: string, change: (f: Frame) => Frame, says: string): MenuItem => ({ key, label, tipTitle: label, title, holdTip: true, onSelect: () => edit.setFrame(change(frame), says) });
  const entries = (): MenuEntry[] => [
    { kind: 'head', key: 'frame', label: `Frame ${at + 1}` },
    one('smooth', 'Smooth', 'Makes high overtones weaker, for a rounder wave. Choose it again for more.', smoothed, `Smoothed ${of}`),
    one('turn', 'Turn round', 'Plays the wave from its end to its start.', turnedRound, `Turned ${of} round`),
    one('left', 'Move left', 'Moves the wave a sixteenth of a round. What goes out at one side comes in at the other.', f => movedAlong(f, -1 / 16), `Moved the wave of ${of} left`),
    one('right', 'Move right', 'Moves the wave a sixteenth of a round. What goes out at one side comes in at the other.', f => movedAlong(f, 1 / 16), `Moved the wave of ${of} right`),
    { kind: 'head', key: 'all', label: 'All frames' },
    { key: 'line', label: 'Line up', tipTitle: 'Line up', title: 'Lets all overtones begin together, so that frames blend without cancelling each other. The waves look different, but sound nearly the same.', holdTip: true, disabled: frames.every(isLinedUp), onSelect: () => edit.setFrames(frames.map(f => (isLinedUp(f) ? f : linedUp(f))), at, 'Lined up the frames') },
  ];
  return <DropMenu overPage label="Tidy" button="Tidy" entries={entries} buttonTip={{ tipTitle: 'Tidy', title: 'Smooths, turns or moves the chosen frame, and lines up all of them.' }} />;
}

/** The dialog, for the WAVE of the panel it is in. onSound: asks for a recording to make the table of. */
export function WaveEditor({ onSound, onClose }: { onSound(): void; onClose(): void }) {
  const { mod } = usePanel(), voices = useVoices<WaveAudio>(), place = useWavePlace(), id = useId();
  const [first] = useState(place), edit = useWaveEdit(first);
  const [tab, setTab] = useState<Tab>('draw'), [grid, setGrid] = useState(false), [stay, setStay] = useState(true);
  const { frames, at, wave } = edit;
  // Again on every picture, as voices are made anew when the audio restarts
  useRaf(() => { for (const v of voices()) v.keepAt(stay ? at / Math.max(1, frames.length - 1) : null); }, true);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the dialog closes
  useEffect(() => () => { for (const v of voices()) v.keepAt(null); }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);
  const cancels = useMemo(() => frames.findIndex((f, i) => i > 0 && blendOf(frames[i - 1], f) < CANCELS), [frames]);
  return createPortal(
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib wt-ed" role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={e => {
        const k = e.key.toLowerCase();
        if (!(e.ctrlKey || e.metaKey) || (k !== 'z' && k !== 'y')) return;
        e.preventDefault();
        (k === 'z' && !e.shiftKey ? edit.undo : edit.redo)?.();
      }}>
        <header>
          <h2 id={id}>Wavetable: {waveName(mod.wave, sampleName)}</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="wt-body">
          <div className="wt-bar tools">
            <button disabled={!edit.undo} onClick={edit.undo} aria-label="Undo" data-tip="Takes back your last change here (Ctrl+Z).">↶</button>
            <button disabled={!edit.redo} onClick={edit.redo} aria-label="Redo" data-tip="Does it again (Ctrl+Y).">↷</button>
            <StartFrom edit={edit} onSound={onSound} /><Tidy edit={edit} />
            <Light on={!wave.raw} label="Even volume" tip="On, all frames are equally loud, however high they are drawn. Off, a wave drawn low is soft." onChange={on => edit.setRaw(!on)} />
            <Light on={stay} label="Hear this frame" tip="On, WAVE plays the frame chosen here, whatever Position says, until you close this window. Off, it moves through the table as it will in your song." onChange={setStay} />
          </div>
          <div className="wt-tabs">
            <Tabs<Tab> tabs={TABS} value={tab} onChange={setTab} idBase={`${id}-t`} label="How to change the frame" />
            {tab !== 'tones' && <Light on={grid} label="Snap" tip="Holds what you draw to a grid: 16 steps along the wave, 8 up and 8 down." onChange={setGrid} />}
          </div>
          <div className="wt-main" {...tabPanelProps(`${id}-t`, tab)}>
            {tab === 'tones' ? <ToneBars edit={edit} /> : <WaveDrawing key={`${tab}${at}`} edit={edit} lines={tab === 'points'} grid={grid} />}
          </div>
          <FrameRow edit={edit} place={place} />
          {/* Always one line, so that nothing moves under the pointer while a wave is drawn */}
          <p className="hint wt-hint">{cancels > 0 ? `Frames ${cancels} and ${cancels + 1} nearly cancel each other half-way between them. Tidy → Line up mends that.`
            : isLoaded(mod.wave) ? 'This table comes from a file. Your first change makes a copy to draw on, with at most 16 of its frames: Undo brings the file back.'
            : edit.untouched ? 'This table comes with the app. Your first change makes a copy, and the original stays.'
              : 'Kept in this instrument. To use it in others, save it as a preset of the module: right-click its name.'}</p>
          <WaveKeys />
        </div>
        <ResizeGrip min={{ w: 340, h: 420 }} />
      </div>
    </div>,
    document.body,
  );
}
