// The piano roll: the notes of one clip, drawn on a grid of time and pitch. It covers the instrument while a clip is
// open. This file lays it out; useNotes.ts holds what is done to the notes, and core/notes.ts the rules.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { TrackPlayer } from '../../audio/trackPlayer';
import { isBlackKey, isPlayed, playedBeats, replaceNotes, rollRange, setVelocity, velocityOf } from '../../core/notes';
import { LANE_KINDS, LANES } from '../../core/lanes';
import { rangeOfNotes } from '../../core/passage';
import { inKey, keyName, MAX_PITCH, pitchName, type SongKey } from '../../core/scales';
import { settled } from '../../core/chordFollow';
import { harmonyOf, playsDrums } from '../../core/songPlayback';
import { trackName, type Clip, type Note, type Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import { barStep, beatLine, gridOf, placedClips, SNAPS, ZOOMS, type Snap } from '../../core/timeline';
import { useRaf } from '../hooks';
import { ModuleMenu } from '../moduleMenu';
import { FollowNote } from './followNote';
import { setSettings, useSettings } from '../settings';
import { useKeptScroll } from '../viewMemory';
import { useFollowPlayhead, useZoomSteps } from '../tracks/scrolling';
import { useDraft, type SongEdits } from '../tracks/songEdits';
import type { Recording } from '../useRecording';
import { LaneStrip } from './laneStrip';
import { OthersButton, PassageBar } from './passageBar';
import { Toolbar } from '../toolbar';
import { RollRuler } from './rollRuler';
import { usePassage } from './usePassage';
import { pitchOfRow, useNotes, type RollView } from './useNotes';
import { notesLabel } from '../../core/undoLabels';

/** The width of the keys, and the height of a row for a mouse and for fingers, in pixels. */
const KEYS = 52, ROW = 14, TOUCH_ROW = 22;
/** MIDI note number of C4, around which an empty clip opens, and the velocity of the keys at the left. */
const C4 = 60, KEY_VEL = 0.8;
/** Every pitch, from the top row down. */
const PITCHES = Array.from({ length: MAX_PITCH + 1 }, (_, i) => MAX_PITCH - i);
/** Whether a line under a pitch is to stand out, and the pitch to be named: the root of the key, or C without one. */
const isBase = (pitch: number, key?: SongKey) => pitch % 12 === (key?.root ?? 0);
/** The rows of the top octave as a background, which repeats: black keys darker, or with a key all notes outside it, and a clearer line under each C or root. */
const rowsOf = (key?: SongKey) => `linear-gradient(${PITCHES.slice(0, 12).map((p, i) => {
  const at = (px = 0) => `calc(${i + 1}*var(--row) - ${px}px)`;
  return `${key ? (inKey(key, p) ? '#232428' : '#0f1012') : isBlackKey(p) ? '#131416' : '#1c1d20'} calc(${i}*var(--row)) ${at(1)},${isBase(p, key) ? (key ? '#8a7340' : '#55575e') : '#26272b'} ${at(1)} ${at()}`;
}).join(',')})`;

/** The keys at the left. Pressing one plays the track's instrument, and is recorded like any other playing. */
const Keys = memo(function Keys({ onDown, song }: { onDown(e: React.PointerEvent): void; song?: SongKey }) {
  return (
    <div className="roll-keys" onPointerDown={onDown} aria-hidden="true">
      {PITCHES.map(p => <div key={p} data-pitch={p} className={isBlackKey(p) ? 'bl' : undefined}>{isBase(p, song) && pitchName(p, song)}</div>)}
    </div>
  );
});

/** The notes of a clip, for editing. edits: the song's; recording: records into it; onClose: shows the instrument again. */
export function PianoRoll({ engine, song, clipId, edits, recording, onClose }: {
  engine: Engine; song: Song; clipId: string; edits: SongEdits; recording: Recording; onClose(): void;
}) {
  const { transport } = engine;
  const { rollZoom: zoom, rollSnap: snap, rollLane: lane, rollScale } = useSettings();
  const { beatsPerBar } = song, grid = gridOf(snap, beatsPerBar);
  const draft = useDraft(song, edits);
  const { trackId, clip: written } = placedClips(song, [clipId])[0];
  const track = song.tracks.find(t => t.id === trackId)!;
  // A clip that follows the chords is shown as it is heard, and edited so: the first change writes that down (see replaceNotes)
  const { chords, key: songKey } = song, harmony = useMemo(() => harmonyOf({ chords, key: songKey }, track), [chords, songKey, track]);
  const clip = settled(written, harmony), shown: Clip = settled(placedClips(draft.shown, [clipId])[0]?.clip ?? written, harmony);
  // Drums have no key: their rows are drums
  const drums = useMemo(() => playsDrums(track.instrument), [track.instrument]), key = drums ? undefined : songKey;
  const rows = useMemo(() => rowsOf(key), [key]);
  const scroller = useRef<HTMLDivElement>(null), area = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [row] = useState(() => (matchMedia('(pointer:coarse)').matches ? TOUCH_ROW : ROW));

  // Notes sound while they are pressed, and the keys at the left are played
  const [players] = useState(() => ({ hear: new TrackPlayer(engine, 'preview'), keys: new TrackPlayer(engine, 'live') }));
  useEffect(() => () => { players.hear.allOff(); players.keys.allOff(); }, [players]);
  const hear = (n: Pick<Note, 'pitch' | 'vel'> | null) => { players.hear.allOff(); if (n) players.hear.on(trackId, n.pitch, n.vel); };
  const playKey = useCallback((e: React.PointerEvent) => {
    const pitch = (e.target as HTMLElement).dataset.pitch;
    if (e.button !== 0 || pitch === undefined) return;
    players.keys.on(trackId, +pitch, KEY_VEL);
    const up = () => { players.keys.off(+pitch); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }, [players, trackId]);

  const [width, setWidth] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(scroller.current!);
    return () => ro.disconnect();
  }, []);
  const range = rollRange(shown, beatsPerBar), { from } = range;
  const beats = Math.max(range.to - from, (width - KEYS) / zoom), end = playedBeats(shown);

  const view: RollView = {
    beatAt: x => (x - area.current!.getBoundingClientRect().left) / zoom + from,
    pitchAt: y => pitchOfRow(y - area.current!.getBoundingClientRect().top, row),
    get scroller() { return scroller.current; },
    inset: KEYS,
  };
  const notes = useNotes({ clip, shown, edits, draft, view, grid, scale: rollScale ? key : undefined, hear, onMenu: (x, y) => setMenu({ x, y }), onClose });
  const { selected } = notes;
  const passage = usePassage(engine, clip, trackId, recording), { range: chosen } = passage;
  const length = chosen ? +(chosen.to - chosen.from).toFixed(2) : 0;
  /** Chooses the beats of the selected notes to play and record, or the whole clip without any. */
  const chooseNotes = () => passage.choose(rangeOfNotes(clip, selected, grid));
  const onKey = (e: React.KeyboardEvent) => {
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as HTMLElement).closest('input,select,textarea,button,[role=menu]');
    if (plain && e.shiftKey && e.code === 'Space') { if (!e.repeat) passage.play(); return true; }
    if (plain && !e.shiftKey && e.key.toLowerCase() === 'r') { chooseNotes(); return true; }
    return notes.key(e);
  };

  // Opens around its notes, or around middle C, at the start of the clip
  const opened = useRef(false);
  useLayoutEffect(() => {
    const s = scroller.current!;
    if (opened.current) return;
    opened.current = true;
    const pitches = clip.notes.map(n => n.pitch).sort((a, b) => a - b), middle = pitches[pitches.length >> 1] ?? C4;
    s.scrollTop = (MAX_PITCH - middle + 0.5) * row - s.clientHeight / 2;
    s.scrollLeft = -from * zoom;
    s.focus({ preventScroll: true });
  }, [clip, row, from, zoom]);
  useKeptScroll(scroller, 'notes', clipId);

  const zoomBy = useZoomSteps(scroller, zoom, KEYS, z => setSettings({ rollZoom: z }));
  /** Where the playhead is among the clip's notes, in pixels, or null while it is not in the clip. */
  const playheadX = () => {
    const at = transport.position() - clip.start;
    return at < 0 || at >= clip.length ? null : ((clip.loop ? at % clip.loop : at) - from) * zoom;
  };
  useFollowPlayhead(scroller, transport, KEYS, playheadX);
  const head = useRef<HTMLElement>(null), headAt = useRef('');
  useRaf(() => {
    const x = playheadX(), to = x === null ? 'translateX(-9px)' : `translateX(${x.toFixed(1)}px)`;
    if (head.current && headAt.current !== to) head.current.style.transform = headAt.current = to;
  }, true);

  const bar = beatsPerBar * zoom, line = (grid || beatLine(beatsPerBar)) * zoom;
  /** Where the first line of a grid of some pixels is, as the clip may start between its lines. */
  const offset = (size: number) => `${-(((clip.start + from) * zoom) % size)}px 0`;
  const bars = barStep(bar), firstBar = Math.ceil((clip.start + from) / beatsPerBar - 1e-6);
  const numbers = Array.from({ length: Math.ceil(beats / beatsPerBar) + 1 }, (_, i) => firstBar + i).filter(n => n >= 0 && n % bars === 0);

  const fresh = useRef(true);
  const setVel = (vel: number) => {
    const next = setVelocity(selected, vel);
    if (fresh.current) { edits.begin(notesLabel('Changed the velocity of', selected.length)); fresh.current = false; }
    edits.set(s => replaceNotes(s, clipId, selected, next));
    notes.select(next);
    notes.rememberVel(vel);
  };
  const again = () => { fresh.current = true; };
  const says = selected.length === 1 ? `${pitchName(selected[0].pitch, key)} at ${barBeat(clip.start + selected[0].start, beatsPerBar)}`
    : selected.length ? `${selected.length} notes` : '';
  const pick = (act: string) => {
    if (act === 'dup') notes.duplicate();
    else if (act === 'quantize') notes.quantize();
    else if (act === 'key') notes.toKey(key!);
    else if (act === 'range') chooseNotes();
    else if (act === 'all') notes.selectAll();
    else if (act === 'remove') notes.remove();
  };

  return (
    <section className="roll" aria-label="Piano roll" style={{ '--trk': track.color, '--row': `${row}px`, '--keys': `${KEYS}px` } as React.CSSProperties}
      onKeyDown={e => { if (onKey(e)) { e.preventDefault(); e.stopPropagation(); } }}>
      <Toolbar id="roll" label="Piano roll" className="viewbar" items={[
        { id: 'close', name: 'Close the piano roll', named: true, rank: 100, group: 'clip', node: <button onClick={onClose} title="Close the piano roll and show the instrument (Esc)">← Instrument</button> },
        { id: 'clip', name: 'The clip', named: true, rank: 40, group: 'clip', node: <span className="roll-title"><i />{trackName(track)} · {barBeat(clip.start, beatsPerBar)}</span> },
        { id: 'play', name: 'Play and record', rank: 95, group: 'play', node: <PassageBar passage={passage} place={chosen && `${length} ${length === 1 ? 'beat' : 'beats'} from ${barBeat(clip.start + chosen.from, beatsPerBar)}`} /> },
        { id: 'others', name: 'Other tracks', named: true, rank: 50, group: 'play', node: <OthersButton passage={passage} /> },
        { id: 'says', name: 'What is selected', named: true, rank: 30, group: 'says', node: <span className="roll-says" role="status">{says}</span> },
        ...(written.follow ? [{ id: 'follow', name: 'Follows the chords', named: true, rank: 45, group: 'says', node: <FollowNote clip={written} harmony={harmony} edits={edits} /> }] : []),
        { id: 'velocity', name: 'Velocity', named: true, rank: 70, group: 'velocity', end: true, node: (
          <label className="roll-vel" title="Velocity: how hard the selected notes are played">Velocity
            <input type="range" min={0.01} max={1} step={0.01} value={velocityOf(selected)} disabled={!selected.length} aria-label="Velocity of the selected notes"
              onPointerDown={again} onFocus={again} onChange={e => setVel(+e.target.value)} />
          </label>
        ) },
        { id: 'lane', name: 'Lane', named: true, rank: 60, group: 'grid', end: true, node: (
          <label className="tl-snap" title="What to paint under the notes: pitch bend, modulation, volume or pan. A dot marks those this clip has.">Lane
            <select value={lane} onChange={e => setSettings({ rollLane: e.target.value as typeof lane })}>
              <option value="off">None{clip.lanes ? ' •' : ''}</option>
              {LANE_KINDS.map(k => <option key={k} value={k}>{LANES[k].label}{clip.lanes?.[k] ? ' •' : ''}</option>)}
            </select>
          </label>
        ) },
        { id: 'snap', name: 'Snap', named: true, rank: 80, group: 'grid', end: true, node: (
          <label className="tl-snap" title="What notes snap to. Hold Alt while dragging to place them freely.">Snap
            <select value={snap} onChange={e => setSettings({ rollSnap: e.target.value as Snap })}>
              {SNAPS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        ) },
        ...(key ? [
        { id: 'scale', name: 'Scale', named: true, rank: 55, group: 'grid', end: true, node: (
          <button className={'tl-metro' + (rollScale ? ' on' : '')} aria-pressed={rollScale} onClick={() => setSettings({ rollScale: !rollScale })}
            title={rollScale ? `Scale: new and moved notes keep to ${keyName(key)}. Hold Alt while clicking or dragging to place them freely, or click here to switch it off.` : `Scale: click to keep new and moved notes in ${keyName(key)}`}><i className="swled" />Scale</button>
        ) },
        ] : []),
        { id: 'quantize', name: 'Quantize', named: true, rank: 65, group: 'grid', end: true, node: <button disabled={!grid || !clip.notes.length} onClick={notes.quantize} title="Move the starts of the selected notes, or of all, to the grid chosen in Snap (Q)">Quantize</button> },
        { id: 'zoom', name: 'Zoom', rank: 75, group: 'zoom', end: true, node: (
          <span className="tgroup">
            <button className="icon" aria-label="Zoom the notes out" title="Zoom out (Ctrl + mouse wheel)" disabled={zoom <= ZOOMS[0]} onClick={() => zoomBy(-1)}>−</button>
            <button className="icon" aria-label="Zoom the notes in" title="Zoom in (Ctrl + mouse wheel)" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => zoomBy(1)}>+</button>
          </span>
        ) },
      ]} />
      <div className="roll-scroll" ref={scroller} tabIndex={0} role="group"
        aria-label="Notes. The left and right arrows choose a note. Then the arrows move it, Shift with left and right changes its length, and Delete removes it.">
        <div className="roll-body" style={{ width: KEYS + beats * zoom }}>
          <RollRuler clip={clip} view={view} grid={grid} numbers={numbers} beatsPerBar={beatsPerBar} zoom={zoom} left={beat => (beat - from) * zoom}
            range={chosen} onChoose={passage.choose} />
          <div className="roll-main">
            <Keys onDown={playKey} song={key} />
            <div className="roll-grid" ref={area} onPointerDown={notes.gridDown} onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}
              style={{
                height: PITCHES.length * row,
                backgroundImage: `linear-gradient(90deg,#6b6d76 1px,#0000 1px),linear-gradient(90deg,#34353b 1px,#0000 1px),${rows}`,
                backgroundPosition: `${offset(bar)},${offset(line)},0 0`,
                backgroundSize: `${bar}px 100%,${line}px 100%,100% calc(12*var(--row))`,
              }}>
              {from < 0 && <div className="roll-out" style={{ left: 0, width: -from * zoom }} />}
              <div className="roll-out" style={{ left: (end - from) * zoom, right: 0 }} />
              {chosen && <div className="roll-part" style={{ left: (chosen.from - from) * zoom, width: (chosen.to - chosen.from) * zoom }} />}
              {shown.notes.map((n, i) => (
                <div key={i} className={'rn' + (selected.includes(n) ? ' sel' : '') + (isPlayed(shown, n) ? '' : ' unplayed')}
                  style={{ left: (n.start - from) * zoom, width: n.length * zoom, top: (MAX_PITCH - n.pitch) * row, '--vel': `${Math.round(35 + n.vel * 65)}%` } as React.CSSProperties}
                  title={`${pitchName(n.pitch, key)}, velocity ${Math.round(n.vel * 100)}%`}
                  onPointerDown={e => notes.noteDown(e, n, (e.target as HTMLElement).dataset.edge as 'start' | 'end' | undefined)}
                  onDoubleClick={() => notes.noteDouble(n)}
                  onContextMenu={() => { if (!selected.includes(n)) notes.select([n]); }}>
                  <i data-edge="start" /><i data-edge="end" />
                </div>
              ))}
              {!shown.notes.length && <span className="roll-hint">Click to add a note, or drag to draw one.</span>}
              {notes.box && (
                <div className="roll-box" style={{
                  left: (notes.box.a - from) * zoom, width: (notes.box.b - notes.box.a) * zoom,
                  top: (MAX_PITCH - notes.box.high) * row, height: (notes.box.high - notes.box.low + 1) * row,
                }} />
              )}
              <i className="roll-head" ref={head} aria-hidden="true" />
            </div>
          </div>
          {lane !== 'off' && <LaneStrip key={lane} kind={lane} clip={clip} shown={shown} from={from} beats={beats} zoom={zoom} grid={grid} view={view} draft={draft} edits={edits} />}
        </div>
      </div>
      {menu && (
        <ModuleMenu x={menu.x} y={menu.y} title={says || 'Notes'} onClose={() => setMenu(null)} onPick={pick}
          items={[
            { act: 'dup', label: 'Duplicate', keys: 'Ctrl+D', disabled: !selected.length },
            { act: 'quantize', label: selected.length ? 'Quantize' : 'Quantize all', keys: 'Q', disabled: !grid || !clip.notes.length },
            ...(key ? [{ act: 'key', label: `${selected.length ? 'Move' : 'Move all'} into ${keyName(key)}`, disabled: !clip.notes.length }] : []),
            { act: 'range', label: selected.length ? 'Choose these beats to play' : 'Choose the whole clip to play', keys: 'R', disabled: !selected.length && !chosen },
            { act: 'all', label: 'Select all', keys: 'Ctrl+A', disabled: !clip.notes.length },
            { act: 'remove', label: 'Remove', keys: 'Del', disabled: !selected.length, sep: true },
          ]} />
      )}
    </section>
  );
}
