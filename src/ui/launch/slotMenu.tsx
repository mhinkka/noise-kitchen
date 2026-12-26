// The menu of a place in the grid of clips to launch: what is done with the clip there, or what can go into an empty place.
import { useState } from 'react';
import { GAIN_STEP_DB, isAudioClip, withGain } from '../../core/audioClips';
import { withBack, withSemis } from '../../core/audioTurn';
import { lookOf, showClips } from '../../core/clipLook';
import { barAt } from '../../core/bars';
import { humanTargets } from '../../core/humanize';
import { changeSlot, slotLength, slotPlace } from '../../core/launchGrid';
import { clearedLine, withoutLine } from '../../core/clipPainting';
import { slotSong } from '../../core/slotSong';
import { slotState, type LaunchState } from '../../core/launch';
import type { Clip, Song } from '../../core/song';
import { clipsLabel } from '../../core/undoLabels';
import { HumanizeMenu, type HumanizeAt } from '../humanizeMenu';
import { ModuleMenu, subMenu, type MenuChild, type ModMenuItem } from '../moduleMenu';
import { backItem, BOUNCE_ITEM, clearItems, fitItem, gainItems, inGroups, lineOfAct, LINKED_TIP, lookItems, lookLabel, lookOfAct, semisItem } from '../tracks/clipMenu';
import { FitMenu } from '../tracks/fitMenu';
import { NumberMenu } from '../tracks/numberMenu';
import type { SongEdits } from '../tracks/songEdits';
import { TransposeMenu } from '../tracks/useClipActs';
import { trackClipboard } from '../tracks/trackClipboard';
import { slotEdits } from './slotEdits';
import type { SlotAt } from '../../core/launchCopy';
import type { Slots } from './useSlots';

/** The lengths offered, in bars. */
const LENGTHS = [1, 2, 4, 8, 16];

