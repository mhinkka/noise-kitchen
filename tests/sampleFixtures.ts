// A sub-patch around a patch, for tests of what is found inside one.
import type { ModuleState, Patch } from '../src/core/types';

/** A SUB module named Inner that holds the patch and shows nothing of it. */
export const emptySub = (patch: Patch): ModuleState => ({ id: 'sub1', type: 'sub', params: {}, sub: { name: 'Inner', patch, ins: [], outs: [], knobs: [] } as unknown as ModuleState['sub'] });
