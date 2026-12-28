// Rebuild as tracks: listens to a recording of music, says which parts were found and how sure each is, and writes those wanted as tracks under the recording,
// in a group. Where the assistant is enabled, it may choose and shape the instruments then. The rules are in core/rebuilt.ts. See decision 161.
import { useCallback, useMemo, useState } from 'react';
import type { DrumHit } from '../../core/analysis/drumsHeard';
import { soundAnalysis } from '../../audio/soundAnalysis';
import type { Progress } from '../../audio/workerRunner';
import { REBUILT, REBUILT_NAMES, REBUILT_WITH, rebuildHeard, rebuilt, type RebuiltPart } from '../../core/rebuilt';
import { canBeSampled } from '../../core/recordedSounds';
import { asChosen } from '../../core/instrumentInfo';
import type { Song } from '../../core/song';
import { placedClips } from '../../core/timeline';
import { sampleName } from '../../audio/samples';
import type { Patch } from '../../core/types';
import { presetNamed } from '../../presets';
import type { AssistantLoop } from '../ai/assistantLoop';
import type { Improvement } from '../ai/improver';
import { ImproveChoice, NO_ROOM, useImprovement } from '../midiImport/improveChoice';
import { getSettings } from '../settings';
import { SmallDialog } from '../smallDialog';
import { useRecordedSounds } from './recordedSounds';
import { HeardState, ListenButton, useHeardMusic } from './heardForm';

/** What is asked for: the song that holds the recording, the clip that plays it, and what the undo step is called. */
export interface RebuildSubject { song: Song; clipId: string; label: string }

/** A built-in instrument, under its own name. */
const playing = (name: string): Patch => { const p = presetNamed(name)!; return asChosen(p.patch, name, p); };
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
  /** The parts to be played by sounds of the recording, rather than by a built-in instrument. */
  const [sampled, setSampled] = useState<Partial<Record<RebuiltPart, boolean>>>({}), [making, setMaking] = useState(false), [failed, setFailed] = useState('');
  const sample = placedClips(song, [clipId])[0]?.clip.audio?.sample ?? '', sounds = useRecordedSounds(ctx, sample, parts, chosen.some(p => sampled[p]), key);
  const fromRecording = (p: RebuiltPart) => canBeSampled(p) && !!sampled[p] && sounds.has(p), waiting = sounds.found === undefined && chosen.some(p => sampled[p]);
  const improvement = useImprovement(loop, 'recording', song.name ?? 'Song');
  const make = async () => {
    const played = instruments(), warnings: string[] = [];
    setMaking(true);
    try {
      for (const p of chosen) if (canBeSampled(p) && fromRecording(p)) {
        const { patch, warning } = await sounds.instrument(p, sampleName(sample) ?? 'a recording');
        played[p] = patch;
        if (warning) warnings.push(warning);
      }
    } catch (e) { setFailed(e instanceof Error ? e.message : 'The sounds could not be kept.'); return; } finally { setMaking(false); }
    const made = parts && rebuilt(song, clipId, parts, { key, parts: chosen, sections, instruments: played, palette: getSettings().trackPalette });
    if (!made?.group) return;
    const wrote = new Set(made.made.map(m => m.track)), how = improvement.plan(made.song, made.song.tracks.map(t => (wrote.has(t.id) ? {} : { byHand: true })));
    if (how === null) return;
    const names = made.made.map(m => `${REBUILT_NAMES[m.part].toLowerCase()} (${m.notes} notes)`).join(', ');
    onRebuilt(made.song, made.group, `Rebuilt as tracks: ${names}.${made.muted ? ' The recording is muted, so that you hear them alone: press M on it to compare.' : ''}${warnings.length ? ` ${warnings[0]}` : ''}`, how && { ...how, clip: clipId });
    onClose();
  };
  return (
    <SmallDialog id="rebuild-title" title="Rebuild as tracks" className="heard-dialog rebuild-dialog" onCancel={onClose} resizable={{ w: 340, h: 320 }} buttons={<>
      <ListenButton heard={heard} />
      <button className="heard-use" disabled={!chosen.length || waiting || making} onClick={() => void make()}>{making ? 'Keeping the sounds…' : 'Rebuild'}</button>
      <button onClick={onClose}>Cancel</button>
    </>}>
      <p className="empty">Makes a draft with the tempo, chords, drums and bass of the recording; not a copy. It is for music with a steady beat, and does best where few instruments play at once.</p>
      <HeardState heard={heard} />
      {way && parts && <>
        <div className="heard-form">{heard.fields}</div>
        <h4>Tracks to make</h4>
        <div className="rebuild-parts">
          {REBUILT.map(p => { const { there, about } = parts.found[p]; return (
            <div key={p}>
              <label className={there ? '' : 'none'}>
                <input type="checkbox" checked={takes(p)} disabled={!there} onChange={e => setWanted(w => ({ ...w, [p]: e.target.checked }))} />
                <span><b>{REBUILT_NAMES[p]}</b> {about}</span>
              </label>
              {canBeSampled(p) && takes(p) && <div className="rebuild-with">
                <label>Played by
                  <select value={sampled[p] ? 'sounds' : 'built-in'} onChange={e => setSampled(s => ({ ...s, [p]: e.target.value === 'sounds' }))}>
                    <option value="built-in">{REBUILT_WITH[p]}</option>
                    <option value="sounds">Sounds of the recording</option>
                  </select>
                </label>
                {sampled[p] && sounds.list(p)}
              </div>}
            </div>
          ); })}
          <label className={parts.form.length && !song.sections?.length ? '' : 'none'}>
            <input type="checkbox" checked={sections && !!parts.form.length && !song.sections?.length} disabled={!parts.form.length || !!song.sections?.length} onChange={e => setSections(e.target.checked)} />
            <span><b>Sections</b> {song.sections?.length ? 'the song has its own already' : parts.form.length ? `${parts.form.length} parts, named by letters: the same letter where the music comes back` : 'none, as it hardly changes'}</span>
          </label>
        </div>
        <ImproveChoice {...improvement.shown} />
        {failed && <p className="note bad" role="alert">{failed}</p>}
        {improvement.noRoom && <p className="note bad" role="alert">{NO_ROOM}</p>}
        <p className="empty">Before you share the result: if others made the music, you need their permission.</p>
      </>}
    </SmallDialog>
  );
}