/** samples: the menu of stored samples for a place; onTimeline: puts the selected clips on the timeline, linked or not; onOpen: shows a clip's notes; onSampleInfo: tells about a sample; onBounce: turns clips into recordings. */
export function SlotMenu({ slots, song, state, edits, samples, onTimeline, onOpen, onSampleInfo, onBounce }: {
  slots: Slots; song: Song; state: LaunchState; edits: SongEdits; samples(at: SlotAt): MenuChild; onTimeline(linked: boolean): void; onOpen(clipId: string): void; onSampleInfo(id: string): void; onBounce(clips: readonly string[]): void;
}) {
  const { menu, selected } = slots, [human, setHuman] = useState<(HumanizeAt & { clipId: string }) | null>(null);
  const [fitting, setFitting] = useState<{ x: number; y: number; clipId: string } | null>(null), [asking, setAsking] = useState<{ x: number; y: number; bars: number } | null>(null);
  const bar = barAt(song, 0).length, clip = menu?.clipId ? slotPlace(song, menu.clipId)?.clip : undefined, take = clip && isAudioClip(clip) ? clip.audio : undefined, some = selected.length > 1;
  const setBars = (bars: number) => edits.change(s => selected.reduce((x, id) => changeSlot(x, id, c => slotLength(c, bars * bar)), s), clipsLabel('Changed the length of', selected.length));
  const lengths: MenuChild = {
    read: () => ({ entries: [
      ...LENGTHS.map(n => ({ key: `${n}`, label: `${n} ${n === 1 ? 'bar' : 'bars'}`, cur: !!clip && Math.abs(clip.length - n * bar) < 1e-6, onSelect: () => setBars(n) })),
      { key: 'other', label: 'Another…', sep: true, onSelect: () => setAsking({ x: menu!.x, y: menu!.y, bars: +((clip?.length ?? bar) / bar).toFixed(2) }) },
    ] }),
    onChange: () => () => {},
  };
  const gain = (up: boolean) => edits.change(s => selected.reduce((x, id) => changeSlot(x, id, (c: Clip) => (isAudioClip(c) ? withGain(c, up ? GAIN_STEP_DB : -GAIN_STEP_DB) : c)), s), `Made ${some ? 'recordings' : 'a recording'} ${up ? 'louder' : 'quieter'}`);
  const [semis, setSemis] = useState<{ x: number; y: number; now: number } | null>(null);
  const each = (fn: (c: Clip) => Clip, did: string) => edits.change(s => selected.reduce((x, id) => changeSlot(x, id, fn), s), `${did.replace('#', some ? 'recordings' : 'a recording')}`);
  const pick = (act: string) => {
    const at = menu!, look = lookOfAct(act);
    if (look) edits.change(s => showClips(s, selected, look), lookLabel(look, selected.length));
    else if (act === 'launch') slots.on.press(at.trackId, at.sceneId);
    else if (act === 'edit') onOpen(at.clipId!);
    else if (act === 'new') onOpen(slots.add(at));
    else if (act === 'humanize') { const own = slotSong(song, at.clipId!); if (own) setHuman({ x: at.x, y: at.y, clipId: at.clipId!, targets: humanTargets(own, [at.clipId!]) }); }
    else if (act === 'bounce') onBounce(selected.filter(id => slotPlace(song, id)?.clip.kind === 'notes'));
    else if (act === 'louder' || act === 'quieter') gain(act === 'louder');
    else if (lineOfAct(act)) each(c => withoutLine(c, lineOfAct(act)!), clearedLine(lineOfAct(act)!, selected.length));
    else if (act === 'fit') setFitting({ x: at.x, y: at.y, clipId: at.clipId! });
    else if (act === 'semis') setSemis({ x: at.x, y: at.y, now: take!.semis ?? 0 });
    else if (act === 'back') each(c => withBack(c, !take!.back, { bpm: song.bpm }), take!.back ? 'Turned # forwards again' : 'Turned # round');
    else if (act === 'sampleinfo') onSampleInfo(take!.sample);
    else if (act === 'copy' || act === 'cut') slots.copy(act === 'cut');
    else if (act === 'dup' || act === 'duplinked') slots.duplicate(act === 'duplinked');
    else if (act === 'paste' || act === 'pastelinked') slots.paste(at, act === 'pastelinked');
    else if (act === 'timeline' || act === 'timelinelinked') onTimeline(act === 'timelinelinked');
    else if (act === 'unlink') slots.unlink();
    else if (act === 'remove') slots.remove();
  };
  const copied = trackClipboard.read()?.kind === 'clips', is = menu ? slotState(state, song, menu.trackId, menu.sceneId) : 'empty';
  const paste: ModMenuItem[] = [{ act: 'paste', label: 'Paste clips here', keys: 'Ctrl+V', disabled: !copied }, ...(copied ? [{ act: 'pastelinked', label: 'Paste linked clips here', keys: 'Ctrl+Shift+V', tip: LINKED_TIP }] : [])];
  const items: ModMenuItem[] = !menu ? [] : !clip ? inGroups([
    [{ act: 'new', label: 'New clip here', keys: 'Double-click' }, { act: 'sample', label: 'Add a sample', child: samples(menu) }],
    paste,
  ]) : inGroups([
    [{ act: 'launch', label: is === 'plays' ? 'Stop it' : 'Launch it', keys: 'Enter' }],
    [
      ...(take ? [
        { act: 'edit', label: 'Edit the recording', keys: 'Double-click', disabled: some }, fitItem(take, some), ...subMenu('volume', 'Volume', [...gainItems(take), ...clearItems(take, 'levels')]),
        semisItem(take), ...clearItems(take, 'bends'), backItem(take), { act: 'sampleinfo', label: 'Sample properties…', disabled: some },
      ] : [{ act: 'edit', label: 'Edit the notes', keys: 'Double-click', disabled: some }, { act: 'humanize', label: 'Humanize the notes…', disabled: some || !clip.notes.length }, BOUNCE_ITEM, ...lookItems(lookOf(song, selected, clip.id))]),
      { act: 'length', label: 'Length', child: lengths },
    ],
    [
      { act: 'copy', label: 'Copy', keys: 'Ctrl+C' }, { act: 'cut', label: 'Cut', keys: 'Ctrl+X' }, ...paste.map(p => ({ ...p, label: p.label.replace('here', 'in its place') })),
      { act: 'dup', label: 'Duplicate to the next scene', keys: 'Ctrl+D' }, ...(take ? [] : [{ act: 'duplinked', label: 'Duplicate linked', keys: 'Ctrl+Shift+D', tip: LINKED_TIP }]),
    ],
    [
      { act: 'timeline', label: 'Put on the timeline at the playhead', tip: 'A copy goes on the same track. Drag its end to repeat it.' },
      ...(take ? [] : [{ act: 'timelinelinked', label: 'Put on the timeline, linked', tip: LINKED_TIP }]),
    ],
    clip.link ? [{ act: 'unlink', label: 'Unlink', tip: 'From now on it changes by itself. Its notes stay as they are.' }] : [],
    [{ act: 'remove', label: 'Remove', keys: 'Del' }],
  ]);
  const fitSong = fitting && slotSong(song, fitting.clipId);
  return <>
    {menu && <ModuleMenu x={menu.x} y={menu.y} title={some && clip ? `${selected.length} clips` : slots.nameOf(menu)} items={items} onPick={pick} onClose={slots.closeMenu} />}
    {human && <HumanizeMenu {...human} edits={slotEdits(edits, human.clipId)} onClose={() => setHuman(null)} />}
    {fitting && fitSong && <FitMenu {...fitting} song={fitSong} selected={[fitting.clipId]} edits={slotEdits(edits, fitting.clipId)} onClose={() => setFitting(null)} />}
    {semis && <TransposeMenu {...semis} onSemis={n => each(c => withSemis(c, n), 'Transposed #')} onClose={() => setSemis(null)} />}
    {asking && <NumberMenu x={asking.x} y={asking.y} title="Length of the clip" unit="bars" act="Set it" value={asking.bars} min={0.25} max={256} step={0.25} onNumber={setBars} onClose={() => setAsking(null)} />}
  </>;
}
