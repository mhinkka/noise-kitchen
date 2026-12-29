// The panel of MERGE (modules/merge.ts).
import { Grow, K, Knobs } from '../controls';
import { VoiceJacks } from './voiceJacks';

/** The panel of MERGE. */
export default function MergePanel() { return <><Knobs cols={1}><K p="n" size="sm" /></Knobs><Grow /><VoiceJacks volts="out" joined /></>; }
