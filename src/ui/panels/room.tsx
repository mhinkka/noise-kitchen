// The panel of ROOM (modules/room.ts), with a plan of the room drawn to scale.
import { moduleColor } from '../../core/moduleGroups';
import { usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';

/** The size of the drawing, in its own units, and the longest room it shows whole, in metres. */
const W = 160, H = 74, LONGEST = 40;

/** The room from above: larger for a larger one, with thicker walls the more they swallow, the loudspeakers and the ear. */
function Plan() {
  const { mod: { params: { size, dist, damp } } } = usePanel(), color = moduleColor('room');
  // By the square root, so that small rooms can still be seen
  const w = (H - 8) / 0.77 * Math.sqrt(size / LONGEST), h = w * 0.77, x = (W - w) / 2, y = (H - h) / 2;
  const ear = x + 0.7 * w, far = (0.08 + 0.5 * dist) * w;
  return (
    <svg className="scope room-plan" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A room ${size.toFixed(1)} metres long, seen from above`}>
      <rect x={x} y={y} width={w} height={h} rx="1" fill={color} fillOpacity="0.12" stroke={color} strokeWidth={1 + 3 * damp} />
      {[-0.35, 0.35].map(side => <circle key={side} cx={ear - far} cy={H / 2 + side * far} r="2.2" fill={color} />)}
      <circle cx={ear} cy={H / 2} r="2.6" fill="none" stroke="var(--screen-bright)" strokeWidth="1.4" />
    </svg>
  );
}

/** The panel of ROOM. */
export default function RoomPanel() {
  return <>
    <Plan />
    <Knobs cols={3}><K p="size" /><K p="decay" /><K p="dist" /></Knobs>
    <Knobs cols={3}><K p="damp" size="sm" /><K p="predelay" size="sm" /><K p="lowcut" size="sm" /></Knobs>
    <Knobs cols={2}><K p="dry" size="sm" /><K p="wet" size="sm" /></Knobs>
    <Grow />
    <PortRow><Ins cols={3}><J p="l" /><J p="r" /><J p="decay" /></Ins><Outs cols={2}><J p="l" out /><J p="r" out /></Outs></PortRow>
  </>;
}
