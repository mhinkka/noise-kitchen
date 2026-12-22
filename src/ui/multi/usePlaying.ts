// Which notes MULTI plays now, of all its voices, by the zone they belong to: for the lights and the lines in its panel.
import type { MultiAudio, ZoneNote } from '../../audio/multiAudio';
import { EMPTY_MULTI, zoneIndexOf } from '../../core/multi';
import { usePanel, useVoices } from '../context';

/** Gives a function that tells the notes heard now of a zone, by its place in the list. To be called as the panel is drawn. */
export function usePlaying(): (index: number) => ZoneNote[] {
  const { mod } = usePanel(), voices = useVoices<MultiAudio>(), { zones } = mod.multi ?? EMPTY_MULTI;
  return index => voices().flatMap(v => v.playing()).filter(n => zoneIndexOf(zones, n.zone) === index);
}
