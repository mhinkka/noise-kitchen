// The head of a track's row: its name, where its notes go, how heavy it is, its place in the mix, and a menu to
// rename, colour, duplicate, move and remove it.
import { useMemo, useRef, useState } from 'react';
import { CABLE_COLOR_NAMES, CABLE_COLORS } from '../../core/cableColors';
import { instrumentName, MAX_INSTRUMENT_NAME } from '../../core/instrumentInfo';
import { colorTrack, followsSong, followTrack, MAX_TRACK_VOL, mixTrack, moveTrack, renameTrack, trackName, type Song, type Track } from '../../core/song';
import { noteRoute } from '../../core/songPlayback';
import { tipAttrs } from '../dropMenu';
import { loadLevel } from '../loadMeter';
import { ModuleMenu } from '../moduleMenu';
import { instrumentTip } from '../presetMenu';
import type { SongEdits } from './songEdits';

/** A volume or pan slider. All the moves of one drag, or one visit with the keyboard, make one undo step. */
function MixSlider({ label, short, track, value, min, max, edits, onValue }: {
  label: string; short: string; track: string; value: number; min: number; max: number; edits: SongEdits; onValue(s: Song, v: number): Song;
}) {
  const fresh = useRef(true);
  const again = () => { fresh.current = true; };
  return (
    <label className="trk-slide" title={label}><span>{short}</span>
      <input type="range" aria-label={`${label} of ${track}`} min={min} max={max} step={0.01} value={value} onPointerDown={again} onFocus={again}
        onChange={e => {
          const v = +e.target.value;
          if (fresh.current) { edits.begin(); fresh.current = false; }
          edits.set(s => onValue(s, v));
        }} />
    </label>
  );
}

/** Where the track's notes go, or what is missing for the instrument to play them. */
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
  onShow(id: string): void;
  onDuplicate(id: string): void;
  onRemove(id: string): void;
  /** Adds a TRACK IN to the track's instrument, so that its notes can be patched. */
  onTrackIn(id: string): void;
  /** Arms a track for playing and recording, or disarms it. */
  onArm(id: string): void;
}

/** The head of a track's row. armed: whether it is the one recorded; place: where it is in the list, of `count`; load: its share of the processor, once measured. */
export function TrackHeader({ track: t, shown, armed, place, count, load, edits, actions, onGrip }: {
  track: Track; shown: boolean; armed: boolean; place: number; count: number; load?: number; edits: SongEdits; actions: TrackActions; onGrip(e: React.PointerEvent): void;
}) {
  const name = trackName(t);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const tip = useMemo(() => instrumentTip(instrumentName(t.instrument), t.instrument), [t.instrument]);
  const move = (by: number) => edits.change(s => moveTrack(s, t.id, place + by));

  /** A button with a light, for one of the track's settings. set: the song with it switched, or what else a click does. */
  const toggle = (kind: string, on: boolean, text: string, label: string, title: string, set: ((s: Song) => Song) | { act(): void; disabled?: boolean }) => (
    <button className={`trk-tog trk-${kind}` + (on ? ' on' : '')} aria-pressed={on} aria-label={`${label} ${name}`} title={title}
      disabled={typeof set === 'object' && set.disabled} onClick={() => (typeof set === 'object' ? set.act() : edits.change(set))}><i className="swled" />{text}</button>
  );
  const pick = (act: string) => {
    if (act === 'rename') setRenaming(true);
    else if (act === 'dup') actions.onDuplicate(t.id);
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
        {renaming
          ? <NameField name={t.name ?? ''} placeholder={instrumentName(t.instrument)} onDone={n => { setRenaming(false); if (n !== null) edits.change(s => renameTrack(s, t.id, n)); }} />
          : <button className="trk-name" aria-current={shown} onClick={() => actions.onShow(t.id)} onDoubleClick={() => setRenaming(true)} {...tipAttrs(tip)}>{name}</button>}
        <NoteRoute track={t} onTrackIn={() => actions.onTrackIn(t.id)} />
        {load !== undefined && <span className={'trk-load ' + loadLevel(load)} title="How much of the computer this track’s sound takes, roughly">{Math.round(load * 100)}%</span>}
        <button className="trk-more" aria-haspopup="menu" aria-label={`Menu of ${name}`} title="Rename, colour, duplicate, move or remove this track"
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 2 }); }}>⋯</button>
      </div>
      <div className="trk-line">
        {toggle('enabled', !t.off, 'Enabled', 'Enable', t.off ? 'Enabled: this track is off and is not computed. Switch it on to play it.' : 'Enabled: switch off to stop computing this track, which spares the processor',
          s => mixTrack(s, t.id, { off: !t.off }))}
        {toggle('arm', armed, 'R', 'Arm', 'Arm: play this track from the computer keyboard and MIDI, ready to record. The record button in the toolbar starts recording.',
          { act: () => actions.onArm(t.id), disabled: t.off })}
        {toggle('mute', !!t.mute, 'M', 'Mute', 'Mute: silence this track', s => mixTrack(s, t.id, { mute: !t.mute }))}
        {toggle('solo', !!t.solo, 'S', 'Solo', 'Solo: hear only the soloed tracks', s => mixTrack(s, t.id, { solo: !t.solo }))}
        {toggle('follow', followsSong(t), 'Follow', 'Follow the song with', 'Follow: this track’s sequencers start, stop and keep time with the song. Switch off to run them at their own tempo.',
          s => followTrack(s, t.id, !followsSong(t)))}
        <div className="trk-mix">
          <MixSlider label="Volume" short="Vol" track={name} value={t.vol} min={0} max={MAX_TRACK_VOL} edits={edits} onValue={(s, vol) => mixTrack(s, t.id, { vol })} />
          <MixSlider label="Pan" short="Pan" track={name} value={t.pan} min={-1} max={1} edits={edits} onValue={(s, pan) => mixTrack(s, t.id, { pan })} />
        </div>
      </div>
      {menu && (
        <ModuleMenu x={menu.x} y={menu.y} title={name} color={t.color} onClose={() => setMenu(null)} onPick={pick}
          items={[
            { act: 'rename', label: 'Rename…', keys: 'Double-click' },
            { act: 'dup', label: 'Duplicate track' },
            { act: 'up', label: 'Move up', disabled: place === 0, sep: true },
            { act: 'down', label: 'Move down', disabled: place === count - 1 },
            { act: 'remove', label: 'Remove track', disabled: count === 1, sep: true },
          ]}>
          <div className="swatches" role="group" aria-label="Track colour">
            {CABLE_COLORS.map((c, i) => (
              <button key={c} className={'swatch' + (c === t.color ? ' cur' : '')} style={{ background: c }} aria-label={CABLE_COLOR_NAMES[i]} aria-pressed={c === t.color} title={CABLE_COLOR_NAMES[i]}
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
