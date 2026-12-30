// The tooltip of a drum, the same on the pads of KIT and beside the rows of the piano roll's drum editor.
import { gmDrumName } from '../core/generalMidi';
import { noteName } from '../core/params';
import kit from '../modules/kit';

/** MIDI note number of C4, from which note names are counted. */
const MIDI_C4 = 60;

/** The attributes that give an element the tooltip of the drum a note plays, none if it plays none. key: the computer key that plays it now, if one does; pads: the names of the pads that do. */
export function drumTip(note: number, key?: string, pads?: string): { 'data-tip-title'?: string; 'data-tip'?: string } {
  const name = gmDrumName(note);
  return name ? { 'data-tip-title': name, 'data-tip': `MIDI note ${note}, ${noteName(note - MIDI_C4)}.${key ? ` Key ${key} plays it.` : ''}${pads ? ` On the controller, pad ${pads.replace(/ /g, ' and ')} plays it.` : ''} ${kit.doc.extra?.pads.text}` } : {};
}
