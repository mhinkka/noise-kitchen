// Where the wavetable of a WAVE can come from besides the app: a file, one kept in this browser, or a recording. The menu of tables, the editor
// and a file dropped on the picture all use this.
import { useState } from 'react';
import { readWav, type WavSound } from '../../core/wavFile';
import { usePanel } from '../context';
import { chooseFiles } from '../chooseFiles';
import type { MenuEntry } from '../menuLists';
import { addSample, sampleName } from '../../audio/samples';
import { keepTable, keptTables, keptWaveOf, saveTable } from './waveFile';
import { WaveFileDialog } from './waveFileDialog';
import { WaveFromSound } from './waveFromSound';

/** What a panel can do with them. dialog: to be drawn in the panel; entries: for a menu; open: a file; fromSound: asks for a recording. */
export interface WaveSources { dialog: React.ReactNode; entries(): MenuEntry[]; open(file: File): void; fromSound(): void }

/** The sources for the WAVE of the panel. */
export function useWaveSources(): WaveSources {
  const { mod, a } = usePanel(), say = a.say;
  const [file, setFile] = useState<{ file: File; name: string; bytes: ArrayBuffer; wav: WavSound } | null>(null);
  /** The sample to make a table of; '' for one yet to be chosen. */
  const [sound, setSound] = useState<string | null>(null);
  const open = (f: File) => {
    void f.arrayBuffer().then(bytes => {
      const wav = readWav(bytes);
      if (wav) setFile({ file: f, name: f.name.replace(/\.[^.]+$/, ''), bytes, wav }); else say(`“${f.name}” is not a WAV file that can be read as a wavetable.`);
    }, () => say(`“${f.name}” could not be read.`));
  };
  const keep = (size: number) => {
    const f = file!;
    setFile(null);
    keepTable(a.engine.ctx, `${f.name}.wav`, f.wav, size).then(({ wave, saved }) => {
      a.setWave(mod.id, wave, `Opened the wavetable “${sampleName(wave.sample)}”`);
      if (!saved) say('This browser will not keep the file after a reload. Export the instrument to keep it.');
    }, (e: Error) => say(e.message));
  };
  /** A recording that was dropped as a file has to be a sample before it can be listened to. */
  const fromFile = () => {
    const f = file!;
    setFile(null);
    addSample(a.engine.ctx, f.file.name, f.bytes).then(({ id }) => setSound(id), (e: Error) => say(e.message));
  };
  const now = mod.wave && 'sample' in mod.wave ? mod.wave.sample : undefined;
  return {
    open, fromSound: () => setSound(''),
    entries: () => {
      const kept = keptTables();
      return [
        ...(kept.length ? [{ kind: 'sub' as const, key: 'kept', label: 'Wavetables you opened', items: kept.map(s => ({
          key: s.id, label: s.name, cur: s.id === now, onSelect: () => { const w = keptWaveOf(s.id); if (w) a.setWave(mod.id, w, `Chose the wavetable “${s.name}”`); else say(`“${s.name}” cannot be read as a wavetable.`); },
        })) }] : []),
        { key: 'file', label: 'From a file…', tipTitle: 'From a file', title: 'Opens a WAV file with a wavetable made for another synth.', onSelect: () => { void chooseFiles({ accept: '.wav,audio/wav' }).then(([f]) => { if (f) open(f); }); } },
        { key: 'sound', label: 'From a recording…', tipTitle: 'From a recording', title: 'Takes single waves out of a sample, such as a sung vowel, and makes frames of them.', onSelect: () => setSound('') },
        { key: 'save', label: 'Save as a file…', tipTitle: 'Save as a file', title: 'Saves this wavetable as a WAV file that other synths can open.', onSelect: () => {
          saveTable(mod.wave, a.song().name ?? 'Noise Kitchen').then(ok => { if (!ok) say('This wavetable is not ready to be saved.'); }, () => say('The download was blocked or declined.'));
        } },
      ];
    },
    dialog: <>
      {file && <WaveFileDialog key={file.name} name={file.name} wav={file.wav} onUse={keep} onSound={fromFile} onClose={() => setFile(null)} />}
      {sound !== null && <WaveFromSound first={sound} onClose={() => setSound(null)} onMade={(frames, id) => { setSound(null); a.setWave(mod.id, { frames }, `Made a wavetable of “${sampleName(id)}”`); }} />}
    </>,
  };
}
