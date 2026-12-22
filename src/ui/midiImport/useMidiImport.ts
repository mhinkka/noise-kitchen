// Getting hold of a MIDI file, by choosing it or by dropping it, and reading it for the dialog (midiDialog.tsx).
import { useCallback, useState, type DragEvent } from 'react';
import { MAX_MIDI_BYTES } from '../../core/midiFile';
import { midiSongOfBytes, nameOfFile, type MidiSong } from '../../core/midiImport';
import { MIDI_ACCEPT } from './midiFiles';

/** A file read and ready for the dialog. toTracks: the tracks view is to show once it has been imported. */
export interface OpenedMidi { file: MidiSong; name: string; toTracks: boolean }

/** Asks for a file with the browser's own dialog, or null if none is chosen. Call it from a click. */
function chooseFile(accept: string): Promise<File | null> {
  return new Promise(done => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept });
    input.onchange = () => done(input.files?.[0] ?? null);
    input.oncancel = () => done(null);
    input.click();
  });
}

/** Reads a file. One that is too large is not loaded whole, only far enough to be refused. */
async function read(f: File): Promise<MidiSong | { error: string }> {
  try { return midiSongOfBytes(new Uint8Array(await f.slice(0, MAX_MIDI_BYTES + 1).arrayBuffer())); }
  catch { return { error: 'That file could not be read.' }; }
}

/**
 * opened: the file the dialog shows, if any. open reads a file, or asks for one first; onRead is called once it is
 * read and the dialog opens, and say tells why it could not be.
 */
export function useMidiImport(say: (text: string) => void, onRead: () => void) {
  const [opened, setOpened] = useState<OpenedMidi | null>(null);
  const open = useCallback(async (dropped?: File, toTracks = false) => {
    const f = dropped ?? await chooseFile(MIDI_ACCEPT);
    if (!f) return;
    const file = await read(f);
    if ('error' in file) { say(`${f.name}: ${file.error}`); return; }
    onRead();
    setOpened({ file, name: nameOfFile(f.name), toTracks });
  }, [say, onRead]);
  return { opened, open, close: useCallback(() => setOpened(null), []) };
}

/** Takes a file dropped on an element: spread `on` into it. over: a file is being dragged over it. onFile is told where it was dropped. */
export function useFileDrop(onFile: (f: File, at: { x: number; y: number }) => void) {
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
      if (f) onFile(f, { x: e.clientX, y: e.clientY });
    },
  };
  return { over, on };
}
