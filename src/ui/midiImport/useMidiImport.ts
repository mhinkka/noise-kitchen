// Getting hold of a MIDI or tracker file, by choosing it or by dropping it, and reading it for its dialog (midiDialog.tsx, or
// ../trackerImport/trackerDialog.tsx). Which one it is goes by what is in it.
import { useCallback, useState, type DragEvent } from 'react';
import { MAX_MIDI_BYTES } from '../../core/midiFile';
import { midiSongOfBytes, nameOfFile, type MidiSong } from '../../core/midiImport';
import type { TrackerModule } from '../../core/tracker/module';
import { MAX_TRACKER_BYTES, nameOfTracker, readTracker } from '../../core/tracker/readTracker';
import { trackerSong } from '../../core/tracker/trackerSong';
import { chooseFiles } from '../chooseFiles';
import { MUSIC_ACCEPT } from './midiFiles';

/** A file read and ready for the dialog. toTracks: the tracks view is to show once it has been imported. */
export type OpenedMusic = ({ kind: 'midi'; file: MidiSong } | { kind: 'tracker'; file: TrackerModule }) & { name: string; toTracks: boolean };
type Read = { kind: 'midi'; file: MidiSong; name: string } | { kind: 'tracker'; file: TrackerModule; name: string } | { error: string };

/** Reads a file. One that is too large is not loaded whole, only far enough to be refused. */
async function read(f: File): Promise<Read> {
  try {
    const bytes = new Uint8Array(await f.slice(0, MAX_TRACKER_BYTES + 1).arrayBuffer()), tracker = readTracker(bytes, f.name);
    if (tracker) {
      const played = 'error' in tracker ? tracker : trackerSong(tracker, 1);
      return 'error' in played ? played : { kind: 'tracker', file: played.module, name: played.module.title || nameOfTracker(f.name) };
    }
    const file = midiSongOfBytes(bytes.subarray(0, MAX_MIDI_BYTES + 1));
    return 'error' in file ? file : { kind: 'midi', file, name: nameOfFile(f.name) };
  } catch { return { error: 'That file could not be read.' }; }
}

/**
 * opened: the file the dialog shows, if any. open reads a file, or asks for one first; onRead is called once it is
 * read and the dialog opens, and say tells why it could not be.
 */
export function useMidiImport(say: (text: string) => void, onRead: () => void) {
  const [opened, setOpened] = useState<OpenedMusic | null>(null);
  const open = useCallback(async (dropped?: File, toTracks = false) => {
    const f = dropped ?? (await chooseFiles({ accept: MUSIC_ACCEPT }))[0];
    if (!f) return;
    const got = await read(f);
    if ('error' in got) { say(`${f.name}: ${got.error}`); return; }
    onRead();
    setOpened({ ...got, toTracks });
  }, [say, onRead]);
  return { opened, open, close: useCallback(() => setOpened(null), []) };
}

/** Takes a file dropped on an element: spread `on` into it. over: a file is being dragged over it. onFile is told where it was dropped, and of all the files dropped with it. */
export function useFileDrop(onFile: (f: File, at: { x: number; y: number }, all: readonly File[]) => void) {
  const [over, setOver] = useState(false);
  const isFile = (e: DragEvent) => e.dataTransfer.types.includes('Files');
  const on = {
    onDragOver: (e: DragEvent) => { if (isFile(e)) { e.preventDefault(); setOver(true); } },
    // Moving on to something inside the element is not leaving it
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); },
    onDrop: (e: DragEvent) => {
      if (!isFile(e)) return;
      e.preventDefault();
      setOver(false);
      const f = e.dataTransfer.files[0];
      if (f) onFile(f, { x: e.clientX, y: e.clientY }, [...e.dataTransfer.files]);
    },
  };
  return { over, on };
}
