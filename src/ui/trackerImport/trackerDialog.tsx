// The dialog that opens a tracker module: the instruments that play in it, each to hear and to leave out, and what a song cannot keep of it. From
// there it becomes a new song, whose sounds the assistant may then modify (../midiImport/improveChoice.tsx), or further tracks of the one at hand. Its samples are kept in the browser only then.
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Song } from '../../core/song';
import { MAX_SONG_NAME } from '../../core/songShare';
import { tempoText } from '../../core/tempo';
import type { TrackerModule } from '../../core/tracker/module';
import { addTracker, songOfTracker, trackerSong, USUAL_WIDTH, type TrackerPart, type TrackerSong } from '../../core/tracker/trackerSong';
import type { AssistantLoop } from '../ai/assistantLoop';
import type { Improvement } from '../ai/improver';
import { ImproveChoice, NO_ROOM, useImprovement } from '../midiImport/improveChoice';
import { MidiPartList, MidiRemarks } from '../midiParts';
import { LiveOutputContext, SamplePreview } from '../samples/samplePreview';
import { minutes } from '../songDialog';
import { useSettings } from '../settings';
import { keepSamples } from './keepSamples';
import { soundOf } from './sampleSound';

/** How far apart the channels were on the Amiga. */
const ORIGINAL = 1;

const about = (p: TrackerPart) => `${p.samples.length > 1 ? `${p.samples.length} samples · ` : ''}${p.notes.length.toLocaleString('en')} note${p.notes.length === 1 ? '' : 's'} in ${p.clips.length} clip${p.clips.length === 1 ? '' : 's'}`;

/** file: the module; name: the song's name to begin with; song: the one at hand; loop: the assistant's. onOpen takes the new song and how to modify it if the user wants that, onAdd what is added to the one at hand; warning: what to tell of the samples. */
export function TrackerDialog({ ctx, file, name: fileName, song, loop, onOpen, onAdd, onClose }: {
  ctx: BaseAudioContext; file: TrackerModule; name: string; song: Song; loop: AssistantLoop;
  onOpen(s: Song, warning?: string, improve?: Improvement): void; onAdd(add: (s: Song) => Song, tracks: number, warning?: string): void; onClose(): void;
}) {
  const { trackPalette } = useSettings();
  const [name, setName] = useState(fileName), [wide, setWide] = useState(false), [busy, setBusy] = useState(false), [failed, setFailed] = useState('');
  // The reader has made sure that there is a song in it, at any width
  const made = useMemo(() => trackerSong(file, wide ? ORIGINAL : USUAL_WIDTH) as TrackerSong, [file, wide]);
  const [off, setOff] = useState<ReadonlySet<number>>(new Set());
  const parts = made.parts.filter((_, i) => !off.has(i));

  const openButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    openButton.current?.focus(); // so that keys no longer play the rack
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const live = useContext(LiveOutputContext), preview = useMemo(() => new SamplePreview(live), [live]);
  useEffect(() => () => preview.close(), [preview]);
  const [playing, setPlaying] = useState<number | null>(null);
  const hear = (i: number) => {
    if (playing === i) { preview.stop(); setPlaying(null); return; }
    setPlaying(i);
    void preview.play(() => soundOf(file.samples[made.parts[i].sample]), () => setPlaying(p => (p === i ? null : p)));
  };

  // Closed meanwhile, nothing is opened
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  /** Keeps the samples, and then opens or adds. */
  const go = async (then: (ids: ReadonlyMap<number, string>, warning?: string) => void) => {
    preview.stop();
    setPlaying(null);
    setBusy(true);
    setFailed('');
    try {
      const { ids, saved } = await keepSamples(ctx, file, parts.flatMap(p => p.samples), name.trim() || fileName || 'Tracker song');
      if (!gone.current) then(ids, saved ? undefined : 'This browser could not store its samples, so save the song as a file to keep them.');
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'Its samples could not be kept.');
      setBusy(false);
    }
  };
  const none = !parts.length || busy, improvement = useImprovement(loop, 'tracker', name);
  const open = (ids: ReadonlyMap<number, string>, warning?: string) => {
    const song = songOfTracker(made, name.trim(), parts, ids, trackPalette), how = improvement.plan(song, parts.map(() => ({ ownSamples: true })));
    if (how === null) setBusy(false); else onOpen(song, warning, how);
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib midi-open" role="dialog" aria-modal="true" aria-labelledby="tracker-title">
        <header>
          <h2 id="tracker-title">Import tracker file</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <div className="midi-name">
            <label htmlFor="tracker-name">Name</label>
            <input id="tracker-name" value={name} maxLength={MAX_SONG_NAME} autoComplete="off" placeholder="Untitled song" onChange={e => setName(e.target.value)} />
          </div>
          <p className="empty">{file.kind} · {minutes(made.secs)} · {tempoText(made)}{made.swing ? ' · swing' : ''}</p>
          <ImproveChoice {...improvement.shown} />
          <MidiPartList noun="track" onTick={(on, i) => setOff(was => {
            if (i === undefined) return new Set(on ? [] : made.parts.map((_, k) => k));
            const next = new Set(was);
            if (on) next.delete(i); else next.add(i);
            return next;
          })}
            rows={made.parts.map((p, i) => ({
              key: String(i), name: p.name, about: about(p), on: !off.has(i),
              choice: <button className="trackerplay" aria-label={playing === i ? `Stop ${p.name}` : `Hear ${p.name}`} data-tip={playing === i ? 'Stop' : p.samples.length > 1 ? 'Hear its main sample' : 'Hear this sample'} onClick={() => hear(i)}>{playing === i ? '■' : '▶'}</button>,
            }))} />
          {!file.pans && <label className="midi-all trackerwide"><input type="checkbox" checked={wide} onChange={e => setWide(e.target.checked)} />
            <span className="midi-part"><b>Original stereo</b><small>Every channel wholly left or right, as on the Amiga. Otherwise half as wide, which suits headphones.</small></span></label>}
          <MidiRemarks remarks={made.remarks} />
        </section>
        <footer className="lib-foot">
          {improvement.noRoom && <p className="note bad" role="alert">{NO_ROOM}</p>}
          {failed && <p className="note bad" role="alert">{failed}</p>}
          <div className="instbtns">
            <button ref={openButton} className="primary" disabled={none} title="In place of the song at hand. Undo brings that back. Its samples go into a category of the song’s name."
              onClick={() => void go(open)}>{improvement.on ? 'Open as a new song and modify' : 'Open as a new song'}</button>
            <button disabled={none} title={`Adds these as further tracks, from the start of the song. They play at its tempo, ${Math.round(song.bpm * 10) / 10} bpm.`}
              onClick={() => void go((ids, warning) => onAdd(s => addTracker(s, made, parts, ids, trackPalette), parts.length, warning))}>Add to this song</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
