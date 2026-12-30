// The tooltip of a drum, the same on the pads of KIT and beside the rows of the piano roll's drum editor.
import { gmDrumName } from '../core/generalMidi';
import { noteName } from '../core/params';
import kit from '../modules/kit';
import type { ShownKit } from './kit/drumNames';

/** MIDI note number of C4, from which note names are counted. */
const MIDI_C4 = 60;

/** The attributes of a tooltip. */
interface TipAttributes { 'data-tip-title'?: string; 'data-tip'?: string }

/** The attributes that give the name of a drum its tooltip: which note plays it, by its MIDI number and its name. heard: what is heard for it, if that is another sound. */
export function drumNameTip(note: number, heard?: string): TipAttributes {
  const name = gmDrumName(note);
  return { 'data-tip-title': heard ?? name ?? `Note ${note}`, 'data-tip': `${heard && name && heard !== name ? `In place of ${name}. ` : ''}MIDI note ${note}, ${noteName(note - MIDI_C4)}.` };
}

/** The attributes that give an element the tooltip of the drum a note plays, none if it plays none. key: the computer key that plays it now, if one does; pads: the names of the pads that do; shown: the kit, with the sounds chosen for its drums. */
export function drumTip(note: number, key?: string, pads?: string, shown?: ShownKit): TipAttributes {
  const name = gmDrumName(note);
  const tip = drumNameTip(note, shown?.name(note)), place = shown?.missing(note) ? 'Its sample is not in this browser, so it has its own sound. ' : '';
  return name ? { ...tip, 'data-tip': `${place}${tip['data-tip']}${key ? ` Key ${key} plays it.` : ''}${pads ? ` On the controller, pad ${pads.replace(/ /g, ' and ')} plays it.` : ''} ${kit.doc.extra?.pads.text}` } : {};
}
