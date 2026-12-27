// An answer of the assistant as the panel shows it: what it did on the way (what it read, its changes, its remarks in between) gathered
// into groups that fold under one line, and between them what must always be seen. The line is worked out here from the parts kept, so it
// costs nothing and old conversations get it too. See decision 72.
import type { ShownPart } from './conversation';
import type { Change } from './operations';

/** A remark longer than this, in characters, is likely to be an answer in itself, and stays in sight. */
export const LONG_REMARK = 300;

/** How many tracks a line names before it counts the rest. */
const NAMED = 3;

/** A piece of an answer other than a change. */
export type PlainPart = Exclude<ShownPart, { kind: 'change' }>;

/** A stretch of an answer: work that folds, or a part always seen. */
export type AnswerItem = { kind: 'work'; parts: ShownPart[] } | { kind: 'part'; part: PlainPart };

/** Whether a part is something done, rather than said. */
const isDeed = (p: ShownPart) => p.kind === 'tool' || p.kind === 'change' || (p.kind === 'approval' && !!p.answer);

/** Whether a part before the last deed must stay in sight: a problem, a question that waits, what the user sent, or a long remark. */
const mustShow = (p: ShownPart): p is PlainPart =>
  p.kind === 'guidance' || p.kind === 'file' || (p.kind === 'note' && !!p.problem) || (p.kind === 'approval' && !p.answer) || (p.kind === 'text' && p.text.length > LONG_REMARK);

/** An answer's parts as groups of work and what stands between and after them. All that comes after the last deed is the answer itself. */
export function groupsOf(parts: readonly ShownPart[]): AnswerItem[] {
  const last = parts.reduce((at, p, i) => (isDeed(p) ? i : at), -1), out: AnswerItem[] = [];
  let work: ShownPart[] = [];
  const close = () => {
    // Remarks alone are no work to fold
    if (work.some(isDeed)) out.push({ kind: 'work', parts: work });
    else for (const p of work) if (p.kind !== 'change') out.push({ kind: 'part', part: p });
    work = [];
  };
  parts.forEach((p, i) => {
    if (p.kind !== 'change' && (i > last || mustShow(p))) { close(); out.push({ kind: 'part', part: p }); } else work.push(p);
  });
  close();
  return out;
}

/** What an answer says, as Markdown to copy: its text in sight, without the work that is folded, notes from the app or what the user sent. */
export const answerText = (parts: readonly ShownPart[]): string =>
  groupsOf(parts).flatMap(it => (it.kind === 'part' && it.part.kind === 'text' ? [it.part.text.trim()] : [])).filter(Boolean).join('\n\n');

/** A group's parts, with each run of changes gathered into one list. */
export function runsOf(parts: readonly ShownPart[]): (PlainPart | { kind: 'changes'; list: Change[] })[] {
  const out: (PlainPart | { kind: 'changes'; list: Change[] })[] = [];
  for (const p of parts) {
    if (p.kind !== 'change') { out.push(p); continue; }
    const { kind: _k, ...c } = p, last = out[out.length - 1];
    if (last?.kind === 'changes') last.list.push(c);
    else out.push({ kind: 'changes', list: [c] });
  }
  return out;
}

/** Names in a row: “Bass, Drums and Pad”, and beyond a few, how many more. */
function inWords(names: readonly string[]): string {
  const shown = names.length > NAMED + 1 ? [...names.slice(0, NAMED), `${names.length - NAMED} more`] : names;
  return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

/** Each thing once, in the order it first came. */
const once = (xs: readonly string[]) => [...new Set(xs)];

/** The line that stands for a group of work, its changes first, as a narrow panel cuts its end: “12 changes to Bass and Drums · Read the song”. */
export function workLine(parts: readonly ShownPart[]): string {
  const steps = once(parts.flatMap(p => (p.kind === 'tool' ? [p.text] : [])));
  const changes = parts.flatMap(p => (p.kind === 'change' ? [p] : [])), named = once(changes.flatMap(c => (c.on ? [c.on] : [])));
  // What belongs to no track, such as the tempo, is the song's
  const on = named.length && changes.some(c => !c.on) ? [...named, 'the song'] : named;
  const said = [
    changes.length === 1 ? changes[0].text : changes.length ? `${changes.length} changes${on.length ? ` to ${inWords(on)}` : ''}` : '',
    steps.length > 2 ? `${steps[0]} and ${steps.length - 1} more steps` : steps.join(' · '),
  ].filter(Boolean);
  // Only an approval is left: declined, as what is allowed says what it did
  return said.join(' · ') || 'Asked for your yes';
}

/** The changes with the name each one's track goes by, for the line over the work. nameOf: the name of a track by its id, if there is one. */
export const withTrackNames = (changes: readonly Change[], nameOf: (track: string) => string | undefined): Change[] =>
  changes.map(c => { const on = c.track && nameOf(c.track); return on ? { ...c, on } : c; });

/** How long an answer took, in words, or '' for less than a second. */
export function tookText(ms: number): string {
  const s = Math.round(ms / 1000), min = Math.floor(s / 60);
  return s < 1 ? '' : min ? `${min} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`;
}

/** What the assistant is doing while one of its tools runs, for the line over its work. */
export function doingText(tool: string): string {
  if (tool === 'read_song') return 'Reading the song…';
  if (tool === 'read_instrument') return 'Reading an instrument…';
  if (tool === 'read_file') return 'Reading a file…';
  if (tool.startsWith('read_') || tool === 'list_saved') return 'Looking things up…';
  switch (tool) {
    case 'edit_song': return 'Changing the song…';
    case 'edit_instrument': return 'Changing an instrument…';
    case 'library': return 'Working with what is saved…';
    case 'measure_song': return 'Measuring the sound…';
    case 'match_sound': return 'Matching an instrument, for about a minute…';
    case 'record_sound': return 'Making a recording…';
    case 'analyze_sound': return 'Analysing the sound…';
    case 'set_ui': return 'Changing the view…';
    case 'transport': return 'Working the transport…';
    default: return 'Working…';
  }
}
