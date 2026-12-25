// Which notes MULTI plays now, of all its voices, by the zone they belong to: for the lights and the lines in its panel.
import type { MultiAudio, ZoneNote } from '../../audio/multiAudio';
import { EMPTY_MULTI, zoneIndexOf } from '../../core/multi';
import { usePanel, useVoices } from '../context';
import type { HeardZone } from './shownZone';

/** Gives a function that tells the notes heard now of a zone, by its place in the list. To be called as the panel is drawn. */
export function usePlaying(): (index: number) => ZoneNote[] {
  const { mod } = usePanel(), voices = useVoices<MultiAudio>(), { zones } = mod.multi ?? EMPTY_MULTI;
  return index => voices().flatMap(v => v.playing()).filter(n => zoneIndexOf(zones, n.zone) === index);
}

/** Gives a function that tells all notes heard now, with the places of their zones in the list. */
export function useHeard(): () => HeardZone[] {
  const { mod } = usePanel(), voices = useVoices<MultiAudio>(), { zones } = mod.multi ?? EMPTY_MULTI;
  return () => voices().flatMap(v => v.playing()).map(n => ({ index: zoneIndexOf(zones, n.zone), begun: n.begun })).filter(n => n.index >= 0);
}
