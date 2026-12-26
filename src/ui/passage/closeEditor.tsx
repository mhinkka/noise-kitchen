// The button that closes the piano roll or the recording editor, and says what comes in its place: the instrument, or only the tracks.
import { useSettings } from '../settings';

/** The button. what: the editor it closes, as in "the piano roll". */
export function CloseEditor({ what, onClose }: { what: string; onClose(): void }) {
  const alone = useSettings().view === 'tracks';
  return <button onClick={onClose} title={`Close ${what} and show ${alone ? 'only the tracks' : 'the instrument'} (Esc)`}>{alone ? 'Close' : '← Instrument'}</button>;
}
