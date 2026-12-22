// The properties of a sample: what kind of sound it is, how long and how loud, how much room it takes, and where the song uses it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { getBuffer, isBuiltin, sampleBytes, sampleName } from '../../audio/samples';
import { dbText } from '../../core/levels';
import { sampleUses, usedText } from '../../core/sampleUse';
import type { Song } from '../../core/song';
import { soundFileFacts } from '../../core/soundFile';
import { SmallDialog } from '../smallDialog';

const CHANNELS = ['', 'Mono', 'Stereo'];
const khz = (rate: number) => `${+(rate / 1000).toFixed(3)} kHz`;
/** A length as seconds, or as minutes and seconds from a minute on. */
const lengthText = (secs: number) => (secs < 60 ? `${secs.toFixed(2)} seconds` : `${Math.floor(secs / 60)} min ${(secs % 60).toFixed(1)} s (${secs.toFixed(1)} seconds)`);
const sizeText = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1024))} kB` : `${(bytes / 1048576).toFixed(1)} MB`);

/** The highest peak of a sound, as a gain. */
function peakOf(b: AudioBuffer): number {
  let top = 0;
  for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) top = Math.max(top, Math.abs(v));
  return top;
}

/** The dialog, for the sample with this id. */
export function SampleDialog({ id, song, ctx, onClose }: { id: string; song: Song; ctx: BaseAudioContext; onClose(): void }) {
  const [sound, setSound] = useState<AudioBuffer | null>();
  useEffect(() => {
    let on = true;
    void getBuffer(ctx, id).then(b => { if (on) setSound(b); });
    return () => { on = false; };
  }, [ctx, id]);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus(); }, []);
  const rows = useMemo(() => {
    const own = isBuiltin(id), bytes = sampleBytes(id), file = bytes && soundFileFacts(bytes), uses = sampleUses(song, id);
    const channels = file?.channels ?? sound?.numberOfChannels, all: [string, React.ReactNode][] = [['Name', sampleName(id) ?? 'Unknown']];
    if (sound) all.push(['Length', lengthText(sound.duration)]);
    if (channels) all.push(['Channels', CHANNELS[channels] ?? `${channels}`]);
    if (file?.rate) all.push(['Sample rate', khz(file.rate)]);
    if (sound && file?.rate !== sound.sampleRate) all.push(['Plays at', `${khz(sound.sampleRate)}, the rate of the app’s sound`]);
    if (sound) { const top = peakOf(sound); all.push(['Highest peak', top > 0 ? `${dbText(top)} dB` : 'Silent']); }
    all.push(['Format', own ? 'Made by the app' : [file?.format ?? 'Unknown', file?.bits && `${file.bits} bits`].filter(Boolean).join(', ')]);
    if (bytes) all.push(['Size', sizeText(bytes.byteLength)]);
    all.push(['Kept', own ? 'In the app itself' : bytes ? 'In this browser' : 'Not in this browser: open the song’s file to bring it back']);
    all.push(['Used in this song', uses.length ? uses.map((u, i) => <span key={i} className="tl-sampleuse">{usedText(u)}</span>) : 'Nowhere']);
    return all;
  }, [id, song, sound]);
  return (
    <SmallDialog id="smp-title" title="Sample properties" onCancel={onClose}>
      <dl className="about-facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {sound === undefined && <p className="empty" role="status">Reading the sample…</p>}
      <div className="about-bar"><button ref={close} className="primary" onClick={onClose}>Close</button></div>
    </SmallDialog>
  );
}
