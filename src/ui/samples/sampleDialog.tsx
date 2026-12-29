// The properties of a sample that a clip or MULTI plays: its name and category, to change, how it sounds, what kind of sound it is, how long and how loud, how much room it takes, and
// all that uses it.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { listSamples, onSamplesChanged } from '../../audio/samples';
import { samplePlaces } from '../../core/sampleUse';
import type { Song } from '../../core/song';
import { SmallDialog } from '../smallDialog';
import type { Deed } from '../useHistory';
import { NOT_STORED, SampleEdits } from './sampleEdits';
import { Facts, useSampleFacts } from './sampleFacts';
import { SampleHear } from './sampleHear';
import { SampleNaming } from './sampleNaming';
import { useSampleListening } from './samplePreview';
import { UsedIn, useSampleHolders } from './usedIn';

/** The dialog, for the sample with this id. record: puts a change in the undo history; onManage: shows it in the samples window instead; onAnalyse: opens the Analyse window for it; onRebuild: makes tracks of it; onTrack: shows a track of the song instead. */
export function SampleDialog({ id, song, ctx, record, onManage, onAnalyse, onRebuild, onTrack, onClose }: { id: string; song: Song; ctx: BaseAudioContext; record(deed: Deed, label: string): void; onManage(): void; onAnalyse(): void; onRebuild(): void; onTrack(id: string): void; onClose(): void }) {
  const { facts, reading } = useSampleFacts(ctx, id), places = samplePlaces(useSampleHolders(song), id), listening = useSampleListening();
  const sample = useSyncExternalStore(onSamplesChanged, listSamples).find(s => s.id === id);
  const [failed, setFailed] = useState(false), [edits] = useState(() => new SampleEdits(record, () => setFailed(true)));
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus(); }, []);
  return (
    <SmallDialog id="smp-title" title="Sample properties" resizable={{ w: 320, h: 260 }} onCancel={onClose} buttons={<>{sample && <><button onClick={onAnalyse}>Analyse…</button><button onClick={onRebuild} data-tip="Makes a draft of the music in it, with its tempo, chords, drums and bass on tracks of their own, after what the song has. For a recording of a whole song or a part of one.">Rebuild as tracks…</button></>}<button onClick={onManage}>Manage samples…</button><button ref={close} className="primary" onClick={onClose}>Close</button></>}>
      {sample && <>
        <SampleHear id={id} name={sample.name} listening={listening} />
        <SampleNaming key={id} sample={sample} onRename={(s, name) => edits.rename(s, name)} onMove={(ids, category) => edits.move(ids, category)} />
        {failed && <p className="note bad" role="status">{NOT_STORED}</p>}
      </>}
      <Facts facts={[
        ...(sample ? [] : [['Name', 'Unknown'] as [string, string]]), ...facts,
        ['Used in', <UsedIn places={places} onTrack={onTrack} />],
      ]} />
      {reading && <p className="empty" role="status">Reading the sample…</p>}
    </SmallDialog>
  );
}
