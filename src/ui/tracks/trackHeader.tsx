// The head of a track's row: its name, where its notes go, how heavy it is, its place in the mix with what it sends to effect tracks,
// and a menu to rename, colour, copy, move and delete it.
import { useMemo, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { cableColorName } from '../../core/cableOps';
import { instrumentColor, instrumentName, MAX_INSTRUMENT_NAME } from '../../core/instrumentInfo';
import { joinGroup, ungroup } from '../../core/groups';
import { colorTrack, renameTrack, trackName, type Song, type Track } from '../../core/song';
import { isEffectTrack } from '../../core/sends';
import { noteRoute, runsOnNotes } from '../../core/songPlayback';
import { tipAttrs } from '../menuLists';
import { FrozenChip } from '../frozen';
import type { FrozenView } from '../useFrozenTracks';
import { LevelMeter } from '../levelMeter';
import { ModuleMenu, subMenu } from '../moduleMenu';
import { useSettings } from '../settings';
import { Swatches } from '../swatches';
import { BinIcon } from '../deleteButton';
import type { SongEdits } from './songEdits';
import { pasteItems } from '../copyEntries';
import { GroupButton, type GroupFolds } from './groupView';
import type { Ducks } from '../../core/ducking';
import { DuckMenu, duckChoices } from './duckMenu';
import { useHeadPress } from './headPress';
import { InstrumentPick, playedTip, type InstrumentActions } from './instrumentPick';
import { NameField } from './nameField';
import { TrackPan, TrackSends, TrackVolume, type MixLineActions, type SendTarget } from './trackMix';
import { playsNotes, TrackSwitches } from './trackSwitches';

/** What is missing for the instrument to play the track's notes, if anything is. runs: whether they run its sequencers, so that nothing is. */
function NoRoute({ route: { names, unpatched }, runs, onTrackIn }: { route: ReturnType<typeof noteRoute>; runs: boolean; onTrackIn(): void }) {
  if (names.length || runs) return null;
  if (unpatched) return <span className="trk-route trk-noroute" title="Nothing plays this track’s notes yet. Patch V/Oct and Gate on TRACK IN, as from a keyboard.">Patch TRACK IN</span>;
  return (
    <button className="trk-route trk-noroute" onClick={onTrackIn}
      title="This instrument takes no notes. Click to add a TRACK IN module, then patch its V/Oct and Gate.">+ TRACK IN</button>
  );
}

/** What the head of a row asks of the app. */
export interface TrackActions extends InstrumentActions {
  /** A track was chosen, such as by pressing one of its clips. */
  onShow(id: string): void;
  /** The name on a track was clicked: its instrument is asked for. */
  onInstrument(id: string): void;
  onDuplicate(id: string): void;
  /** Copies a track to the clipboard; onCut also deletes it. */
  onCopy(id: string): void;
  onCut(id: string): void;
  /** Pastes what is on the clipboard: a track or an instrument below this track, and clips on it. */
  onPaste(id: string): void;
  /** Makes a new group with a track in it. */
  onGroup(id: string): void;
  /** Deletes a track, and with a group its tracks. */
  onRemove(id: string): void;
  /** Adds a TRACK IN to the track's instrument, so that its notes can be patched. */
  onTrackIn(id: string): void;
  /** Arms a track for playing and recording, or disarms it. */
  onArm(id: string): void;
  /** Freezes a track, or lets it thaw (core/freeze.ts). */
  onFreeze(id: string, on: boolean): void;
  /** Makes a recording of the track, on a new track. */
  onBounce(id: string): void;
  /** Opens the Analyse window for a track, or with null for the whole song. */
  onAnalyse(id: string | null): void;
}

/** The mark of an effect track, in place of the buttons for notes. */
export const EffectChip = () =>
  <span className="trk-fx" title="An effect track: other tracks send some of their sound here with their → sliders. It stays heard when you solo another track.">Effect track</span>;

/** The head of a track's row. number: its place in the song, from 1; armed: whether it is the one recorded; count: how many tracks the song has; loudness: reads how loud a track is, for its meter, or null while no one sees it; lines: how many of its knobs follow a line, and whether those are shown; unfold: for a slim head (headLayout.ts), whether all of it shows now, over the row of the track. */
export function TrackHeader({ track: t, number, engine, ducks, lineActions, effects, shown, armed, count, group, loudness, lines, unfold, frozen, edits, actions, onGrip }: {
  track: Track; number: number; engine: Engine; frozen: FrozenView; lineActions: MixLineActions;
  /** The song's effect tracks, which this one can send to, with their names. */
  effects: readonly SendTarget[];
  /** The ducking of the song. */
  ducks: Ducks;
  /** What concerns groups: those of the song, which are folded, how many tracks this one has if it is a group, whether it is in one that is switched off, and what moves the track a step up (−1) or down, or null where it cannot go. */
  group: { all: readonly { id: string; name: string }[]; folds: GroupFolds; members: number; off: boolean; step(by: 1 | -1): ((s: Song) => Song) | null };
  shown: boolean; armed: boolean; count: number; loudness: ((id: string) => readonly [number, number]) | null; lines: { count: number; open: boolean; toggle(): void }; unfold?: { open: boolean; toggle(): void }; edits: SongEdits; actions: TrackActions; onGrip(e: React.PointerEvent): void;
}) {
  const name = trackName(t), played = instrumentName(t.instrument);
  /** Whether the button of its instrument names the track too: one name for both needs no button of its own. */
  const oneName = !t.isGroup && name === played;
  const bar = <i className="pm-bar pm-inline" style={{ background: instrumentColor(t.instrument) }} />;
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const palette = useSettings().trackPalette;
  const [ducking, setDucking] = useState<{ x: number; y: number } | null>(null), under = ducks.sources.filter(x => x.id !== t.id);
  const [renaming, setRenaming] = useState(false);
  const press = useHeadPress(() => { if (!shown) actions.onShow(t.id); });
  const what = t.isGroup ? 'group' : 'track';
  const move = (by: 1 | -1) => { const step = group.step(by); if (step) edits.change(step, `Moved the ${what} “${name}” ${by < 0 ? 'up' : 'down'}`); };
  const effect = isEffectTrack(t), plays = playsNotes(t);
  const route = useMemo(() => noteRoute(t.instrument), [t.instrument]);
  const runs = useMemo(() => runsOnNotes(t.instrument), [t.instrument]);
  const tip = useMemo(() => playedTip(t), [t]);
  /** The tooltip of the track's name: by that name, which may be cut off in the head, and then what plays it. */
  const nameTip = { ...tip, tipTitle: name, subtitle: [`Instrument: ${played}`, tip.subtitle].filter(Boolean).join(' · ') };
  const pick = (act: string) => {
    if (act === 'rename') setRenaming(true);
    else if (act === 'dup') actions.onDuplicate(t.id);
    else if (act === 'reload') actions.reloading(t.id)?.();
    else if (act === 'copy') actions.onCopy(t.id);
    else if (act === 'cut') actions.onCut(t.id);
    else if (act === 'paste') actions.onPaste(t.id);
    else if (act === 'analyse') actions.onAnalyse(t.id);
    else if (act === 'freeze') actions.onFreeze(t.id, !t.frozen);
    else if (act === 'bounce') actions.onBounce(t.id);
    else if (act === 'ducking') setDucking(menu);
    else if (act === 'up') move(-1);
    else if (act === 'down') move(1);
    else if (act === 'group') actions.onGroup(t.id);
    else if (act === 'ungroup') edits.change(s => ungroup(s, t.id), `Dissolved the group “${name}”`);
    else if (act === 'leave') edits.change(s => joinGroup(s, t.id, undefined), `Took “${name}” out of its group`);
    else if (act.startsWith('join ')) edits.change(s => joinGroup(s, t.id, act.slice(5)), `Put “${name}” into the group “${group.all.find(g => g.id === act.slice(5))?.name}”`);
    else if (act === 'remove') actions.onRemove(t.id);
  };

  return (
    <div className={'trk-head' + (unfold?.open ? ' unfolded' : '')} {...press} onContextMenu={e => { if (!(e.target as Element).closest('input')) { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); } }}>
      <span className="trk-num">{number}</span>
      <div className="trk-line">
        <button className="trk-grip" aria-label={`Move ${name}`} title={t.isGroup ? 'Drag to move the group with its tracks, or use the up and down arrow keys' : 'Drag to move the track, into a group and out of it too, or use the up and down arrow keys. Drop it right on another track to group the two.'} disabled={count === 1} onPointerDown={onGrip}
          onKeyDown={e => {
            const by = ({ ArrowUp: -1, ArrowDown: 1 } as Record<string, 1 | -1 | undefined>)[e.key];
            if (by) { e.preventDefault(); move(by); }
          }}>⠿</button>
        {renaming
          ? <NameField label="Track name" title="Leave it empty to use the instrument’s name" max={MAX_INSTRUMENT_NAME} name={t.name ?? ''} placeholder={instrumentName(t.instrument)} onDone={n => { setRenaming(false); if (n !== null) edits.change(s => renameTrack(s, t.id, n), `Renamed the track “${name}”`); }} />
          : !oneName && <button className="trk-name" aria-current={shown} onClick={() => actions.onInstrument(t.id)} onDoubleClick={() => setRenaming(true)} {...tipAttrs(nameTip)}>
            {t.isGroup ? <>{name}<small>{bar}{played}</small></> : name}</button>}
        {/* What comes and goes stands before the instrument, and only the name gives way to it, so that every button after it stays in place */}
        {plays && <NoRoute route={route} runs={runs} onTrackIn={() => actions.onTrackIn(t.id)} />}
        {t.frozen && <FrozenChip id={t.id} name={name} frozen={frozen} onThaw={() => actions.onFreeze(t.id, false)} />}
        {lines.count > 0 && <button className="trk-lines" aria-expanded={lines.open} aria-label={`Lines of ${name}`} onClick={lines.toggle}
          title={`${lines.count === 1 ? 'One knob follows a line' : `${lines.count} knobs follow lines`} along the song. Click to ${lines.open ? 'hide' : 'show'} ${lines.count === 1 ? 'it' : 'them'}.`}>{lines.open ? '▾' : '▸'} {lines.count}</button>}
        {!t.isGroup && <InstrumentPick track={t} asName={oneName && !renaming ? { shown, onShow: () => actions.onShow(t.id) } : undefined} arrows={shown} actions={actions} />}
        <button className="trk-del" aria-label={`Delete ${name}`} title={`Delete this ${t.isGroup ? 'group and its tracks' : 'track'}. Undo brings it back.`} onClick={() => actions.onRemove(t.id)}><BinIcon /></button>
        <button className="trk-more" aria-haspopup="menu" aria-label={`Menu of ${name}`} title={t.isGroup ? 'Rename, colour, copy, move, dissolve or delete this group' : 'Rename, colour, copy, move, group, freeze or delete this track'}
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 2 }); }}>⋯</button>
      </div>
      <div className="trk-line">
        <TrackSwitches track={t} armed={armed} off={!!t.off || group.off} onArm={actions.onArm} edits={edits} instead={effect
          ? <EffectChip /> : <GroupButton name={name} count={group.members} folded={group.folds.has(t.id)} onFold={() => group.folds.toggle(t.id)} />} />
        {unfold && <button className="trk-unfold" aria-expanded={unfold.open} aria-label={`Controls of ${name}`} onClick={unfold.toggle}
          title={unfold.open ? 'Fold these controls away, to see the clips of the track' : 'Show the instrument, volume and pan of this track, and the rest of its controls'}>{unfold.open ? '▴' : '▾'}</button>}
        <div className="trk-mix">
          <TrackVolume track={t} engine={engine} lines={lineActions} edits={edits} />
          <TrackPan track={t} engine={engine} lines={lineActions} edits={edits} />
        </div>
      </div>
      <TrackSends track={t} engine={engine} effects={effects} ducks={ducks} edits={edits} />
      {loudness && <LevelMeter read={() => loudness(t.id)} label={`How loud ${name} is, left and right`} />}
      {menu && (
        <ModuleMenu x={menu.x} y={menu.y} title={name} color={t.color} onClose={() => setMenu(null)} onPick={pick}
          items={[
            { act: 'rename', label: 'Rename…', keys: oneName ? undefined : 'Double-click' },
            ...(actions.reloading(t.id) ? [{ act: 'reload', label: 'Reload instrument' }] : []),
            { act: 'copy', label: `Copy ${what}`, keys: 'Ctrl+C', sep: true },
            { act: 'cut', label: `Cut ${what}`, keys: 'Ctrl+X' },
            ...pasteItems('Paste below', 'Puts a copied track, or an instrument as a new track, below this one. Copied clips go on this track.'),
            { act: 'dup', label: `Duplicate ${what}`, keys: 'Ctrl+D' },
            ...subMenu('place', 'Move and group', [
              { act: 'up', label: 'Move up', disabled: !group.step(-1) },
              { act: 'down', label: 'Move down', disabled: !group.step(1) },
              ...(t.isGroup ? [{ act: 'ungroup', label: 'Dissolve: keep its tracks', sep: true }]
                : t.group !== undefined ? [{ act: 'leave', label: `Take out of “${group.all.find(g => g.id === t.group)?.name}”`, sep: true }]
                  : [{ act: 'group', label: 'New group with this track', sep: true }]),
              ...(t.isGroup ? [] : group.all.filter(g => g.id !== t.group).map(g => ({ act: `join ${g.id}`, label: `Put into “${g.name}”` }))),
            ]),
            ...(under.length ? [{ act: 'duck', label: 'Duck under', child: duckChoices(t, under, edits, () => setDucking(menu)), tip: 'Makes this track softer whenever another sounds, such as a bass under the kick drum, so that both are heard clearly.' }] : []),
            ...(under.some(x => x.id === t.duck?.by) ? [{ act: 'ducking', label: 'Ducking settings…' }] : []),
            ...subMenu('sound', 'Sound', [...(plays ? [{ act: 'freeze', label: t.frozen ? 'Unfreeze' : 'Freeze: spare the processor' },
              { act: 'bounce', label: 'Turn into recordings on a new track', tip: 'What the instrument plays becomes recordings, which you can split, fade and stretch. This track stays, switched off. Other programs call this bouncing.' }] : []),
            ...(effect ? [] : [{ act: 'analyse', label: 'Analyse the sound…' }])]),
            { act: 'remove', label: t.isGroup ? 'Delete with its tracks' : 'Delete track', keys: 'Del', sep: true },
          ]}>
          <Swatches label="Track colour" palette={palette} current={t.color}
            onPick={c => { setMenu(null); edits.change(s => colorTrack(s, t.id, c), `Coloured the track “${name}” ${cableColorName(c).toLowerCase()}`); }} />
        </ModuleMenu>
      )}
      {ducking && <DuckMenu {...ducking} track={t} sources={under} edits={edits} onClose={() => setDucking(null)} />}
    </div>
  );
}
