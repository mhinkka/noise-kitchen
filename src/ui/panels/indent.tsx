// All that INDENT (modules/indent.ts) has besides the empty space, which the frame draws: the edge that sets its width.
import { usePanel } from '../context';
import { WidthEdge } from '../widthEdge';

/** The panel of INDENT. */
export default function IndentPanel() {
  const { doc } = usePanel().spec;
  return <WidthEdge about={`${doc.purpose} Drag this edge to change how wide it is, and the empty space itself to move it. To remove it, click the space and press Delete.`} />;
}
