// Match to a recording: turns the knobs of a track's instrument, or of the best of a kind, until a note on it sounds as much like a note of a recording as it can,
// and lets the user compare them before anything changes. The rules are in core/soundMatch.ts, the sound in audio/soundMatcher.ts. See decision 162.
import { useCallback, useEffect, useRef, useState } from 'react';
import { soundAnalysis } from '../../audio/soundAnalysis';
import { getBuffer, sampleName } from '../../audio/samples';
import { noteSound } from '../../audio/noteSound';
import { matchSound } from '../../audio/soundMatcher';
import type { Likeness } from '../../core/analysis/likeness';
import { CATEGORIES } from '../../core/categories';
import { instrumentName } from '../../core/instrumentInfo';
import { trackName, type Song, type Track } from '../../core/song';
import { noteRoute } from '../../core/songPlayback';
import { pitchName } from '../../core/scales';
import { shapingKnobs, type Match, type MatchStart, type TryNote } from '../../core/soundMatch';
import { firstPart, partBeside, partsOf, type SoundPart } from '../../core/soundParts';
import { defOf } from '../../core/subpatch';
import type { Patch } from '../../core/types';
import { playableIn } from '../../presets/playable';
import { readLibrary } from '../library';
import { SampleButton } from '../samples/samplePicker';
import { useSampleListening } from '../samples/samplePreview';
import { SmallDialog } from '../smallDialog';
import { PartWave } from './partWave';

/** How many notes are played at most, and for how many seconds, for one instrument; and how much more of both for the best of several. More notes gain little, and Firefox gives back the memory of each only later. */
const TRIES = 400, SECS = 60, OF_KIND = 1.6;
/** The pitches offered. */
const LOWEST = 24, HIGHEST = 96;
/** What stands for the instrument as it is, in the list of where to start. */
const OWN = '';
/** The categories whose instruments play single notes. */
const KINDS = CATEGORIES.filter(c => !['Getting started', 'Effects & textures', 'Sequences & arpeggios', 'Generative', 'Bands & grooves'].includes(c));

/** The recording chosen: how long it is, its notes, and the one marked. */
interface Chosen { sample: string; secs: number; parts: SoundPart[]; part: SoundPart }
/** What was found, with the sounds to compare. */
interface Found { match: Match; own: boolean }

/** The recording to begin with: the longest one the song plays. */
const firstSample = (s: Song) => s.tracks.flatMap(t => t.clips.flatMap(c => (c.audio ? [{ id: c.audio.sample, long: c.length }] : []))).sort((a, b) => b.long - a.long)[0]?.id ?? '';

/** A sound to listen to, as loud as another. */
function asLoudAs(ctx: BaseAudioContext, { channels, rate }: { channels: readonly Float32Array[]; rate: number }, peak: number): AudioBuffer {
  const b = ctx.createBuffer(channels.length, Math.max(1, channels[0].length), rate), own = peakIn(channels);
  channels.forEach((c, i) => b.copyToChannel(c.map(v => (own ? (v * peak) / own : v)), i));
  return b;
}
const peakIn = (channels: readonly Float32Array[]) => channels.reduce((most, c) => c.reduce((a, v) => Math.max(a, Math.abs(v)), most), 0);

/** Scrolls what has just come into the dialog into sight. */
const inSight = (e: HTMLElement | null) => e?.scrollIntoView({ block: 'nearest' });

/** The knobs turned, by module. */
const turnedText = ({ turned, patch }: Match) => [...new Map(turned.map(k => { const m = k.at.in(patch)?.modules.find(x => x.id === k.module), name = m ? m.name ?? defOf(m).name : ''; return [k.at.prefix + k.module, { name, knobs: turned.filter(x => x.module === k.module && x.at.prefix === k.at.prefix).map(x => x.param.label) }] as const; })).values()].map(({ name, knobs }) => `${name} ${knobs.join(', ')}`).join('; ');

