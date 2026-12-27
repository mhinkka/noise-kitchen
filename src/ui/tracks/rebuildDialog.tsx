// Rebuild as tracks: listens to a recording of music, says which parts were found and how sure each is, and writes those wanted as tracks under the recording,
// in a group. Where the assistant is enabled, it may choose and shape the instruments then. The rules are in core/rebuilt.ts. See decision 161.
import { useCallback, useMemo, useState } from 'react';
import type { DrumHit } from '../../core/analysis/drumsHeard';
import { soundAnalysis } from '../../audio/soundAnalysis';
import type { Progress } from '../../audio/workerRunner';
import { REBUILT, REBUILT_NAMES, REBUILT_WITH, rebuildHeard, rebuilt, type RebuiltPart } from '../../core/rebuilt';
import type { Song } from '../../core/song';
import type { Patch } from '../../core/types';
import { presetNamed } from '../../presets';
import type { AssistantLoop } from '../ai/assistantLoop';
import type { Improvement } from '../ai/improver';
import { ImproveChoice, NO_ROOM, useImprovement } from '../midiImport/improveChoice';
import { getSettings } from '../settings';
import { SmallDialog } from '../smallDialog';
import { HeardState, ListenButton, useHeardMusic } from './heardForm';

/** What is asked for: the song that holds the recording, the clip that plays it, and what the undo step is called. */
export interface RebuildSubject { song: Song; clipId: string; label: string }

/** A built-in instrument, under its own name. */
const playing = (name: string): Patch => ({ ...presetNamed(name)!.patch, name });
const instruments = () => Object.fromEntries(REBUILT.map(p => [p, playing(REBUILT_WITH[p])])) as Record<RebuiltPart, Patch>;

/** The dialog. onRebuilt: gets the song made, the group in it, what to tell, and how the assistant is to go on, if it is. It and onClose must stay the same while it is open. */
export function RebuildDialog({ ctx, subject: { song, clipId }, loop, onRebuilt, onClose }: { ctx: BaseAudioContext; subject: RebuildSubject; loop: AssistantLoop; onRebuilt(song: Song, group: string, said: string, how?: Improvement): void; onClose(): void }) {
  const [hits, setHits] = useState<readonly DrumHit[] | null>(null);
  const drums = useCallback(async (sample: string, progress: Progress) => { setHits(await soundAnalysis.drums(ctx, sample, progress)); }, [ctx]);
  const heard = useHeardMusic(ctx, song, clipId, drums), { music, way, key } = heard;
  const parts = useMemo(() => (music && way ? rebuildHeard(music, way, hits ?? []) : undefined), [music, way, hits]);
  /** What the user ticked or not; what is not here is as sure as it was heard. */
  const [wanted, setWanted] = useState<Partial<Record<RebuiltPart, boolean>>>({}), [sections, setSections] = useState(true);
  const takes = (p: RebuiltPart) => !!parts?.found[p].there && (wanted[p] ?? parts.found[p].sure), chosen = REBUILT.filter(takes);
  const improvement = useImprovement(loop, 'recording', song.name ?? 'Song');
  const make = () => {
    const made = parts && rebuilt(song, clipId, parts, { key, parts: chosen, sections, instruments: instruments(), palette: getSettings().trackPalette });
    if (!made?.group) return;
    const wrote = new Set(made.made.map(m => m.track)), how = improvement.plan(made.song, made.song.tracks.map(t => (wrote.has(t.id) ? {} : { byHand: true })));
    if (how === null) return;
    const names = made.made.map(m => `${REBUILT_NAMES[m.part].toLowerCase()} (${m.notes} notes)`).join(', ');
    onRebuilt(made.song, made.group, `Rebuilt as tracks: ${names}.${made.muted ? ' The recording is muted, so that you hear them alone: press M on it to compare.' : ''}`, how && { ...how, clip: clipId });
    onClose();
  };
  return (
    <SmallDialog id="rebuild-title" title="Rebuild as tracks" className="heard-dialog rebuild-dialog" onCancel={onClose} resizable={{ w: 340, h: 320 }} buttons={<>
      <ListenButton heard={heard} />
      <button className="heard-use" disabled={!chosen.length} onClick={make}>Rebuild</button>
      <button onClick={onClose}>Cancel</button>
    </>}>
      <p className="empty">Makes a draft with the tempo, chords, drums and bass of the recording; not a copy. It is for music with a steady beat, and does best where few instruments play at once.</p>
      <HeardState heard={heard} />
      {way && parts && <>
        <div className="heard-form">{heard.fields}</div>
        <h4>Tracks to make</h4>
        <div className="rebuild-parts">
          {REBUILT.map(p => { const { there, about } = parts.found[p]; return (
            <label key={p} className={there ? '' : 'none'}>
              <input type="checkbox" checked={takes(p)} disabled={!there} onChange={e => setWanted(w => ({ ...w, [p]: e.target.checked }))} />
              <span><b>{REBUILT_NAMES[p]}</b> {about}</span>
            </label>
          ); })}
          <label className={parts.form.length && !song.sections?.length ? '' : 'none'}>
            <input type="checkbox" checked={sections && !!parts.form.length && !song.sections?.length} disabled={!parts.form.length || !!song.sections?.length} onChange={e => setSections(e.target.checked)} />
            <span><b>Sections</b> {song.sections?.length ? 'the song has its own already' : parts.form.length ? `${parts.form.length} parts, named by letters: the same letter where the music comes back` : 'none, as it hardly changes'}</span>
          </label>
        </div>
        <ImproveChoice {...improvement.shown} />
        {improvement.noRoom && <p className="note bad" role="alert">{NO_ROOM}</p>}
        <p className="empty">Before you share the result: if others made the music, you need their permission.</p>
      </>}
    </SmallDialog>
  );
}
