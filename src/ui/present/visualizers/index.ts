// The visualizers of the Present view (Registry). A new one goes here and in core/visualizers.ts.
import type { VisualizerId } from '../../../core/visualizers';
import { Aurora } from './aurora';
import { Bars } from './bars';
import { Lights } from './lights';
import type { Visualizer } from './visualizer';
import { Stars } from './stars';

/** Makes each scene. */
export const VISUALIZER_MAKERS: Readonly<Record<VisualizerId, () => Visualizer>> = {
  aurora: () => new Aurora(), lights: () => new Lights(), stars: () => new Stars(), bars: () => new Bars(),
};
