// The head of a track's row: its name, where its notes go, how heavy it is, its place in the mix with what it sends to effect tracks,
// and a menu to rename, colour, copy, move and delete it.
import { useMemo, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { MIX, type MixParam } from '../../core/mixLines';
import { cableColorName } from '../../core/cableOps';
import { instrumentColor, instrumentName, MAX_INSTRUMENT_NAME } from '../../core/instrumentInfo';
import { colorTrack, engineId, followsSong, followTrack, MAX_TRACK_VOL, MIX_PARAMS, mixTrack, moveTrack, renameTrack, trackName, updateTrack, type Song, type Track } from '../../core/song';
import { isEffectTrack, MAX_SEND, setSend } from '../../core/sends';
import { noteRoute } from '../../core/songPlayback';
import { tipAttrs } from '../dropMenu';
import { LevelMeter } from '../levelMeter';
import { loadLevel } from '../loadMeter';
import { MixSlider, type SliderLine } from '../mixSlider';
import type { OpenLines } from '../useLines';
import { ModuleMenu } from '../moduleMenu';
import { instrumentTip } from '../presetMenu';
import { useSettings } from '../settings';
import { BinIcon } from '../deleteButton';
import type { SongEdits } from './songEdits';
import { trackClipboard } from './trackClipboard';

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
}

