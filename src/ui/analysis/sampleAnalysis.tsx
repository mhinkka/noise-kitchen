// A sample in the Analyse window: its picture, with what was measured of it, and the use of its note where the window was opened from MULTI.
import { useEffect, useState } from 'react';
import { soundAnalysis, type AnalysedSample, type Pictured } from '../../audio/soundAnalysis';
import type { SoundFacts } from '../../core/analysis/soundFacts';
import { pitchWords, timeText } from '../../core/analysis/words';
import { dbText } from '../../core/levels';
import { AnalysisView } from './analysisView';
import type { SampleSubject } from './subject';

/** The facts in one row, each with its name. */
export function FactRow({ facts, song }: { facts: SoundFacts; song?: boolean }) {
  const all: [string, string][] = [
    ...(song ? [] : [['Note', pitchWords(facts.pitch)] as [string, string]]),
    ['Loudness', facts.loudness === -Infinity ? 'Silent' : `${facts.loudness.toFixed(1)} LUFS`.replace('-', '−')],
    ['Highest peak', facts.peak ? `${dbText(facts.peak)} dB` : 'Silent'],
    ...(song ? [] : [['Attack', timeText(facts.attack)] as [string, string]]),
    ...(!song && facts.before > 0.01 ? [['Silence before', timeText(facts.before)] as [string, string]] : []),
    ...(!song && facts.after > 0.1 ? [['Silence after', timeText(facts.after)] as [string, string]] : []),
    ...(facts.clipped ? [['Cut off', facts.clipped === 1 ? 'in one place' : `in ${facts.clipped} places`] as [string, string]] : []),
  ];
  return <dl className="ana-facts">{all.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

/** What there is of it: undefined while it is worked out, null if there is none. */
type Found = Pictured<AnalysedSample> | null | undefined;

/** The sample's picture and facts. onUsed: the note was put to use, which closes the window. */
export function SampleAnalysis({ ctx, name, subject: { sample, loop, use }, onUsed }: { ctx: BaseAudioContext; name: string; subject: SampleSubject; onUsed(): void }) {
  const [found, setFound] = useState<Found>();
  useEffect(() => {
    let on = true;
    void soundAnalysis.sample(ctx, sample, true).catch(() => null).then(f => { if (on) setFound(f); });
    return () => { on = false; };
  }, [ctx, sample]);
  if (!found) return <p className="ana-wait" role="status">{found === undefined ? 'Working it out…' : 'This sample is not in this browser, or could not be read.'}</p>;
  const { pitch } = found.facts, by = found.scale / found.buffer.sampleRate;
  return (
    <AnalysisView name={name} sound={found.buffer} found={found} loop={loop && { from: loop.from * by, to: Math.min(found.buffer.duration, loop.to * by) }}>
      <FactRow facts={found.facts} />
      {use && <button disabled={!pitch || !!pitch.glide} data-tip={pitch && !pitch.glide ? use.tip : 'No clear note was found in this sample.'} onClick={() => { use.use(pitch!.note); onUsed(); }}>{use.label}</button>}
    </AnalysisView>
  );
}
