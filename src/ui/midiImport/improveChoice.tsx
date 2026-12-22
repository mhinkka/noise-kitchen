// The part of the MIDI dialog that offers to have the assistant improve the song as it is opened: whether to, what the music is, how far it
// may go, and whether to save the original too. Renders nothing while the assistant is not enabled. See decision 69.
import { useSyncExternalStore } from 'react';
import { MAX_WISH } from '../../core/ai/improve';
import { IMPROVE_LEVELS } from '../../core/ai/keepRule';
import { useAssistantWay } from '../ai/assistantAccess';
import type { AssistantLoop } from '../ai/assistantLoop';
import { Choice, Toggle } from '../settingRows';
import { setSettings, useSettings } from '../settings';

/** What is chosen for this file alone; whether to improve, and how far, are settings. */
export interface ImproveFields { wish: string; keep: boolean }

/** Whether the song would be improved now: the user wants it, and the assistant is enabled and free. */
export function useImproving(loop: AssistantLoop) {
  const way = useAssistantWay(), running = useSyncExternalStore(loop.subscribe, () => loop.running), { improveMidi } = useSettings();
  return { way, running, on: way !== null && !running && improveMidi };
}

/** originalAs: the name the original would be saved under. */
export function ImproveChoice({ loop, fields, onChange, originalAs }: {
  loop: AssistantLoop; fields: ImproveFields; onChange(f: ImproveFields): void; originalAs: string;
}) {
  const { way, running, on } = useImproving(loop), { improveLevel } = useSettings();
  if (!way) return null;
  return (
    <div className="midi-improve">
      <Toggle label="Improve it with the assistant" value={on} disabled={running} onChange={improveMidi => setSettings({ improveMidi })}
        help={running ? 'The assistant is answering now. Wait for it to end, or stop it, to have it improve this song.'
          : `For Open as a new song only. ${way === 'plan' ? 'It counts toward your Claude plan’s usage limits.' : 'It is paid with your API key, and the panel shows what it costs.'} Undo brings back the plain song.`} />
      {on && (
        <div className="midi-improve-how">
          <label className="midi-wish">
            <b>What is this music, or how should it sound? (optional)</b>
            <textarea value={fields.wish} rows={2} maxLength={MAX_WISH} placeholder="For example: Jarre composition, with slow strings and echoes"
              onChange={e => onChange({ ...fields, wish: e.target.value })} />
          </label>
          <Choice label="What may change" value={improveLevel} help={IMPROVE_LEVELS.find(l => l.id === improveLevel)!.about}
            options={[...IMPROVE_LEVELS]} onChange={level => setSettings({ improveLevel: level })} />
          <Toggle label="Also save the original as its own song" value={fields.keep} onChange={keep => onChange({ ...fields, keep })}
            help={`Saved in this browser as “${originalAs}”, to compare with.`} />
        </div>
      )}
    </div>
  );
}
