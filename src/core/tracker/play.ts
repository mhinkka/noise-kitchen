// Goes through a tracker module as a tracker plays it, tick by tick, without a sound, and notes what is heard: which notes, and how their pitch,
// volume and place move. No effect is translated by itself, so any mix of them comes out as it sounds. Pure rules. See decision 84.
import { Channel, type ChannelSetup, type HeardNote, type Lost } from './channel';
import { END_OF_SONG, SPEED, TEMPO, type Cell, type Effect, type TrackerModule } from './module';
import { AMIGA_PERIODS, LINEAR_PERIODS, S3M_PERIODS, WIDE_PERIODS, XM_PERIODS, type Periods } from './periods';
import { S3mChannel } from './s3mChannel';
import { XmChannel } from './xmChannel';

export type { HeardNote, Lost, Move } from './channel';

/** A row played. ticks: how many it lasted; rows: how many rows of time that is, more than one where it was held up; secs: the time it took. order: its place in the list. */
export interface HeardRow { tick: number; ticks: number; rows: number; secs: number; order: number; pattern: number }
/** How loud everything is from a tick on, 0 to 1. */
export interface GlobalMove { tick: number; vol: number }
/** All that is heard. again: the row the song goes back to at its end, to go on for ever; cut: it was too long to follow to its end; global: how loud everything is, from the start. */
export interface Heard { rows: HeardRow[]; notes: HeardNote[]; ticks: number; again?: number; cut: boolean; lost: Lost; global: GlobalMove[] }

/** The most that is followed, for files that go in circles: seconds, rows and notes. */
const MOST_SECS = 3600, MOST_ROWS = 60_000, MOST_NOTES = 50_000;
/** The loudest that everything can be, as files count it. */
const FULL = 64;

/** How a module counts pitch. */
function periodsOf(m: TrackerModule): Periods {
  if (m.xm) return m.xm.linear ? LINEAR_PERIODS : XM_PERIODS;
  if (m.s3m) return m.s3m.narrow ? AMIGA_PERIODS : S3M_PERIODS;
  // Files that keep to the Amiga's three octaves slide no further than they did there
  const low = (n: Cell['note']) => typeof n !== 'number' || (n >= 48 && n <= 83);
  return m.amiga && m.patterns.every(p => p.every(r => r.every(c => low(c.note)))) ? AMIGA_PERIODS : WIDE_PERIODS;
}

/** The channel that plays as the module's own tracker did (a Factory). pan: where it is to begin with. */
const channelOf = (i: number, setup: ChannelSetup, pan: number) => new (setup.module.xm ? XmChannel : setup.module.s3m ? S3mChannel : Channel)(i, setup, pan);

/** Plays a module through once. width: how far apart its channels are to begin with if it does not say, where 1 is hard left and right, as on the Amiga. */
export function playThrough(m: TrackerModule, width: number): Heard {
  const lost: Lost = { filter: 0, pan: 0, invert: 0, far: 0, envelope: 0, adlib: 0 }, notes: HeardNote[] = [], rows: HeardRow[] = [], global: GlobalMove[] = [{ tick: 0, vol: (m.volume ?? FULL) / FULL }];
  const setup: ChannelSetup = { module: m, periods: periodsOf(m), notes, lost };
  const channels = Array.from({ length: m.channels }, (_, i) =>
    channelOf(i, setup, m.pans?.[i] ?? ([1, 2].includes(i % 4) ? 1 : -1) * (m.channels > 1 ? width : 0)));
  let { speed, tempo } = m, order = 0, row = 0, tick = 0, time = 0, again: number | undefined, cut = false, loud = m.volume ?? FULL;
  /** Makes everything as loud as this from a tick on. */
  const louder = (tick: number, to: number) => {
    loud = Math.min(FULL, Math.max(0, to));
    const last = global[global.length - 1], vol = loud / FULL;
    if (last.vol === vol) return;
    if (last.tick === tick) last.vol = vol; else global.push({ tick, vol });
  };
  /** The rows played, by their place, and which of all rows each was. */
  const been = new Map<number, number>(), key = (o: number, r: number) => o * 256 + r;
  while (order < m.orders.length && m.orders[order] !== END_OF_SONG) {
    const pattern = m.patterns[m.orders[order]];
    if (!pattern) { order++; row = 0; continue; }
    if (row >= pattern.length) row = 0;
    again = been.get(key(order, row));
    if (again !== undefined) break;
    if (time > MOST_SECS || rows.length >= MOST_ROWS || notes.length >= MOST_NOTES) { cut = true; break; }
    been.set(key(order, row), rows.length);
    const effects = channels.map((c, i): readonly Effect[] => c.take(pattern[row][i]));
    let jump: number | undefined, to: number | undefined, back: number | undefined, held = 0, over = false;
    // In S3M files, the loops of a pattern are those of all channels, and the first that holds a row up counts
    effects.forEach((all, i) => all.forEach(([code, value]) => {
      const c = channels[m.s3m ? 0 : i];
      if (code === 0xb) { jump = value; to ??= 0; }
      else if (code === 0xd) { to = (value >> 4) * 10 + (value & 15); if (to >= 64) to = 0; }
      else if (code === 0xf) { if (!value) over = true; else if (value < 32) speed = value; else tempo = value; }
      else if (code === SPEED) speed = value;
      else if (code === TEMPO) tempo = value;
      else if (code === 0xee) held = m.s3m && held ? held : value;
      else if (code === 0xe6) {
        if (!value) c.loopRow = row;
        else if (!c.loops) { c.loops = value; back = c.loopRow; }
        else if (--c.loops) back = c.loopRow;
      }
    }));
    const secs = 2.5 / tempo, ticks = speed * (held + 1);
    rows.push({ tick, ticks, rows: held + 1, secs: ticks * secs, order, pattern: m.orders[order] });
    const slides: number[] = [];
    for (let i = 0; i < ticks; i++, tick++) {
      const t = i % speed;
      for (const [k, c] of channels.entries()) {
        if (!i) {
          c.row(tick);
          for (const [code, value] of effects[k]) { if (code === 0x10) louder(tick, value); else if (code === 0x11) slides.push(value); }
        }
        c.tick(t, tick, i > 0 && t === 0);
        c.hear(t, tick, secs, speed);
      }
      if (t) for (const value of slides) louder(tick, loud + (value >> 4 || -(value & 15)));
    }
    time += ticks * secs;
    if (over) break;
    if (back !== undefined) {
      for (let r = back; r <= row; r++) been.delete(key(order, r));
      row = back;
    } else if (jump !== undefined || to !== undefined) {
      order = jump ?? order + 1;
      row = to ?? 0;
      for (const c of channels) { c.loopRow = 0; c.loops = 0; }
    } else if (++row >= pattern.length) {
      order++;
      row = 0;
      for (const c of channels) c.loopRow = 0;
    }
  }
  // An XM file goes on from a place it names, if it was not told another way
  if (m.xm && order >= m.orders.length) again = been.get(key(m.xm.restart, 0));
  for (const c of channels) c.stop(tick);
  return { rows, notes: notes.sort((a, b) => a.start - b.start || a.channel - b.channel), ticks: tick, cut, lost, global, ...(again === undefined ? {} : { again }) };
}