/** The head of a track's row. armed: whether it is the one recorded; place: where it is in the list, of `count`; load: its share of the processor, once measured; loudness: reads how loud a track is, for its meter, or null while no one sees it; lines: how many of its knobs follow a line, and whether those are shown. */
export function TrackHeader({ track: t, engine, lineActions, effects, shown, armed, place, count, load, loudness, lines, edits, actions, onGrip }: {
  track: Track; engine: Engine; lineActions: Pick<OpenLines, 'automateMix' | 'removeMixLine'>;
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
  const move = (by: number) => edits.change(s => moveTrack(s, t.id, place + by));
  const effect = isEffectTrack(t), sendTo = effect ? [] : effects.filter(x => x.id !== t.id);
  /** What the volume or pan slider needs to follow its line. */
  const lineOf = (param: MixParam): SliderLine => {
    const at = { module: MIX, param };
    return {
      engine, id: engineId(t.id, MIX), pd: MIX_PARAMS[param], lined: !!t.auto?.[param]?.length,
      onAutomate: () => lineActions.automateMix(t.id, at), onRemove: () => lineActions.removeMixLine(t.id, at),
    };
  };

  /** A button with a light, for one of the track's settings. set: the song with it switched, or what else a click does. */
  const toggle = (kind: string, on: boolean, text: React.ReactNode, label: string, title: string, set: ((s: Song) => Song) | { act(): void; disabled?: boolean }) => (
    <button className={`trk-tog trk-${kind}` + (on ? ' on' : '')} aria-pressed={on} aria-label={`${label} ${name}`} title={title}
      disabled={typeof set === 'object' && set.disabled} onClick={() => (typeof set === 'object' ? set.act() : edits.change(set))}><i className="swled" />{text}</button>
  );
  const pick = (act: string) => {
    if (act === 'rename') setRenaming(true);
    else if (act === 'dup') actions.onDuplicate(t.id);
    else if (act === 'copy') actions.onCopy(t.id);
    else if (act === 'cut') actions.onCut(t.id);
    else if (act === 'paste') actions.onPaste(t.id);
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
          ? <NameField name={t.name ?? ''} placeholder={instrumentName(t.instrument)} onDone={n => { setRenaming(false); if (n !== null) edits.change(s => renameTrack(s, t.id, n)); }} />
          : <button className="trk-name" aria-current={shown} onClick={() => actions.onInstrument(t.id)} onDoubleClick={() => setRenaming(true)} {...tipAttrs(tip)}>
            {name === played ? <>{bar}{name}</> : <>{name}<small>{bar}{played}</small></>}</button>}
        {!effect && <NoteRoute track={t} onTrackIn={() => actions.onTrackIn(t.id)} />}
        {load !== undefined && <span className={'trk-load ' + loadLevel(load)} title="How much of the computer this track’s sound takes, roughly">{Math.round(load * 100)}%</span>}
        <button className="trk-del" aria-label={`Delete ${name}`} title="Delete this track. Undo brings it back." onClick={() => actions.onRemove(t.id)}><BinIcon /></button>
        <button className="trk-more" aria-haspopup="menu" aria-label={`Menu of ${name}`} title="Rename, colour, copy, move or delete this track"
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 2 }); }}>⋯</button>
      </div>
      <div className="trk-line">
        {toggle('enabled', !t.off, 'Enabled', 'Enable', t.off ? 'Enabled: this track is off and is not computed. Switch it on to play it.' : 'Enabled: switch off to stop computing this track, which spares the processor',
          s => mixTrack(s, t.id, { off: !t.off }))}
        {effect
          ? <span className="trk-fx" title="An effect track: other tracks send some of their sound here with their → sliders. It stays heard when you solo another track.">Effect track</span>
          : toggle('arm', armed, 'R', 'Arm', 'Arm: play this track from the computer keyboard and MIDI, ready to record. The record button in the toolbar starts recording.',
            { act: () => actions.onArm(t.id), disabled: t.off })}
        {toggle('mute', !!t.mute, 'M', 'Mute', 'Mute: silence this track', s => mixTrack(s, t.id, { mute: !t.mute }))}
        {toggle('solo', !!t.solo, 'S', 'Solo', 'Solo: hear only the soloed tracks', s => mixTrack(s, t.id, { solo: !t.solo }))}
        {!effect && toggle('mic', !!t.mic, MIC_ICON, 'Record the microphone on',
          t.mic ? 'Mic: recording this track records the microphone or line input, as a recording on the track. Click to record notes instead.'
            : 'Mic: switch on to record a voice or an instrument from the microphone onto this track, in place of notes. Arm it with R and press record.',
          s => updateTrack(s, t.id, x => { const { mic: _was, ...rest } = x; return x.mic ? rest : { ...rest, mic: true }; }))}
        {!effect && toggle('follow', followsSong(t), 'Follow', 'Follow the song with', 'Follow: this track’s sequencers start, stop and keep time with the song. Switch off to run them at their own tempo.',
          s => followTrack(s, t.id, !followsSong(t)))}
        <div className="trk-mix">
          <MixSlider label={`Volume of ${name}`} title="Volume" short="Vol" value={t.vol} min={0} max={MAX_TRACK_VOL} edits={edits} onValue={(s, vol) => mixTrack(s, t.id, { vol })} line={lineOf('vol')} />
          <MixSlider label={`Pan of ${name}`} title="Pan" short="Pan" value={t.pan} min={-1} max={1} edits={edits} onValue={(s, pan) => mixTrack(s, t.id, { pan })} line={lineOf('pan')} />
        </div>
      </div>
      {sendTo.length > 0 && (
        <div className="trk-sends" role="group" aria-label={`What ${name} sends to effect tracks`}>
          {sendTo.map(x => (
            <MixSlider key={x.id} label={`Send from ${name} to ${x.name}`} short={`→ ${x.name}`}
              title={`Send to ${x.name}: how much of this track goes into that effect track, after its volume and pan. Double-click for none.`}
              value={t.sends?.[x.id] ?? 0} min={0} max={MAX_SEND} reset={0} text={`${Math.round((t.sends?.[x.id] ?? 0) * 100)}%`} edits={edits}
              onValue={(s, v) => setSend(s, t.id, x.id, v)} />
          ))}
        </div>
      )}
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
            { act: 'remove', label: 'Delete track', keys: 'Del', sep: true },
          ]}>
          <div className="swatches" role="group" aria-label="Track colour">
            {palette.map(c => (
              <button key={c} className={'swatch' + (c === t.color ? ' cur' : '')} style={{ background: c }} aria-label={cableColorName(c)} aria-pressed={c === t.color} title={cableColorName(c)}
                onClick={() => { setMenu(null); edits.change(s => colorTrack(s, t.id, c)); }} />
            ))}
          </div>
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
