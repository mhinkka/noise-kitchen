// The Export / Import tab of the Instrument and Song properties dialogs: a .json file out and in, and
// the same as text on the clipboard.
import { plainName } from '../core/fileName';
import { saveFile } from './download';

/** A message at the bottom of a dialog. bad: something went wrong. */
export interface Note { t: string; bad?: boolean }

/** The name of an exported file: what it holds, in plain letters, or else the noun. ending: what the name ends in. */
export const fileName = (n: string, noun: string, ending = '.json') => plainName(n, noun) + ending;

/**
 * noun: what goes in and out, "instrument" or "song". name: its name, for the file's. text: makes the file's
 * text; onImport: takes a file's; without it things only go out. onCopy: puts it on the clipboard, and returns what to say. say: shows a message in the dialog. children: further buttons; options: how files are made, under them.
 */
export function FileTab({ noun, name, about, text, onImport, onCopy, say, options, children }: {
  noun: string; name: string; about: string; text(): Promise<string>; onImport?(text: string): void; onCopy(): string; say(n: Note): void; options?: React.ReactNode; children?: React.ReactNode;
}) {
  const exportFile = async () => {
    const data = await text(), fn = fileName(name, noun);
    try {
      await saveFile(fn, data, 'application/json');
      say({ t: `Exported ${fn}.` });
    } catch {
      say({ t: 'The download was blocked or declined. Use Copy and paste it into a file instead.', bad: true });
    }
  };
  return (
    <>
      <p className="empty">{about}</p>
      <div className="filebtns">
        <button onClick={exportFile}>Export file</button>
        <button onClick={() => say({ t: onCopy() })}>Copy</button>
        {onImport && <label className="filepick">Import file
          <input type="file" accept=".json,application/json" onChange={async e => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) onImport(await f.text());
          }} />
        </label>}
        {children}
      </div>
      {options}
    </>
  );
}
