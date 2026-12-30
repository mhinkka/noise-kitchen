// What the properties of a module list: its knobs with their values, its jacks with what is plugged into them, and what else it holds. Pure rules.
import { drumName } from './rollRows';
import { isToggle, noteName } from './params';
import { MAX_VOICES } from './poly';
import { isPlaceholder } from './placeholder';
import { defOf, isSub, specOf } from './subpatch';
import type { ModuleState, ParamDef, Patch, PortDef } from './types';
import { waveName } from './wavetable';

/** A knob or button: its value and its range, as its panel writes them. normal: the value a new module has, where this one has another. moved: what else moves it. */
export interface ControlFact { id: string; label: string; value: string; range: string; normal?: string; moved: string[]; about: string }
/** The other end of a cable: the module there, its name and colour, and its jack. */
export interface JackEnd { module: ModuleState; name: string; color: string; jack: string }
/** A jack, and what is at the other ends of its cables. */
export interface JackFact { id: string; label: string; kind: PortDef['kind']; to: JackEnd[]; about: string }

/** A value as the panel writes it. */
export function valueShown(p: ParamDef, v: number): string {
  try { if (p.fmt) return p.fmt(v); } catch { /* a format that fails shows the number */ }
  return isToggle(p) ? (v >= 0.5 ? 'On' : 'Off') : String(Math.round(v * 1000) / 1000);
}

/** Every knob and button of a module. */
export function controlsOf(m: ModuleState): ControlFact[] {
  const { doc } = specOf(m);
  return defOf(m).params.map(p => {
    const v = m.params[p.id] ?? p.def, value = valueShown(p, v), normal = valueShown(p, p.def), cc = m.midi?.[p.id];
    return {
      id: p.id, label: p.label || p.id, value, range: isToggle(p) ? `${valueShown(p, p.min).toLowerCase()} or ${valueShown(p, p.max).toLowerCase()}` : `${valueShown(p, p.min)} to ${valueShown(p, p.max)}`,
      ...(normal === value ? {} : { normal }),
      moved: [...(m.auto?.[p.id]?.length ? ['follows a line along the song'] : []), ...(cc ? [`MIDI controller ${cc.cc}, channel ${cc.ch}`] : []), ...(m.ctl?.[p.id] ? [`knob ${m.ctl[p.id]} of the controller`] : [])],
      about: doc.params[p.id] ?? '',
    };
  });
}

/** Its inputs or outputs. p: the patch it is in, for its cables; without it nothing is plugged in. */
export function jacksOf(m: ModuleState, out: boolean, p?: Patch): JackFact[] {
  const d = defOf(m), { doc } = specOf(m), text = out ? doc.outputs : doc.inputs;
  return (out ? d.outputs : d.inputs).map(j => ({
    id: j.id, label: j.label, kind: j.kind, about: text[j.id] ?? '',
    to: (p?.cables ?? []).flatMap(c => {
      const [here, there] = out ? [c.from, c.to] : [c.to, c.from];
      if (here.m !== m.id || here.p !== j.id) return [];
      const other = p!.modules.find(x => x.id === there.m), od = other && defOf(other);
      return od ? [{ module: other, name: od.name, color: od.color, jack: (out ? od.inputs : od.outputs).find(x => x.id === there.p)?.label ?? there.p }] : [];
    }),
  }));
}

/** What else there is to tell of it, as rows of a name and a value. nameOf: the name of a sample. */
export function moduleFacts(m: ModuleState, nameOf: (id: string) => string | undefined): [string, string][] {
  const d = defOf(m), out: [string, string][] = [['Width', `${d.hp} HP`]];
  if (d.poly) out.push(['Voices', `Up to ${MAX_VOICES}, as many as the cable into it carries${d.polyWhen ? `, while ${d.params.find(p => p.id === d.polyWhen)?.label} is on` : ''}`]);
  if (m.bypass) out.push(['Bypassed', 'Yes: it is taken out of the sound']);
  if (isSub(m)) out.push(['Inside', `${m.sub.patch.modules.length} module${m.sub.patch.modules.length === 1 ? '' : 's'}`]);
  if (m.type === 'wave') out.push(['Wavetable', waveName(m.wave, nameOf)]);
  if (m.scenes) out.push(['Scenes stored', String(m.scenes.filter(Boolean).length)]);
  if (m.code) out.push(['Code', `${m.code.split('\n').length} lines`]);
  if (isPlaceholder(m)) out.push(['Not installed', 'It stands for a module that this browser does not have']);
  return out;
}

/** Each sample a module plays, once, with where on the keyboard if that is known. */
export function samplesPlayed(m: ModuleState): { id: string; where?: string }[] {
  const at = (n: number) => noteName(n - 60), of = new Map<string, string[]>();
  for (const z of m.multi?.zones ?? []) of.set(z.sample, [...(of.get(z.sample) ?? []), `${at(z.low)} to ${at(z.high)}, own note ${at(z.root)}`]);
  for (const [note, { sample }] of Object.entries(m.kit ?? {})) if (sample) of.set(sample, [...(of.get(sample) ?? []), drumName(Number(note))]);
  if (m.sample) of.set(m.sample, []);
  if (m.wave && 'sample' in m.wave) of.set(m.wave.sample, ['wavetable']);
  return [...of].map(([id, w]) => ({ id, ...(w.length ? { where: w.join('; ') } : {}) }));
}
