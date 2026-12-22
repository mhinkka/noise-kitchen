// What is known of a sample, as rows of a name and a value: for its properties and for the samples window.
import { useEffect, useMemo, useState } from 'react';
import { getBuffer, isBuiltin, storedSample } from '../../audio/samples';
import { dbText } from '../../core/levels';
import { soundFileFacts } from '../../core/soundFile';

const CHANNELS = ['', 'Mono', 'Stereo'];
const khz = (rate: number) => `${+(rate / 1000).toFixed(3)} kHz`;
/** A length as seconds, or as minutes and seconds from a minute on. */
const lengthText = (secs: number) => (secs < 60 ? `${secs.toFixed(2)} seconds` : `${Math.floor(secs / 60)} min ${(secs % 60).toFixed(1)} s (${secs.toFixed(1)} seconds)`);
/** A size in bytes, in words. */
export const sizeText = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1024))} kB` : bytes < 1073741824 ? `${(bytes / 1048576).toFixed(1)} MB` : `${(bytes / 1073741824).toFixed(1)} GB`);
/** A length in a few characters, for lists; empty while it is not known. */
export const shortLength = (s?: number) => (s === undefined ? '' : s < 60 ? `${s.toFixed(s < 10 ? 2 : 1)} s` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);

/** The highest peak of a sound, as a gain. */
function peakOf(b: AudioBuffer): number {
  let top = 0;
  for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) top = Math.max(top, Math.abs(v));
  return top;
}

/** A row: what it is, and its value. */
export type Fact = [string, React.ReactNode];

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** What is known of a sample: at once what is kept with it and what its file says, and more with its sound once that is decoded. */
export function knownFacts(id: string, sound?: AudioBuffer | null): [string, string][] {
  const own = isBuiltin(id), kept = storedSample(id), file = kept && soundFileFacts(kept.bytes), secs = sound?.duration ?? kept?.secs;
  const channels = file?.channels ?? sound?.numberOfChannels, all: [string, string][] = [];
  if (secs !== undefined) all.push(['Length', lengthText(secs)]);
  if (channels) all.push(['Channels', CHANNELS[channels] ?? `${channels}`]);
  if (file?.rate) all.push(['Sample rate', khz(file.rate)]);
  if (sound && file?.rate !== sound.sampleRate) all.push(['Plays at', `${khz(sound.sampleRate)}, the rate of the app’s sound`]);
  if (sound) { const top = peakOf(sound); all.push(['Highest peak', top > 0 ? `${dbText(top)} dB` : 'Silent']); }
  all.push(['Format', own ? 'Made by the app' : [file?.format ?? 'Unknown', file?.bits && `${file.bits} bits`].filter(Boolean).join(', ')]);
  if (kept) all.push(['Size', sizeText(kept.bytes.byteLength)]);
  if (kept?.added) all.push(['Added', dateTime.format(kept.added)]);
  return all;
}

/** The facts of the sample with this id, more of them once it is decoded. reading: whether it still is being decoded. */
export function useSampleFacts(ctx: BaseAudioContext, id: string): { facts: Fact[]; reading: boolean } {
  const [read, setRead] = useState<{ id: string; sound: AudioBuffer | null }>();
  useEffect(() => {
    let on = true;
    void getBuffer(ctx, id).then(sound => { if (on) setRead({ id, sound }); });
    return () => { on = false; };
  }, [ctx, id]);
  const sound = read?.id === id ? read.sound : undefined;
  const facts = useMemo((): Fact[] => [...knownFacts(id, sound),
    ['Kept', isBuiltin(id) ? 'In the app itself' : storedSample(id) ? 'In this browser' : 'Not in this browser: open the song’s file to bring it back']], [id, sound]);
  return { facts, reading: sound === undefined };
}

/** The rows. */
export const Facts = ({ facts }: { facts: readonly Fact[] }) => <dl className="about-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
