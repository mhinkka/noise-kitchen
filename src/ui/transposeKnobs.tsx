// The Transpose knob and the Note button of the sequencers with pitches of their own (core/transpose.ts).
import { K, T } from './controls';

/** The Transpose knob. */
export const TransposeK = ({ size }: { size?: 'sm' | 'md' }) => <K p="trans" size={size} />;

/** The button that lets the note of the track move the pattern. className: how it looks, as for T. */
export const TrackNoteT = ({ className }: { className?: string }) => <T p="track" className={className} labels={['Note', 'Note']} />;
