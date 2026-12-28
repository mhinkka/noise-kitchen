// The menu of an empty input: patches something the track puts out into it, through TRACK IN. Opened by right-clicking the input, or holding a finger on it.
import { sourcesFor, type TrackSource } from '../core/trackPatch';
import type { PortKind } from '../core/types';
import { getSpec } from '../modules';
import { ModuleMenu, subMenu, type GroupedItem } from './moduleMenu';

/** A source as a menu entry, with what the jack of TRACK IN says of itself as its tooltip. */
const entry = ({ jack, label }: TrackSource): GroupedItem => {
  const { def, doc } = getSpec('trackin');
  return { act: jack, label, keys: def.outputs.find(o => o.id === jack)?.label, tip: doc.outputs[jack] };
};

/** The menu at screen point (x, y). title: the input's name. kind: what the input takes; what is of another kind is in a menu of its own. onPick: gets the jack of TRACK IN. */
export function TrackPatchMenu({ x, y, title, kind, onPick, onClose }: { x: number; y: number; title: string; kind: PortKind; onPick(jack: string): void; onClose(): void }) {
  const { fitting, others } = sourcesFor(kind), rest = others.map(entry);
  return (
    <ModuleMenu x={x} y={y} title={`Patch from the track into ${title}`} onClose={onClose} onPick={onPick}
      items={fitting.length ? [...fitting.map(entry), ...subMenu('others', 'Other signals', rest)] : rest} />
  );
}
