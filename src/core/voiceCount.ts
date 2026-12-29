// How many notes at once the keyboards send down one polyphonic cable: four, or eight with the Voices button on.
import { toggle } from './params';

/** Voices of a polyphonic cable from KEYS, TRACK IN and MIDI-CV, and with the Voices button on. */
export const POLY_VOICES = 4, MANY_VOICES = 8;

/** The voices a polyphonic cable can carry, counted from 1. */
export const EACH_VOICE: readonly number[] = Array.from({ length: MANY_VOICES }, (_, i) => i + 1);

/** The Voices button, shared by the modules that have it. */
export const voicesParam = { ...toggle('v8', 'Voices'), fmt: (v: number) => String(v >= 0.5 ? MANY_VOICES : POLY_VOICES), norand: true, noauto: true };

/** The voices on a module's polyphonic cables, from its settings. */
export const voiceCount = (params: Readonly<Record<string, number>>) => (params.v8 >= 0.5 ? MANY_VOICES : POLY_VOICES);
