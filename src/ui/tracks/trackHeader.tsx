// The head of a track's row: its name, where its notes go, how heavy it is, its place in the mix with what it sends to effect tracks,
// and a menu to rename, colour, copy, move and delete it.
import { useMemo, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { cableColorName } from '../../core/cableOps';
import { instrumentColor, instrumentName, MAX_INSTRUMENT_NAME } from '../../core/instrumentInfo';
import { colorTrack, followsSong, followTrack, moveTrack, renameTrack, trackName, updateTrack, type Song, type Track } from '../../core/song';
import { isEffectTrack } from '../../core/sends';
import { noteRoute } from '../../core/songPlayback';
import { tipAttrs } from '../menuLists';
import { FrozenChip } from '../frozen';
import type { FrozenView } from '../useFrozenTracks';
import { LevelMeter } from '../levelMeter';
import { loadLevel } from '../loadMeter';
import { ModuleMenu } from '../moduleMenu';
import { instrumentTip } from '../presetMenu';
import { useSettings } from '../settings';
import { Swatches } from '../swatches';
import { BinIcon } from '../deleteButton';
import type { SongEdits } from './songEdits';
import { trackClipboard } from './trackClipboard';
import { MixToggles, TrackPan, TrackSends, TrackToggle, TrackVolume, type MixLineActions } from './trackMix';

/** Where the track's notes go, or what is missing for the instrument to play them. */
/** The Mic button's face: a microphone, narrower than its name, which leaves Vol and Pan room on the same line. */
const MIC_ICON = (
  <svg className="trk-micon" viewBox="0 0 12 16" aria-hidden="true">
    <rect x="3.5" y="1" width="5" height="9" rx="2.5" /><path d="M1.5 7.5a4.5 4.5 0 0 0 9 0M6 12v3M3.5 15h5" />
  </svg>
);

function NoteRoute({ track, onTrackIn }: { track: Track; onTrackIn(): void }) {
  const { names, unpatched } = useMemo(() => noteRoute(track.instrument), [track.instrument]);
  if (names.length) return <span className="trk-route" title={`This track’s notes are played by ${names.join(' and ')}`}>→ {names.join(', ')}</span>;
  if (unpatched) return <span className="trk-route trk-noroute" title="Nothing plays this track’s notes yet. Patch V/Oct and Gate on TRACK IN, as from a keyboard.">Patch TRACK IN</span>;
  return (
    <button className="trk-route trk-noroute" onClick={onTrackIn}
      title="This instrument takes no notes. Click to add a TRACK IN module, then patch its V/Oct and Gate.">+ TRACK IN</button>
  );
}

/** What the head of a row asks of the app. */
export interface TrackActions {
  /** A track was chosen, such as by pressing one of its clips. */
  onShow(id: string): void;
  /** The name on a track was clicked: its instrument is asked for. */
  onInstrument(id: string): void;
  onDuplicate(id: string): void;
  /** Copies a track to the clipboard; onCut also deletes it. */
  onCopy(id: string): void;
  onCut(id: string): void;
  /** Pastes a copied track after this one. */
  onPaste(id: string): void;
  /** Deletes a track. */
  onRemove(id: string): void;
  /** Adds a TRACK IN to the track's instrument, so that its notes can be patched. */
  onTrackIn(id: string): void;
  /** Arms a track for playing and recording, or disarms it. */
  onArm(id: string): void;
  /** Freezes a track, or lets it thaw (core/freeze.ts). */
  onFreeze(id: string, on: boolean): void;
  /** Opens the Analyse window for a track, or with null for the whole song. */
  onAnalyse(id: string | null): void;
}

/** The mark of an effect track, in place of the buttons for notes. */
export const EffectChip = () =>
  <span className="trk-fx" title="An effect track: other tracks send some of their sound here with their → sliders. It stays heard when you solo another track.">Effect track</span>;

/** The head of a track's row. armed: whether it is the one recorded; place: where it is in the list, of `count`; load: its share of the processor, once measured; loudness: reads how loud a track is, for its meter, or null while no one sees it; lines: how many of its knobs follow a line, and whether those are shown. */
export function TrackHeader({ track: t, engine, lineActions, effects, shown, armed, place, count, load, loudness, lines, frozen, edits, actions, onGrip }: {
  track: Track; engine: Engine; frozen: FrozenView; lineActions: MixLineActions;
  /** The song's effect tracks, which this one can send to, with their names. */
  effects: readonly { id: string; name: string }[];
  shown: boolean; armed: boolean; place: number; count: number; load?: number; loudness: ((id: string) => readonly [number, number]) | null; lines: { count: number; open: boolean; toggle(): void }; edits: SongEdits; actions: TrackActions; onGrip(e: React.PointerEvent): void;
}) {
  const name = trackName(t), played = instrumentName(t.instrument);
  const bar = <i className="pm-bar pm-inline" style={{ background: instrumentColor(t.instrument) }} />;
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const palette = useSettings().trackPalette;
  const [renaming, setRenaming] = useState(false);
  const tip = useMemo(() => instrumentTip(played, t.instrument), [played, t.instrument]);
  const move = (by: number) => edits.change(s => moveTrack(s, t.id, place + by), `Moved the track “${name}” ${by < 0 ? 'up' : 'down'}`);
  const effect = isEffectTrack(t);
  /** A button with a light, for one of the track's settings. set: the song with it switched, or what else a click does. */
  const toggle = (kind: string, on: boolean, text: React.ReactNode, label: string, title: string, set: ((s: Song) => Song) | { act(): void; disabled?: boolean }) =>
    <TrackToggle track={t} kind={kind} on={on} text={text} label={label} title={title} set={set} edits={edits} />;
  const pick = (act: string) => {
    if (act === 'rename') setRenaming(true);
    else if (act === 'dup') actions.onDuplicate(t.id);
    else if (act === 'copy') actions.onCopy(t.id);
    else if (act === 'cut') actions.onCut(t.id);
    else if (act === 'paste') actions.onPaste(t.id);
    else if (act === 'analyse') actions.onAnalyse(t.id);
    else if (act === 'freeze') actions.onFreeze(t.id, !t.frozen);
    else if (act === 'up') move(-1);
    else if (act === 'down') move(1);
    else if (act === 'remove') actions.onRemove(t.id);
  };

  return (
    <div className="trk-head" onContextMenu={e => { if (!(e.target as Element).closest('input')) { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); } }}>
      <div className="trk-line">
        <button className="trk-grip" aria-label={`Move ${name}`} title="Drag to move the track, or use the up and down arrow keys" disabled={count === 1} onPointerDown={onGrip}
          onKeyDown={e => {
            const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
            if (by && place + by >= 0 && place + by < count) { e.preventDefault(); move(by); }
          }}>⠿</button>
        {lines.count > 0 && <button className="trk-lines" aria-expanded={lines.open} aria-label={`Lines of ${name}`} onClick={lines.toggle}
          title={`${lines.count === 1 ? 'One knob follows a line' : `${lines.count} knobs follow lines`} along the song. Click to ${lines.open ? 'hide' : 'show'} ${lines.count === 1 ? 'it' : 'them'}.`}>{lines.open ? '▾' : '▸'} {lines.count}</button>}
        {renaming
          ? <NameField name={t.name ?? ''} placeholder={instrumentName(t.instrument)} onDone={n => { setRenaming(false); if (n !== null) edits.change(s => renameTrack(s, t.id, n), `Renamed the track “${name}”`); }} />
          : <button className="trk-name" aria-current={shown} onClick={() => actions.onInstrument(t.id)} onDoubleClick={() => setRenaming(true)} {...tipAttrs(tip)}>
            {name === played ? <>{bar}{name}</> : <>{name}<small>{bar}{played}</small></>}</button>}
        {!effect && <NoteRoute track={t} onTrackIn={() => actions.onTrackIn(t.id)} />}
        {t.frozen && <FrozenChip id={t.id} name={name} frozen={frozen} onThaw={() => actions.onFreeze(t.id, false)} />}
        {load !== undefined && !frozen.playing.has(t.id) && <span className={'trk-load ' + loadLevel(load)} title="How much of the computer this track’s sound takes while all its voices sound, roughly. Freeze the track in its ⋯ menu to spare that.">{Math.round(load * 100)}%</span>}
        <button className="trk-del" aria-label={`Delete ${name}`} title="Delete this track. Undo brings it back." onClick={() => actions.onRemove(t.id)}><BinIcon /></button>
        <button className="trk-more" aria-haspopup="menu" aria-label={`Menu of ${name}`} title="Rename, colour, copy, move, freeze or delete this track"
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 2 }); }}>⋯</button>
      </div>
      <div className="trk-line">
        <MixToggles track={t} edits={edits} between={effect
          ? <EffectChip />
          : toggle('arm', armed, 'R', 'Arm', 'Arm: play this track from the computer keyboard and MIDI, ready to record. The record button in the toolbar starts recording.',
            { act: () => actions.onArm(t.id), disabled: t.off })} />
        {!effect && toggle('mic', !!t.mic, MIC_ICON, 'Record the microphone on',
          t.mic ? 'Mic: recording this track records the microphone or line input, as a recording on the track. Click to record notes instead.'
            : 'Mic: switch on to record a voice or an instrument from the microphone onto this track, in place of notes. Arm it with R and press record.',
          s => updateTrack(s, t.id, x => { const { mic: _was, ...rest } = x; return x.mic ? rest : { ...rest, mic: true }; }))}
        {!effect && toggle('follow', followsSong(t), 'Follow', 'Follow the song with', 'Follow: this track’s sequencers start, stop and keep time with the song. Switch off to run them at their own tempo.',
          s => followTrack(s, t.id, !followsSong(t)))}
        <div className="trk-mix">
          <TrackVolume track={t} engine={engine} lines={lineActions} edits={edits} />
          <TrackPan track={t} engine={engine} lines={lineActions} edits={edits} />
        </div>
      </div>
      {!effect && <TrackSends track={t} effects={effects} edits={edits} />}
      {loudness && <LevelMeter read={() => loudness(t.id)} label={`How loud ${name} is, left and right`} />}
      {menu && (
        <ModuleMenu x={menu.x} y={menu.y} title={name} color={t.color} onClose={() => setMenu(null)} onPick={pick}
          items={[
            { act: 'rename', label: 'Rename…', keys: 'Double-click' },
            { act: 'copy', label: 'Copy track', keys: 'Ctrl+C', sep: true },
            { act: 'cut', label: 'Cut track', keys: 'Ctrl+X' },
            { act: 'paste', label: 'Paste track below', keys: 'Ctrl+V', disabled: trackClipboard.read()?.kind !== 'track' },
            { act: 'dup', label: 'Duplicate track', keys: 'Ctrl+D' },
            { act: 'up', label: 'Move up', disabled: place === 0, sep: true },
            { act: 'down', label: 'Move down', disabled: place === count - 1 },
            ...(effect ? [] : [{ act: 'freeze', label: t.frozen ? 'Unfreeze' : 'Freeze: spare the processor', sep: true }, { act: 'analyse', label: 'Analyse the sound…' }]),
            { act: 'remove', label: 'Delete track', keys: 'Del', sep: true },
          ]}>
          <Swatches label="Track colour" palette={palette} current={t.color}
            onPick={c => { setMenu(null); edits.change(s => colorTrack(s, t.id, c), `Coloured the track “${name}” ${cableColorName(c).toLowerCase()}`); }} />
        </ModuleMenu>
      )}
    </div>
  );
}

/** The field a track is renamed in. onDone gets the new name on Enter or on leaving the field, or null on Esc or for no change. */
function NameField({ name, placeholder, onDone }: { name: string; placeholder: string; onDone(name: string | null): void }) {
  const done = useRef(false);
  const end = (value: string | null) => {
    if (done.current) return; // removing the field also makes it lose the focus
    done.current = true;
    onDone(value === name ? null : value);
  };
  return (
    <input className="trk-rename" autoFocus defaultValue={name} placeholder={placeholder} maxLength={MAX_INSTRUMENT_NAME} aria-label="Track name"
      title="Leave it empty to use the instrument’s name" onFocus={e => e.target.select()} onBlur={e => end(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') end(e.currentTarget.value); else if (e.key === 'Escape') end(null); }} />
  );
}
