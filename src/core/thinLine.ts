// Leaves out of a line of points those that make no difference to its look: for what is painted along a recording, and drawn waves.

/** The numbers of the points that must stay: both ends, and the point furthest from the line between two that stay, until all are nearer than `near`. (The way of Douglas and Peucker.) heightOf: the height a value is drawn at. Two points at one moment are a jump. */
export function pointsKept(line: readonly (readonly [number, number])[], near: number, heightOf: (value: number) => number = v => v): number[] {
  const keep = new Uint8Array(line.length), parts: [number, number][] = [[0, line.length - 1]];
  keep[0] = keep[line.length - 1] = 1;
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [a, b] = part, [s0, v0] = line[a], [s1, v1] = line[b];
    let far = near, at = -1;
    for (let i = a + 1; i < b; i++) {
      const [s, v] = line[i], x = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
      // Between two points of one moment nothing is heard
      const off = s1 > s0 ? Math.abs(heightOf(v) - heightOf(v0 + (v1 - v0) * x)) : 0;
      if (off > far) { far = off; at = i; }
    }
    if (at >= 0) { keep[at] = 1; parts.push([a, at], [at, b]); }
  }
  return line.flatMap((_, i) => (keep[i] ? [i] : []));
}
