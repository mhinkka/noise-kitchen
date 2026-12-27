// Which track the pads of a MIDI controller play: its drums, whatever the keys play.
import { enginePatch } from './bypass';
import { isOn } from './groups';
import type { Song, Track } from './song';
import { noteTargets, playsDrums } from './songPlayback';

/** The modules that play the notes of a track. */
function players(t: Track) {
  const p = enginePatch(t.instrument), ids = new Set(noteTargets(p));
  return p.modules.filter(m => ids.has(m.id));
}

/**
 * The track the pads play: the one on show if it has a KIT or is drums in another way, as sounds cut out of a recording are, or else the first that is. None when the song has no drum kit
 * that is on, or the instrument on show listens to the pads' channel itself, through a MIDI-CV set to it: they play what is on show.
 */
export function padTrack(song: Song, shownId: string, padChannel = 10): string | undefined {
  const shown = song.tracks.find(t => t.id === shownId);
  if (shown && players(shown).some(m => m.type === 'midicv' && Math.round(m.params.ch) === padChannel)) return undefined;
  const drums = (t: Track) => isOn(song, t) && (players(t).some(m => m.type === 'kit') || playsDrums(t.instrument));
  return (shown && drums(shown) ? shown : song.tracks.find(drums))?.id;
}
