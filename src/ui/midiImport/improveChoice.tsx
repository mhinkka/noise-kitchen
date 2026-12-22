// The part of the dialogs for MIDI and tracker files that offers to have the assistant improve the song as it is opened: whether to, what the music is, how far it
// may go, and whether to save the original too. Renders nothing while the assistant is not enabled. See decision 69.
import { useState, useSyncExternalStore } from 'react';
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

/** Whether the song would be improved now: the user wants it, and the assistant is enabled and free. */
function useImproving(loop: AssistantLoop) {
  const way = useAssistantWay(), running = useSyncExternalStore(loop.subscribe, () => loop.running), { improveMidi } = useSettings();
  return { way, running, on: way !== null && !running && improveMidi };
}

/** What a dialog needs of the choice: whether the song is to be improved, what ImproveChoice shows, and whether there was no room for the original. */
export interface ImprovementChoice {
  on: boolean; noRoom: boolean; shown: ImproveChoiceProps;
  /** How to improve the song made, whose tracks come from these; undefined if it is not to be. Saves the original if asked to; null if there was no room for that. */
  plan(made: Song, tracks: readonly TrackOrigin[]): Improvement | undefined | null;
}

/** Keeps what is chosen in a dialog. file: what it opens; name: the song's name now. */
export function useImprovement(loop: AssistantLoop, file: ImprovedFile, name: string): ImprovementChoice {
  const { on } = useImproving(loop), { improveLevel } = useSettings();
  const [fields, setFields] = useState<ImproveFields>({ wish: '', keep: false }), [noRoom, setNoRoom] = useState(false);
  const [taken] = useState(() => savedSongs.read().map(x => x.name));
  return {
    on, noRoom, shown: { loop, file, fields, onChange: f => { setFields(f); setNoRoom(false); }, originalAs: originalName(name, taken) },
    plan(made, tracks) {
      if (!on) return undefined;
      // Saved before anything is opened or asked, so that without room for it nothing is spent
      const savedAs = fields.keep ? keepOriginal(made) : undefined;
      if (savedAs === null) { setNoRoom(true); return null; }
      return { file, level: file === 'tracker' ? 'sounds' : improveLevel, wish: fields.wish, tracks, savedAs };
    },
  };
}

/** What a dialog says when the original could not be saved. */
export const NO_ROOM = 'This browser has no room to save the original. Delete songs you no longer need, or untick it, and open again. Nothing has been opened yet.';

/** originalAs: the name the original would be saved under. */
interface ImproveChoiceProps { loop: AssistantLoop; file: ImprovedFile; fields: ImproveFields; onChange(f: ImproveFields): void; originalAs: string }

/** The choice itself, to be shown above the list of parts. */
export function ImproveChoice({ loop, file, fields, onChange, originalAs }: ImproveChoiceProps) {
  const { way, running, on } = useImproving(loop), { improveLevel } = useSettings();
  if (!way) return null;
  return (
    <div className="midi-improve">
      <Toggle label="Modify it with the assistant" value={on} disabled={running} onChange={improveMidi => setSettings({ improveMidi })}
        help={running ? 'The assistant is answering now. Wait for it to end, or stop it, to have it modify this song.'
          : `For Open as a new song only. ${way === 'plan' ? 'It counts toward your Claude plan’s usage limits.' : 'It is paid with your API key, and the panel shows what it costs.'} Undo brings back the plain song.`} />
      {on && (
        <div className="midi-improve-how">
          <label className="midi-wish">
            <b>What is this music, or how should it sound? (optional)</b>
            <textarea value={fields.wish} rows={2} maxLength={MAX_WISH} placeholder="For example: Jarre composition, with slow strings and echoes"
              onChange={e => onChange({ ...fields, wish: e.target.value })} />
          </label>
          {file === 'midi'
            ? <Choice label="What may change" value={improveLevel} help={IMPROVE_LEVELS.find(l => l.id === improveLevel)!.about}
              options={[...IMPROVE_LEVELS]} onChange={level => setSettings({ improveLevel: level })} />
            : <p className="empty">It may add filters, effects and movement, and set the levels. The file’s samples, every note, the tempo and the length stay as they are.</p>}
          <Toggle label="Also save the original as its own song" value={fields.keep} onChange={keep => onChange({ ...fields, keep })}
            help={`Saved in this browser as “${originalAs}”, to compare with.`} />
        </div>
      )}
    </div>
  );
}
