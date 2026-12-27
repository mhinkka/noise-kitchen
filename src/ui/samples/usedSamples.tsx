// The samples that an instrument or a module plays, as a list in its properties: a click opens the properties of one.
import { isBuiltin, sampleName, storedSample } from '../../audio/samples';
import { TIP_PRESS } from '../properties/tipOpens';
import { sampleShelves } from '../../core/categories';

/** The list. where: how the sample is used, if known; onSample: opens the properties of one. */
export function UsedSamples({ list, onSample }: { list: readonly { id: string; where?: string }[]; onSample(id: string): void }) {
  return (
    <ul className="prop-list">
      {list.map(({ id, where }) => {
        const own = isBuiltin(id), kept = storedSample(id);
        return <li key={id}><button type="button" onClick={() => onSample(id)} {...{ [TIP_PRESS]: '' }} data-tip-title={sampleName(id)} data-tip={own ? 'A sample of the app.' : 'A sample kept in this browser.'}>
          <i className="pm-bar" style={{ background: sampleShelves.color({ builtin: own, category: kept?.category }) }} />
          <b>{sampleName(id) ?? 'A sample that is not in this browser'}</b><span>{where ?? (own ? 'Built-in' : kept?.category)}</span>
        </button></li>;
      })}
    </ul>
  );
}
