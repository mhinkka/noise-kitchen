// Choosing a stored sample to put on a track: which are offered, in groups, and what typing finds. Pure rules; ui/tracks/sampleMenu.tsx shows them.

/** A sample as it is offered. */
export interface SampleChoice { id: string; name: string; builtin: boolean }
/** Samples under a heading. */
export interface SampleGroup { title: string; samples: SampleChoice[] }

const byName = (a: SampleChoice, b: SampleChoice) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

/**
 * The samples in groups, each by name: first those the song already plays, then the others kept in this browser, then the app's own.
 * query: every word typed must be somewhere in the name. Groups without a sample are left out.
 */
export function sampleGroups(all: readonly SampleChoice[], inSong: readonly string[], query = ''): SampleGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean), used = new Set(inSong);
  const found = all.filter(s => words.every(w => s.name.toLowerCase().includes(w))).sort(byName);
  return [
    { title: 'In this song', samples: found.filter(s => used.has(s.id)) },
    { title: 'Loaded and recorded', samples: found.filter(s => !used.has(s.id) && !s.builtin) },
    { title: 'Built in', samples: found.filter(s => !used.has(s.id) && s.builtin) },
  ].filter(g => g.samples.length);
}
