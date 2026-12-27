// The part of the dialogs for MIDI and tracker files that offers to have the assistant improve the song as it is opened: whether to, what the music is, how far it
// may go, and whether to save the original too. Renders nothing while the assistant is not enabled. Its fields serve the song at hand
// too (ui/ai/modifyDialog.tsx). See decisions 69 and 150.
import { useState, type ReactNode, useSyncExternalStore } from 'react';
import { MAX_WISH, type ImprovedFile } from '../../core/ai/improve';
import { IMPROVE_LEVELS } from '../../core/ai/keepRule';
import type { TrackOrigin } from '../../core/ai/songDigest';
import type { Song } from '../../core/song';
import { useAssistantWay } from '../ai/assistantAccess';
import type { AssistantLoop } from '../ai/assistantLoop';
import type { Improvement } from '../ai/improver';
import { Choice, Toggle } from '../settingRows';
import { setSettings, useSettings } from '../settings';
import { savedSongs } from '../songLibrary';
import { keepOriginal, originalName } from './keepOriginal';

/** What is chosen for this file alone; whether to improve, and how far, are settings. */
interface ImproveFields { wish: string; keep: boolean }

/** What is chosen for one song, and saving its original when it is to be kept. */
export interface ImproveChosen {
  fields: ImproveFields; set(f: ImproveFields): void; originalAs: string; noRoom: boolean;
  /** Saves the original if that was asked for, and gives its name; undefined if it was not, null if there was no room for it. */
  original(song: Song): string | undefined | null;
}

/** Keeps what is chosen in a dialog. name: the song's name now. */
export function useImproveFields(name: string): ImproveChosen {
  const [fields, setFields] = useState<ImproveFields>({ wish: '', keep: false }), [noRoom, setNoRoom] = useState(false);
  const [taken] = useState(() => savedSongs.read().map(x => x.name));
  return {
    fields, noRoom, originalAs: originalName(name, taken), set: f => { setFields(f); setNoRoom(false); },
    original(song) {
      const as = fields.keep ? keepOriginal(song) : undefined;
      if (as === null) setNoRoom(true);
      return as;
    },
  };
}

/** Whether the song would be improved now: the user wants it, and the assistant is enabled and free. */
function useImproving(loop: AssistantLoop) {
  const way = useAssistantWay(), running = useSyncExternalStore(loop.subscribe, () => loop.running), { improveMidi } = useSettings();
  return { way, running, on: way !== null && !running && improveMidi };
}

/** Whether only the sounds of such a song may change: a tracker file has samples of its own, and what was heard in a recording is to be compared with it. */
const onlySounds = (file: ImprovedFile) => file === 'tracker' || file === 'recording';

/** What a dialog needs of the choice: whether the song is to be improved, what ImproveChoice shows, and whether there was no room for the original. */
export interface ImprovementChoice {
  on: boolean; noRoom: boolean; shown: ImproveChoiceProps;
  /** How to improve the song made, whose tracks come from these; undefined if it is not to be. Saves the original if asked to; null if there was no room for that. */
  plan(made: Song, tracks: readonly TrackOrigin[]): Improvement | undefined | null;
}

/** Keeps what is chosen in a dialog. file: what it opens; name: the song's name now. */
export function useImprovement(loop: AssistantLoop, file: ImprovedFile, name: string): ImprovementChoice {
  const { on } = useImproving(loop), { improveLevel } = useSettings();
  const chosen = useImproveFields(name);
  return {
    on, noRoom: chosen.noRoom, shown: { loop, file, chosen },
    plan(made, tracks) {
      if (!on) return undefined;
      // Saved before anything is opened or asked, so that without room for it nothing is spent
      const savedAs = chosen.original(made);
      if (savedAs === null) return null;
      return { file, level: onlySounds(file) ? 'sounds' : improveLevel, wish: chosen.fields.wish, tracks, savedAs };
    },
  };
}

/** What a dialog says when the original could not be saved. */
export const NO_ROOM = 'This browser has no room to save the original. Delete songs you no longer need, or untick it, and try again. Nothing has been changed yet.';

interface ImproveChoiceProps { loop: AssistantLoop; file: ImprovedFile; chosen: ImproveChosen }

/** What asking costs, by the way of asking. */
export const costText = (way: 'plan' | 'key') => (way === 'plan' ? 'It counts toward your Claude plan’s usage limits.' : 'It is paid with your API key, and the panel shows what it costs.');

/** What the first level may change where the instruments stay. */
const KEPT_SOUNDS = 'The knobs of the instruments, effects and levels. Every note, the tempo and the length stay as they are.';

/** What to go by, how far it may go and whether to keep the original: for a file being opened, and for the song at hand. keeps: whether every instrument stays; more: further choices of a dialog. */
export function ImproveHow({ file, chosen: { fields, set, originalAs }, keeps = false, more }: { file: ImprovedFile; chosen: ImproveChosen; keeps?: boolean; more?: ReactNode }) {
  const { improveLevel } = useSettings();
  return (
    <div className="midi-improve-how">
      <label className="midi-wish">
        <b>What is this music, or how should it sound? (optional)</b>
        <textarea value={fields.wish} rows={2} maxLength={MAX_WISH} placeholder="For example: Jarre composition, with slow strings and echoes"
          onChange={e => set({ ...fields, wish: e.target.value })} />
      </label>
      {onlySounds(file)
        ? <p className="empty">{file === 'tracker' ? 'It may add filters, effects and movement, and set the levels. The file’s samples, every note, the tempo and the length stay as they are.' : 'It chooses and shapes the instruments, mixes them, and compares the result with the recording. The notes stay as they were heard.'}</p>
        : <Choice label="What may change" value={improveLevel} help={keeps && improveLevel === 'sounds' ? KEPT_SOUNDS : IMPROVE_LEVELS.find(l => l.id === improveLevel)!.about}
          options={[...IMPROVE_LEVELS]} onChange={level => setSettings({ improveLevel: level })} />}
      {more}
      <Toggle label="Also save the original as its own song" value={fields.keep} onChange={keep => set({ ...fields, keep })}
        help={`Saved in this browser as “${originalAs}”, to compare with.`} />
    </div>
  );
}

/** The choice itself, to be shown above the list of parts. */
export function ImproveChoice({ loop, file, chosen }: ImproveChoiceProps) {
  const { way, running, on } = useImproving(loop);
  if (!way) return null;
  return (
    <div className="midi-improve">
      <Toggle label={file === 'recording' ? 'Have the assistant choose the instruments' : 'Modify it with the assistant'} value={on} disabled={running} onChange={improveMidi => setSettings({ improveMidi })}
        help={running ? 'The assistant is answering now. Wait for it to end, or stop it, to have it modify this song.'
          : `${file === 'recording' ? 'It works on them by itself, in three passes that its panel shows.' : 'For Open as a new song only.'} ${costText(way)} Undo brings back the plain ${file === 'recording' ? 'tracks' : 'song'}.`} />
      {on && <ImproveHow file={file} chosen={chosen} />}
    </div>
  );
}
