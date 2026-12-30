// The documentation of all views, in the order it is shown (a Registry). See decision 229.
import { DRUMS_GUIDE } from './drumEditor';
import { INSTRUMENT_GUIDE } from './instrumentView';
import { MAIN_GUIDE } from './mainView';
import { ROLL_GUIDE } from './pianoRoll';
import { SAMPLE_GUIDE } from './audioEditor';
import { TRACKS_GUIDE } from './trackView';
import type { ViewGuide, ViewGuideId } from './types';

export { LAUNCH_SECTION } from './trackView';
export type { ViewGuide, ViewGuideId } from './types';

/** All guides. */
export const VIEW_GUIDES: readonly ViewGuide[] = [MAIN_GUIDE, TRACKS_GUIDE, INSTRUMENT_GUIDE, ROLL_GUIDE, DRUMS_GUIDE, SAMPLE_GUIDE];

/** The guide of a view. */
export const guideOf = (id: ViewGuideId): ViewGuide => VIEW_GUIDES.find(g => g.id === id)!;
