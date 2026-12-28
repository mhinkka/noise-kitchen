// Instrument and Song properties of something that is not in the song worked on, such as a built-in instrument or a saved song, opened from its
// tooltip, and Module properties. The dialogs are the usual ones, over a copy: what is changed in it is kept by Save. They lie over whatever is open, one over another.
import { useEffect, useState } from 'react';
import { instrumentName, ownInstrument, withInfo, type FoundModules } from '../../core/instrumentInfo';
import type { Song } from '../../core/song';
import { categorizeSong, describeSong, ownSong, renameSong } from '../../core/songShare';
import type { ModType, Patch } from '../../core/types';
import { inEditor } from '../codeEditor';
import { ExportDialog } from '../exportAudio';
import { SongExportDialog } from '../exportSong';
import { InstrumentDialog } from '../instrumentDialog';
import { MidiExportDialog } from '../midiExport/midiExportDialog';
import { ShareDialog, ShareSongDialog } from '../share';
import { SongDialog } from '../songDialog';
import { ModuleDialog } from './moduleDialog';
import type { Stored } from './stored';
import type { SongRef, TipOpens } from './tipOpens';

/** Which of its dialogs shows: the properties, or one opened from them, which goes back to them. */
type View = 'properties' | 'share' | 'export' | 'midi';

/** Esc closes this dialog alone, if it is on top: it is stopped before the dialogs under it, which listen on the window, hear it. */
function useEscOnTop(top: boolean, close: () => void) {
  useEffect(() => {
    if (!top) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.stopPropagation();
      if (!inEditor(e.target)) close(); // in a code box, Esc is the editor's
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  });
}

function StoredInstrument({ ctx, patch: given, top, onSample, onModules, onClose }: { ctx: BaseAudioContext; patch: Patch; onModules(found: FoundModules): void; onSample(id: string): void; top: boolean; onClose(): void }) {
  const [patch, setPatch] = useState(given), [view, setView] = useState<View>('properties');
  const back = () => setView('properties'), name = instrumentName(patch);
  useEscOnTop(top, view === 'properties' ? onClose : back);
  if (view === 'share') return <ShareDialog name={name} patch={patch} onClose={back} />;
  if (view === 'export') return <ExportDialog name={name} patch={patch} sampleRate={ctx.sampleRate} onClose={back} />;
  return <InstrumentDialog ctx={ctx} name={name} patch={patch} onInfo={info => setPatch(p => withInfo(p, info))} onOwn={() => setPatch(ownInstrument)} onSample={onSample} onModules={onModules} onShare={() => setView('share')} onExportAudio={() => setView('export')} onClose={onClose} />;
}

function StoredSong({ ctx, song: given, of, top, onOpen, onClose }: { ctx: BaseAudioContext; song: Song; of: SongRef; onOpen(what: TipOpens): void; top: boolean; onClose(): void }) {
  const [song, setSong] = useState(given), [view, setView] = useState<View>('properties');
  const back = () => setView('properties');
  useEscOnTop(top, view === 'properties' ? onClose : back);
  if (view === 'share') return <ShareSongDialog song={song} onClose={back} />;
  if (view === 'export') return <SongExportDialog song={song} sampleRate={ctx.sampleRate} onClose={back} />;
  if (view === 'midi') return <MidiExportDialog song={song} onClose={back} />;
  return <SongDialog ctx={ctx} song={song} of={of} onInstrument={onOpen} onName={n => setSong(s => renameSong(s, n))} onOwn={() => setSong(ownSong)} onDesc={d => setSong(s => describeSong(s, d))} onCategory={c => setSong(s => categorizeSong(s, c))}
    onSaveMidi={() => setView('midi')} onShare={() => setView('share')} onExportAudio={() => setView('export')} onClose={onClose} />;
}

/** The dialogs open, the last on top. onClose closes that one; onOpen opens the properties of something else, onSample those of a sample, onModules those of modules, and onHelp the documentation of one. covered: something else lies over them. */
export function StoredDialogs({ list, ctx, covered, onOpen, onSample, onModules, onHelp, onClose }: { list: readonly Stored[]; ctx: BaseAudioContext; covered: boolean; onOpen(what: TipOpens): void; onSample(id: string): void; onModules(found: FoundModules): void; onHelp(type: ModType): void; onClose(): void }) {
  return <>{list.map((x, i) => {
    const top = i === list.length - 1 && !covered;
    if (x.kind === 'modules') return <ModuleDialog key={i} of={x.found} onSample={onSample} onModules={onModules} onHelp={onHelp} onClose={onClose} />;
    return x.kind === 'song' ? <StoredSong key={i} ctx={ctx} song={x.song} of={x.of} onOpen={onOpen} top={top} onClose={onClose} /> : <StoredInstrument key={i} ctx={ctx} patch={x.patch} onSample={onSample} onModules={onModules} top={top} onClose={onClose} />;
  })}</>;
}
