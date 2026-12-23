// The Analyse window: a picture of a sound, with time across, pitch upwards and loudness as brightness, and what was measured of it. For a sample
// (sampleAnalysis.tsx), or for the song and its tracks (songAnalysis.tsx). See decision 91.
import { useState } from 'react';
import { sampleName } from '../../audio/samples';
import type { Song } from '../../core/song';
import { SmallDialog } from '../smallDialog';
import { timelineWindow } from '../tracks/timelineWindow';
import { SampleAnalysis } from './sampleAnalysis';
import { SongAnalysis } from './songAnalysis';
import type { AnalyseSubject } from './subject';

/** The window. */
export function AnalyseDialog({ subject, ctx, song, onClose }: { subject: AnalyseSubject; ctx: BaseAudioContext; song: Song; onClose(): void }) {
  const [seen] = useState(() => timelineWindow.now), name = 'sample' in subject ? sampleName(subject.sample) ?? 'Sample' : 'the song';
  return (
    <SmallDialog id="ana-title" title={`Analyse ${'sample' in subject ? `“${name}”` : name}`} className="ana" resizable={{ w: 320, h: 420 }} onCancel={onClose} buttons={<button className="primary" onClick={onClose}>Close</button>}>
      {'sample' in subject ? <SampleAnalysis ctx={ctx} name={name} subject={subject} onUsed={onClose} /> : <SongAnalysis song={song} track={subject.track} seen={seen} rate={ctx.sampleRate} />}
    </SmallDialog>
  );
}
