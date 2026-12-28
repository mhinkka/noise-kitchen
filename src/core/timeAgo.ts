// How long ago something was, in words.

const UNITS = [{ of: 24 * 3600, one: 'day', more: 'days' }, { of: 3600, one: 'h', more: 'h' }, { of: 60, one: 'min', more: 'min' }, { of: 1, one: 's', more: 's' }] as const;
/** Under so many seconds it is just now. */
const JUST = 5;

/** How long before one time another was, both in ms, in its largest unit, rounded down: "just now", "40 s ago", "5 min ago", "2 h ago", "3 days ago". */
export function timeAgo(at: number, now: number): string {
  const secs = Math.floor((now - at) / 1000);
  if (secs < JUST) return 'just now'; // also where the clock was set back meanwhile
  const { of, one, more } = UNITS.find(u => secs >= u.of)!, n = Math.floor(secs / of);
  return `${n} ${n === 1 ? one : more} ago`;
}
