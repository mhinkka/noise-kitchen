// What the check of an export found (core/mastering.ts): how loud the mix is and how high it peaks, the same for the file, and what that means.
import { dbText } from '../core/levels';
import { loudnessText, masteringAdvice, targetOf, type LevelId, type Mastered, type SoundLevel } from '../core/mastering';

/** The report. level: the loudness chosen; mixPeak: how high the mix peaks before the limiter at the output. */
export function LoudnessReport({ found, level, mixPeak }: { found: Mastered; level: LevelId; mixPeak: number }) {
  const row = (name: string, { loudness, peak }: SoundLevel) => <tr><th scope="row">{name}</th><td>{loudnessText(loudness)}</td><td>{dbText(peak)} dB</td></tr>;
  return (
    <div className="loudrep" role="status">
      <table>
        <thead><tr><td /><th scope="col">Loudness</th><th scope="col">Highest peak</th></tr></thead>
        <tbody>
          {row('The mix', found.before)}
          {found.channels && row('The file', found.after)}
        </tbody>
      </table>
      {masteringAdvice(found, targetOf(level), mixPeak).map(t => <p key={t}>{t}</p>)}
    </div>
  );
}