/** The dialog, for a track. onUse: the user takes what was found; own: it is the instrument the track has, with knobs turned. */
export function MatchDialog({ ctx, song, track, onUse, onClose }: { ctx: BaseAudioContext; song: Song; track: Track; onUse(name: string, patch: Patch, own: boolean): void; onClose(): void }) {
  const { instrument } = track, own = noteRoute(instrument).names.length > 0 && shapingKnobs(instrument).length > 0, kind = KINDS.find(c => c === instrument.category);
  const [chosen, setChosen] = useState<Chosen | null>(null), [problem, setProblem] = useState(''), [reading, setReading] = useState(false);
  const [pitch, setPitch] = useState(60), [heardNote, setHeardNote] = useState<{ note: number; sure: boolean } | null>();
  const [from, setFrom] = useState<string>(own ? OWN : kind ?? 'Leads'), [found, setFound] = useState<Found | null>(null);
  const [going, setGoing] = useState<{ done: number; best: Likeness | null } | null>(null), stop = useRef(false), gone = useRef(false), listening = useSampleListening();
  useEffect(() => { gone.current = false; return () => { gone.current = true; stop.current = true; }; }, []);

  /** Marks another note, and finds out which one it is. */
  const mark = useCallback((c: Omit<Chosen, 'part'>, part: SoundPart) => {
    setChosen({ ...c, part });
    setFound(null);
    setHeardNote(undefined);
    void soundAnalysis.sound(ctx, c.sample, part.from, part.to).then(async s => {
      const p = s && (await soundAnalysis.factsOf(s.channels.map(x => x.slice()), s.rate)).pitch;
      if (gone.current) return;
      setHeardNote(p ?? null);
      if (p) setPitch(Math.min(HIGHEST, Math.max(LOWEST, Math.round(p.note))));
    });
  }, [ctx]);
  const choose = useCallback(async (sample: string) => {
    setReading(true);
    setProblem('');
    const buffer = await getBuffer(ctx, sample).catch(() => null), hits = buffer && await soundAnalysis.hits(ctx, sample);
    if (gone.current) return;
    setReading(false);
    if (!buffer) { setChosen(null); setProblem('That sample is not in this browser.'); return; }
    const parts = partsOf(hits ?? [], buffer.duration);
    mark({ sample, secs: buffer.duration, parts }, firstPart(parts));
  }, [ctx, mark]);
  const begun = useRef(false);
  useEffect(() => { if (begun.current) return; begun.current = true; const id = firstSample(song); if (id) void Promise.resolve(id).then(choose); }, [song, choose]);

  const search = async () => {
    if (!chosen) return;
    listening.stop();
    stop.current = false;
    setProblem('');
    setFound(null);
    setGoing({ done: 0, best: null });
    const mine: MatchStart = { name: instrumentName(instrument), patch: instrument }, starts = from === OWN ? [mine] : [...(own ? [mine] : []), ...playableIn(from, readLibrary())];
    try {
      const sound = await soundAnalysis.sound(ctx, chosen.sample, chosen.part.from, chosen.part.to);
      const match = sound && await matchSound({ sound, pitch, starts, tries: TRIES * (starts.length > 1 ? OF_KIND : 1) }, ctx.sampleRate, { secs: SECS * (starts.length > 1 ? OF_KIND : 1), progress: (done, best) => { if (!gone.current) setGoing({ done, best }); }, stopped: () => stop.current });
      if (gone.current) return;
      if (match) setFound({ match, own: match.from === mine }); else setProblem(stop.current ? 'Stopped before anything was found.' : 'Nothing was found: either the note chosen is silent, or the instrument makes no sound with a single note.');
    } catch (e) {
      console.error(e);
      if (!gone.current) setProblem('The notes could not be played here.');
    }
    if (!gone.current) setGoing(null);
  };
  /** Plays the recording's note, or the same note on an instrument, equally loud. */
  const hear = async (id: string, of?: { patch: Patch; note: TryNote }) => {
    if (listening.playing === id || !chosen) { listening.stop(); return; }
    const to = await soundAnalysis.sound(ctx, chosen.sample, chosen.part.from, chosen.part.to), sound = of ? await noteSound(of.patch, of.note, ctx.sampleRate) : to;
    if (to && sound && !gone.current) listening.toggle(id, () => asLoudAs(ctx, sound, peakIn(to.channels)));
  };
  const listen = (id: string, label: string, of?: { patch: Patch; note: TryNote }) => <button type="button" onClick={() => void hear(id, of)} aria-pressed={listening.playing === id}>{listening.playing === id ? '■' : '▶'} {label}</button>;
  const beside = (step: 1 | -1) => chosen && partBeside(chosen.parts, chosen.part, step), step = (by: 1 | -1) => { const p = beside(by); if (chosen && p) mark(chosen, p); };
  const setEdge = (edge: Partial<SoundPart>) => { if (!chosen) return; const p = { ...chosen.part, ...edge }; if (p.from >= 0 && p.to <= chosen.secs + 0.005 && p.to - p.from >= 0.05) mark(chosen, p); };

  return (
    <SmallDialog id="match-title" title="Match to a recording" className="heard-dialog match-dialog" onCancel={onClose} resizable={{ w: 320, h: 320 }} buttons={going
      ? <button onClick={() => { stop.current = true; }}>Stop</button>
      : <>
        {found && <button className="heard-use" onClick={() => { onUse(found.match.from.name, found.match.patch, found.own); onClose(); }}>Use</button>}
        <button className={found ? '' : 'heard-use'} disabled={!chosen} onClick={() => void search()}>{found ? 'Search again' : 'Search'}</button>
        <button onClick={onClose}>Cancel</button>
      </>}>
      <p className="empty">Turns the knobs of an instrument until one note on it sounds like one note of a recording. Choose a note that sounds alone: other instruments, or a voice, would be taken for a part of it. It takes a minute or two at most, and nothing changes before you press <i>Use</i>.</p>
      <fieldset className="heard-form mt-form" disabled={!!going}>
        <div><span>Recording</span><SampleButton song={song} value={chosen?.sample ?? ''} name={chosen ? sampleName(chosen.sample) ?? 'Sample' : 'Choose a sample'} tip={{ tipTitle: 'Recording', title: 'The sample that holds the sound to come near to. Load or record it first.' }} onChoose={id => void choose(id)} /></div>
        {chosen && <>
          <PartWave sample={chosen.sample} secs={chosen.secs} part={chosen.part} onPart={p => mark(chosen, p)} />
          <div role="group" aria-label="The note">
            <button type="button" disabled={!beside(-1)} onClick={() => step(-1)}>‹ Note before</button>
            <button type="button" disabled={!beside(1)} onClick={() => step(1)}>Next note ›</button>
            {listen('to', 'Listen')}
          </div>
          <div>
            <label>From <EdgeField value={chosen.part.from} onChange={v => setEdge({ from: v })} /></label>
            <label>to <EdgeField value={chosen.part.to} onChange={v => setEdge({ to: v })} /> s</label>
          </div>
          <div><label>It is the note <select value={pitch} onChange={e => { setPitch(+e.target.value); setFound(null); }}>{Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => LOWEST + i).map(p => <option key={p} value={p}>{pitchName(p)}</option>)}</select></label>
            <span className="empty">{heardNote === undefined ? 'listening…' : !heardNote ? 'no clear note is heard: choose the key to play' : heardNote.sure ? 'as heard' : 'as heard, but not surely'}</span></div>
        </>}
        <div><label>Start from <select value={from} onChange={e => { setFrom(e.target.value); setFound(null); }}>
          {own && <option value={OWN}>{instrumentName(instrument)}, as it is on “{trackName(track)}”</option>}
          {KINDS.map(c => <option key={c} value={c}>the best of {own ? 'it and all ' : ''}{c}</option>)}
        </select></label></div>
      </fieldset>
      {reading && <p role="status">Reading the recording…</p>}
      {going && <div role="status" ref={inSight}><progress className="bounce-bar" value={going.done} max={1} aria-label="Searching" /><p>{going.best ? `${going.best.score} of 100 alike so far.` : 'Playing the first notes…'} <i>Stop</i> keeps the best found.</p></div>}
      {problem && <p className="note bad" role="alert">{problem}</p>}
      {found && <div className="mt-found" ref={inSight}>
        <p><b>{found.match.before.score === found.match.now.score ? `${found.match.now.score} of 100 alike` : `From ${found.match.before.score} to ${found.match.now.score} of 100 alike`}</b>{found.own ? '' : <>, with <b>{found.match.from.name}</b></>}. {found.match.turned.length ? `Turned: ${turnedText(found.match)}.` : 'No knob makes it more alike.'}</p>
        {found.match.now.differs.length > 0 && <p className="empty">What is still different: {found.match.now.differs.slice(0, 3).map(x => x.text).join('; ')}.</p>}
        <div className="mt-hear" role="group" aria-label="Compare">{listen('to', 'Recording')}{listen('was', 'Before', { patch: found.match.from.patch, note: found.match.note })}{listen('now', 'Found', { patch: found.match.patch, note: found.match.note })}</div>
      </div>}
    </SmallDialog>
  );
}

/** A time in seconds, taken when it is typed in full. */
function EdgeField({ value, onChange }: { value: number; onChange(v: number): void }) {
  const [typed, setTyped] = useState<string | null>(null), take = () => { const v = parseFloat((typed ?? '').replace(',', '.')); if (typed !== null && Number.isFinite(v)) onChange(v); setTyped(null); };
  return <input inputMode="decimal" size={6} value={typed ?? value.toFixed(2)} onChange={e => setTyped(e.target.value)} onBlur={take} onKeyDown={e => { if (e.key === 'Enter') take(); }} />;
}
