// The row of frames under the editor: small pictures to choose, drag to another place, and change with a menu. The one that sounds now is lit.
import { memo, useRef, useState } from 'react';
import { clamp } from '../../core/params';
import { filledAfter, frameMoved, SHAPES, withFrames, withoutFrame } from '../../core/waveEdits';
import { MAX_FRAMES, shapeOf, type Frame } from '../../core/waveFrame';
import { DropMenu } from '../dropMenu';
import { useRaf } from '../hooks';
import type { MenuItem } from '../menuLists';
import { ModuleMenu, subMenu, type ModMenuItem } from '../moduleMenu';
import { pressDrag } from '../tracks/pressDrag';
import type { WaveEdit } from './useWaveEdit';

/** How many frames can be put between two at once. */
const FILLS = [1, 3, 7, 14];
const several = (n: number) => `${n} ${n === 1 ? 'frame' : 'frames'}`;

/** A small picture of a frame. */
const Small = memo(function Small({ frame }: { frame: Frame }) {
  return <svg viewBox="0 -1.1 1 2.2" preserveAspectRatio="none" aria-hidden="true"><polyline points={shapeOf(frame).map(([x, v]) => `${x},${-v}`).join(' ')} /></svg>;
});

/** The row with its buttons. place: where in the table it plays now, from 0 to 1. */
export function FrameRow({ edit, place }: { edit: WaveEdit; place(): number }) {
  const { frames, at } = edit, row = useRef<HTMLDivElement>(null), last = frames.length - 1, room = MAX_FRAMES - frames.length;
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  /** A frame being dragged: from where, and to where it would go. */
  const [moving, setMoving] = useState<{ from: number; to: number } | null>(null);
  const shown = moving ? frameMoved(frames, moving.from, moving.to) : frames, chosen = moving ? moving.to : at;
  useRaf(() => {
    const now = Math.round(place() * last);
    [...(row.current?.children ?? [])].forEach((e, i) => e.classList.toggle('lit', i === now && !moving));
  });
  const move = (from: number, to: number) => { if (to !== from && to >= 0 && to <= last) edit.setFrames(frameMoved(frames, from, to), to, `Moved frame ${from + 1} to place ${to + 1}`); };
  const add = () => edit.setFrames(withFrames(frames, at, [SHAPES[0].frame]), at + 1, 'Added a frame');
  const copy = () => edit.setFrames(withFrames(frames, at, [frames[at]]), at + 1, `Duplicated frame ${at + 1}`);
  const remove = () => edit.setFrames(withoutFrame(frames, at), Math.min(at, last - 1), `Removed frame ${at + 1}`);
  const fill = (n: number) => edit.setFrames(filledAfter(frames, at, n), at, `Put ${several(n)} between frames ${at + 1} and ${at + 2}`);
  const press = (e: React.PointerEvent, i: number) => {
    if (e.button !== 0) return;
    edit.choose(i);
    const now = { to: i };
    pressDrag(e, {
      hold: (x, y) => setMenu({ x, y }),
      move: ev => {
        // Where the pointer is among the places, which stay while what is in them changes
        const places = [...row.current!.children].map(c => c.getBoundingClientRect());
        let least = Infinity;
        places.forEach((r, k) => { const d = Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2)); if (d < least) { least = d; now.to = k; } });
        setMoving({ from: i, to: now.to });
      },
      drop: () => { setMoving(null); move(i, now.to); },
      cancel: () => setMoving(null),
    });
  };
  const key = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (by) {
      e.preventDefault();
      if (e.altKey) move(at, at + by); else edit.choose(clamp(at + by, 0, last));
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && last) { e.preventDefault(); remove(); }
  };
  const fills = FILLS.filter(n => n <= Math.max(1, room)), cannotFill = at === last || !room;
  const items: ModMenuItem[] = [
    { act: 'dup', label: 'Duplicate', disabled: !room },
    { act: 'remove', label: 'Remove', keys: 'Del', disabled: !last },
    { act: 'left', label: 'Move left', keys: 'Alt+←', disabled: !at, sep: true },
    { act: 'right', label: 'Move right', keys: 'Alt+→', disabled: at === last },
    ...subMenu('fill', 'Fill up to the next', fills.map(n => ({ act: `fill${n}`, label: fills.length > 1 ? several(n) : 'Fill up to the next' }))).map(it => ({ ...it, disabled: cannotFill, sep: true })),
  ];
  const pick = (act: string) => { if (act === 'dup') copy(); else if (act === 'remove') remove(); else if (act === 'left') move(at, at - 1); else if (act === 'right') move(at, at + 1); else fill(Number(act.slice(4))); };
  return <>
    <div ref={row} className="wt-frames" role="listbox" aria-label="Frames" aria-orientation="horizontal" tabIndex={0} aria-activedescendant={`wt-frame-${chosen}`} onKeyDown={key}>
      {shown.map((f, i) => (
        <div key={i} id={`wt-frame-${i}`} className={'wt-frame' + (i === chosen ? ' on' : '') + (moving && i === moving.to ? ' moving' : '')} role="option" aria-selected={i === chosen} aria-label={`Frame ${i + 1}`}
          onPointerDown={e => press(e, i)} onContextMenu={e => { e.preventDefault(); edit.choose(i); setMenu({ x: e.clientX, y: e.clientY }); }}><Small frame={f} /><b>{i + 1}</b></div>
      ))}
    </div>
    <div className="wt-bar tools">
      <button disabled={!room} onClick={add} data-tip="Puts a sine after the chosen frame. Choose another shape with Start from." data-tip-title="Add a frame">Add</button>
      <button disabled={!room} onClick={copy} data-tip="Puts a copy after the chosen frame." data-tip-title="Duplicate the frame">Duplicate</button>
      <button disabled={!last} onClick={remove} data-tip="Takes the chosen frame away." data-tip-title="Remove the frame">Remove</button>
      <DropMenu overPage label="Fill up to the next frame" button="Fill between"
        buttonTip={{ tipTitle: 'Fill between', title: 'Puts frames between the chosen one and the next, each a little further from the one towards the other. Two frames drawn with as many points change their shape, as a square that narrows to a pulse.' }}
        entries={() => fills.map((n): MenuItem => ({ key: `${n}`, label: several(n), disabled: cannotFill, onSelect: () => fill(n) }))} />
      <span className="wt-count">{several(frames.length)}{room ? '' : ', the most there can be'}</span>
    </div>
    {menu && <ModuleMenu {...menu} title={`Frame ${at + 1}`} items={items} onPick={pick} onClose={() => setMenu(null)} />}
  </>;
}
