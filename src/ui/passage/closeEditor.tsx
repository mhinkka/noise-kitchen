// The button that closes the piano roll or the recording editor: the triangle of the panels that fold, pointing down. Its tooltip says what comes in its
// place: the instrument, or only the tracks.
import { FoldButton } from '../foldStrip';
import { useSettings } from '../settings';

/** The button. what: the editor it closes, as in "the piano roll". */
export function CloseEditor({ what, onClose }: { what: string; onClose(): void }) {
  const alone = useSettings().view === 'tracks';
  return <FoldButton title={what} side="down" keys="Esc" label={`Close ${what}`} tip={`Close ${what} and show ${alone ? 'only the tracks' : 'the instrument'}`} onFold={onClose} />;
}
