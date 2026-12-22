// Guessing how many beats a recording has, for fitting it to the song's tempo: from its name, as loops often tell their tempo there, or else
// as the whole bars that need the least stretching. Pure rules.

/** A tempo written in a name, such as “funk 98 bpm” or “98bpm_funk”. */
const NAMED = /(?:^|[^\d.])(\d{2,3}(?:\.\d{1,2})?)[\s_-]*bpm/i;
/** The tempos that loops are taken to have. */
const LOW = 60, HIGH = 200;
/** How near to a whole number of beats counts as that, as a share. */
const NEARLY = 0.005;

/** How many beats some seconds of sound are, and the tempo that makes. */
export interface LoopTempo { beats: number; bpm: number }

/** The tempo of so many beats in some seconds. */
export const bpmOf = (beats: number, secs: number) => (beats * 60) / secs;

/** The guess for a sound of `secs` seconds in a song at `bpm`, with so many beats to the bar. name: the recording's. */
export function guessBeats(secs: number, bpm: number, beatsPerBar: number, name = ''): LoopTempo {
  const named = Number(NAMED.exec(name)?.[1]);
  if (named >= 30 && named <= 300) {
    const beats = (secs * named) / 60, whole = Math.max(1, Math.round(beats));
    return Math.abs(beats - whole) < whole * NEARLY ? { beats: whole, bpm: bpmOf(whole, secs) } : { beats, bpm: named };
  }
  /** The best of the lengths that are whole numbers of `unit` beats. */
  const best = (unit: number) => {
    const all: LoopTempo[] = [];
    for (let beats = Math.max(1, Math.ceil((LOW * secs) / 60 / unit - 1e-6)) * unit; bpmOf(beats, secs) <= HIGH + 1e-6; beats += unit) all.push({ beats, bpm: bpmOf(beats, secs) });
    const off = (x: LoopTempo) => Math.abs(Math.log(x.bpm / bpm));
    return all.reduce<LoopTempo | undefined>((a, b) => (a && off(a) <= off(b) ? a : b), undefined);
  };
  const beats = Math.max(1, Math.round((secs * bpm) / 60));
  return best(beatsPerBar) ?? best(1) ?? { beats, bpm: bpmOf(beats, secs) };
}
