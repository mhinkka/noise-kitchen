// Capturing what was just played: writes the last take, kept if recordings start automatically, into the song. The rules are in core/capture.ts.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { barAt } from '../core/bars';
import { captured } from '../core/capture';
import { trackName, type Song, type Track } from '../core/song';
import { gridOf } from '../core/timeline';
import { useLatest } from './hooks';
import { getSettings, useSettings } from './settings';
import type { SongEdits } from './tracks/songEdits';

/** What the buttons of capturing need. on: whether what is played is kept at all; ready: whether there is anything; run: writes it into the song; clear: forgets it. */
export interface Capture { on: boolean; ready: boolean; run(): void; clear(): void }

/** Keys pressed in these are theirs. */
const KEYS_TAKEN = 'input,textarea,select,[contenteditable=true],[role=dialog],.modmenu,.pm-over';

/** Capturing as a hook, with its key, Ctrl+Enter. show: shows a track; flash: says something for a moment. */
export function useCapture({ engine, song, track, edits, show, flash }: {
  engine: Engine; song: Song; track: Track; edits: SongEdits; show(trackId: string): void; flash(text: string): void;
}): Capture {
  const { played, transport, recorder } = engine;
  const { recordAuto: on } = useSettings(), ready = useSyncExternalStore(played.subscribe, played.ready);
  const latest = useLatest({ song, track, edits, show, flash });
  useEffect(() => played.keep(on), [played, on]);

  const run = useCallback(() => {
    const { song: s, track: shown, edits: e, show: open, flash: say } = latest.current;
    if (recorder.state().recording) { say('This is being recorded already, so there is nothing to capture.'); return; }
    const out = captured(s, played.played(), { grid: gridOf(getSettings().recordSnap, s), from: transport.restsAt, takes: getSettings().recordTakes });
    if (!out) { say('Nothing to capture yet. Play something first, on the computer keyboard, the on-screen keys or MIDI.'); return; }
    played.clear();
    const names = out.tracks.map(id => `“${trackName(s.tracks.find(t => t.id === id)!)}”`).join(' and ');
    e.change(() => out.song, `Captured on ${names}`);
    if (!out.tracks.includes(shown.id)) open(out.tracks[0]);
    const first = barAt(s, out.from).index + 1, last = barAt(s, out.to - 1e-3).index + 1;
    // Play then starts with it
    if (!transport.playing && !out.inGrid) transport.seek(barAt(s, out.from).start);
    say(`Captured ${out.notes} ${out.notes === 1 ? 'note' : 'notes'} on ${names}${out.inGrid ? ', in the clip that plays' : first === last ? `, bar ${first}` : `, bars ${first} to ${last}`}.`);
  }, [latest, played, transport, recorder]);

  const clear = useCallback(() => {
    played.clear();
    latest.current.flash('Cleared what was kept for Capture. What you play from now on is kept.');
  }, [played, latest]);

  useEffect(() => {
    if (!on) return;
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.repeat || (e.target as HTMLElement)?.closest?.(KEYS_TAKEN)) return;
      e.preventDefault();
      run();
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, [on, run]);

  return useMemo(() => ({ on, ready, run, clear }), [on, ready, run, clear]);
}
