// The properties of a sample that a clip or MULTI plays: how it sounds, what kind of sound it is, how long and how loud, how much room it takes, and
// all that uses it.
import { useEffect, useRef } from 'react';
import { isBuiltin, sampleName, storedSample } from '../../audio/samples';
import { samplePlaces } from '../../core/sampleUse';
import type { Song } from '../../core/song';
import { SmallDialog } from '../smallDialog';
import { Facts, useSampleFacts } from './sampleFacts';
import { SampleHear } from './sampleHear';
import { useSampleListening } from './samplePreview';
import { UsedIn, useSampleHolders } from './usedIn';

/** The dialog, for the sample with this id. onManage: shows it in the samples window instead; onAnalyse: opens the Analyse window for it; onRebuild: makes tracks of it; onTrack: shows a track of the song instead. */
export function SampleDialog({ id, song, ctx, onManage, onAnalyse, onRebuild, onTrack, onClose }: { id: string; song: Song; ctx: BaseAudioContext; onManage(): void; onAnalyse(): void; onRebuild(): void; onTrack(id: string): void; onClose(): void }) {
  const { facts, reading } = useSampleFacts(ctx, id), places = samplePlaces(useSampleHolders(song), id), kept = storedSample(id), listening = useSampleListening();
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus(); }, []);
  return (
    <SmallDialog id="smp-title" title="Sample properties" resizable={{ w: 320, h: 260 }} onCancel={onClose} buttons={<>{(kept || isBuiltin(id)) && <><button onClick={onAnalyse}>Analyse…</button><button onClick={onRebuild} data-tip="Makes a draft of the music in it, with its tempo, chords, drums and bass on tracks of their own, after what the song has. For a recording of a whole song or a part of one.">Rebuild as tracks…</button></>}<button onClick={onManage}>Manage samples…</button><button ref={close} className="primary" onClick={onClose}>Close</button></>}>
      {(kept || isBuiltin(id)) && <SampleHear id={id} name={sampleName(id) ?? 'the sample'} listening={listening} />}
      <Facts facts={[
        ['Name', sampleName(id) ?? 'Unknown'], ...(kept?.category ? [['Category', kept.category] as [string, string]] : []), ...facts,
        ['Used in', <UsedIn places={places} onTrack={onTrack} />],
      ]} />
      {reading && <p className="empty" role="status">Reading the sample…</p>}
    </SmallDialog>
  );
}
