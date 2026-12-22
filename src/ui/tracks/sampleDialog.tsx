// The properties of a sample that a clip plays: what kind of sound it is, how long and how loud, how much room it takes, and where the song uses it.
import { useEffect, useRef } from 'react';
import { sampleName, storedSample } from '../../audio/samples';
import { sampleUses, usedText } from '../../core/sampleUse';
import type { Song } from '../../core/song';
import { Facts, useSampleFacts } from '../samples/sampleFacts';
import { SmallDialog } from '../smallDialog';

/** The dialog, for the sample with this id. onManage: shows it in the samples window instead. */
export function SampleDialog({ id, song, ctx, onManage, onClose }: { id: string; song: Song; ctx: BaseAudioContext; onManage(): void; onClose(): void }) {
  const { facts, reading } = useSampleFacts(ctx, id), uses = sampleUses(song, id), category = storedSample(id)?.category;
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus(); }, []);
  return (
    <SmallDialog id="smp-title" title="Sample properties" onCancel={onClose}>
      <Facts facts={[
        ['Name', sampleName(id) ?? 'Unknown'], ...(category ? [['Category', category] as [string, string]] : []), ...facts,
        ['Used in this song', uses.length ? uses.map((u, i) => <span key={i} className="tl-sampleuse">{usedText(u)}</span>) : 'Nowhere'],
      ]} />
      {reading && <p className="empty" role="status">Reading the sample…</p>}
      <div className="about-bar"><button onClick={() => { onClose(); onManage(); }}>Manage samples…</button><button ref={close} className="primary" onClick={onClose}>Close</button></div>
    </SmallDialog>
  );
}
