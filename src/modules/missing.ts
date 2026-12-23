// MISSING: stands in for a module this app does not know, such as one from a library not installed
// here. It keeps the module's settings and cables (see core/placeholder.ts) and makes no sound.
import { AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import type { ModuleSpec } from '../core/types';

/** Never run: the engine leaves placeholders out (see core/placeholder.ts withoutPlaceholders). */
class MissingAudio extends AudioModule {}

const missing: ModuleSpec = {
  def: { type: 'missing', name: 'MISSING', full: 'Module not installed', hp: 8, color: moduleColor('missing'), params: [], inputs: [], outputs: [] },
  doc: {
    purpose: 'Stands in for a module this app does not know.',
    about: 'This instrument uses a module that is not installed in this browser, for example one from a module library you do not have, or from a newer version of Noise Kitchen. It is kept as a placeholder with its settings and cables, so saving or sharing the instrument loses nothing. It makes no sound.',
    params: {}, inputs: {}, outputs: {},
    usage: ['Install the library the module comes from, then load the instrument again: the module comes back in its place, with its cables.'],
  },
  audio: MissingAudio,
};

export default missing;
