// The little box that places the lines of the lyrics on the phrases of a recorded voice: which track sings, and what was found. The rules are in
// core/lyricFinder.ts, and the level of the recordings along the way is found in a worker while the box is open.
import { useEffect, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { levelsOfSamples } from '../../audio/soundAnalysis';
import { isAudioClip } from '../../core/audioClips';
import { linesFound } from '../../core/lyricFinder';
import { isSung, withLyrics } from '../../core/lyrics';
import { guessUnder, type LevelCourse } from '../../core/silence';
import { trackName, type Song } from '../../core/song';
import { ModuleMenu } from '../moduleMenu';
import type { SongEdits } from '../tracks/songEdits';

const recorded = (s: Song) => s.tracks.filter(t => t.clips.some(isAudioClip));
/** Whether a song has recordings on its timeline. */
export const hasRecordings = (s: Song) => recorded(s).length > 0;

/** The box. onDone: told what was done, in words for the user. */
export function LineFinder({ x, y, engine, song, edits, onDone, onClose }: { x: number; y: number; engine: Engine; song: Song; edits: SongEdits; onDone(said: string): void; onClose(): void }) {
  const tracks = recorded(song), [chosen, setChosen] = useState(tracks[0]?.id), track = tracks.find(t => t.id === chosen) ?? tracks[0];
  const samples = [...new Set(track?.clips.flatMap(c => c.audio?.sample ?? []) ?? [])].join(' '), { ctx } = engine;
  const [heard, setHeard] = useState<{ samples: string; courses: ReadonlyMap<string, LevelCourse> } | null>(null);
  useEffect(() => {
    let open = true;
    void levelsOfSamples(ctx, samples.split(' ')).then(courses => { if (open) setHeard({ samples, courses }); });
    return () => { open = false; };
  }, [ctx, samples]);
  const courses = heard?.samples === samples ? heard.courses : null, wanted = (song.lyrics ?? []).filter(isSung).length;
  const found = courses?.size && track ? linesFound(song, track, id => courses.get(id), guessUnder([...courses.values()])) : null;
  const apply = () => {
    const lines = found?.lines;
    if (!lines) return;
    edits.change(s => withLyrics(s, lines), 'Found the lines of the lyrics in a recording');
    onDone(`Placed ${wanted} lines. Play the song to check them.`);
  };
  const about = !courses ? 'Listening to the recording…' : !found ? 'The recording is not in this browser.'
    : !found.lines ? `There are ${wanted} lines, but only ${found.sounds} ${found.sounds === 1 ? 'phrase' : 'phrases'} with a pause between them. Tap the times in Set the times instead.`
      : found.sure ? `Found a phrase for each of the ${wanted} lines: the pauses between them stand out.`
        : `Found places for the ${wanted} lines, but some pauses within lines are about as long as those between them, so check the result.`;
  return (
    <ModuleMenu x={x} y={y} title="Find the lines in a recording" onClose={onClose} onPick={apply} items={[{ act: 'place', label: 'Place the lines there', disabled: !found?.lines }]}>
      <label className="tl-numberfield">Sung on
        <select value={track?.id} onChange={e => setChosen(e.target.value)}>{tracks.map(t => <option key={t.id} value={t.id}>{trackName(t)}</option>)}</select>
      </label>
      <p className={'tl-fitabout ly-findabout' + (found && !found.lines ? ' wrong' : '')} role="status">{about} It listens for pauses, not for words, and works best on a voice alone. The times there are now are replaced.</p>
    </ModuleMenu>
  );
}
