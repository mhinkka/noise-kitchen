// The files attached, as chips: over the field while they can still be taken away, and in the question they went with.
import { KIND_NAMES, type FileKind, type PictureType } from '../../core/ai/attachments';

/** A file as its chip shows it: a picture that is at hand also shows itself. */
interface Chip { name: string; kind: FileKind; type?: PictureType; data?: string }

/** A row of files by their names; nothing for none. onRemove: takes one away, for files not sent. */
export function AttachmentChips({ files, onRemove }: { files: readonly Chip[]; onRemove?(name: string): void }) {
  if (!files.length) return null;
  return (
    <ul className="ai-files" aria-label="Attached files">
      {files.map(f => (
        <li key={f.name} data-tip={KIND_NAMES[f.kind]} data-tip-title={f.name}>
          {f.type && f.data && <img src={`data:${f.type};base64,${f.data}`} alt="" />}
          <span>{f.name}</span>
          {onRemove && <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onRemove(f.name)}>×</button>}
        </li>
      ))}
    </ul>
  );
}
