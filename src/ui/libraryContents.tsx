// What can go into a library file of one's own: saved sub-patches, saved SCRIPT modules, and the modules written as code that are installed here; and the
// list in the Libraries dialog that chooses among them.
import { writeModuleLibraryFile, type LibraryModule } from '../core/moduleLibraryFile';
import { syntaxError } from '../core/scriptCode';
import { moduleOfPreset, withOwnIds } from '../core/scriptModules';
import { moduleCount, type LibrarySub } from '../core/subLibraryFile';
import { EXAMPLE_LIBRARY } from '../scriptExamples';
import { subLibraryText } from './installLibraries';
import { readInstalledModules } from './moduleLibraries';
import { presetsFor } from './modulePresetStore';
import { readSubs } from './subLibrary';

/** Something that can be chosen: a sub-patch or a module. broken: why it cannot be. */
export interface Choice { key: string; name: string; note: string; sub?: LibrarySub; module?: LibraryModule; broken?: string }
/** Choices of one kind. chosen: whether they are to begin with. */
export interface ChoiceGroup { label: string; chosen: boolean; items: Choice[] }

/** Everything there is to choose from, without the kinds there are none of. */
export function libraryChoices(): ChoiceGroup[] {
  return [
    { label: 'Sub-patches', chosen: true, items: readSubs().map(s => ({ key: `sub:${s.name}`, name: s.name, note: moduleCount(s.module), sub: { name: s.name, module: s.module } })) },
    { label: 'Saved SCRIPT modules', chosen: true, items: presetsFor('script').map(p => {
      const module = moduleOfPreset(p), broken = syntaxError(module.code) ?? undefined;
      return { key: `script:${p.name}`, name: p.name, note: broken ? 'its code has a mistake' : `becomes ${module.name}`, module, broken };
    }) },
    { label: 'Modules installed as code', chosen: false, items: readInstalledModules().filter(l => l.library.name !== EXAMPLE_LIBRARY.name)
      .flatMap(({ library }) => library.modules.map(m => ({ key: `lib:${library.name}/${m.id}`, name: m.name, note: `from ${library.name}`, module: m }))) },
  ].filter(g => g.items.length);
}

/** The text of a library file with these in it, and which kind of file it is: one of modules alone where there are no sub-patches, which older versions of the app can read too. */
export async function libraryText(name: string, description: string, items: readonly Choice[]): Promise<{ kind: 'subs' | 'modules'; text: string }> {
  const subs = items.flatMap(c => c.sub ?? []), modules = withOwnIds(items.flatMap(c => c.module ?? []));
  return subs.length ? { kind: 'subs', text: await subLibraryText(name, description, subs, modules) } : { kind: 'modules', text: writeModuleLibraryFile({ name, description, modules }) };
}

/** The list. */
export function LibraryPick({ groups, chosen, onToggle }: { groups: readonly ChoiceGroup[]; chosen: ReadonlySet<string>; onToggle(key: string): void }) {
  return <>{groups.map(g => (
    <div key={g.label} role="group" aria-label={g.label}>
      <h4>{g.label}</h4>
      <ul className="sublib-pick">
        {g.items.map(c => (
          <li key={c.key}><label>
            <input type="checkbox" checked={chosen.has(c.key)} disabled={!!c.broken} onChange={() => onToggle(c.key)} />
            <b>{c.name}</b> <span>{c.note}</span>
          </label></li>
        ))}
      </ul>
    </div>
  ))}</>;
}
