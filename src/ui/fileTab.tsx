// The Export / Import tab of the Instrument and Song properties dialogs: a .json file out and in, and the
// same as text to copy and paste.
import { useState } from 'react';
import { plainName } from '../core/fileName';
import { CodeEditor } from './codeEditor';
import { saveFile } from './download';

/** A message at the bottom of a dialog. bad: something went wrong. */
export interface Note { t: string; bad?: boolean }

/** The name of an exported file: what it holds, in plain letters, or else the noun. ending: what the name ends in. */
export const fileName = (n: string, noun: string, ending = '.json') => plainName(n, noun) + ending;

/**
 * noun: what goes in and out, "instrument" or "song". name: its name, for the file's. text: makes the file's
 * text; onImport: takes a file's, or the text pasted; without it things only go out. say: shows a message in the dialog. children: further buttons; options: how files are made, under them.
 */
export function FileTab({ noun, name, about, text, onImport, say, options, children }: {
  noun: string; name: string; about: string; text(): Promise<string>; onImport?(text: string): void; say(n: Note): void; options?: React.ReactNode; children?: React.ReactNode;
}) {
  const [paste, setPaste] = useState('');
  const title = noun[0].toUpperCase() + noun.slice(1);
  const exportFile = async () => {
    const data = await text(), fn = fileName(name, noun);
    try {
      await saveFile(fn, data, 'application/json');
      say({ t: `Exported ${fn}.` });
    } catch {
      say({ t: 'The download was blocked or declined. Use Copy JSON and paste it into a file instead.', bad: true });
    }
  };
  const copy = async () => {
    const data = await text();
    try { await navigator.clipboard.writeText(data); say({ t: `${title} JSON copied to the clipboard.` }); }
    catch { setPaste(data); say({ t: onImport ? 'Copying was blocked, so the JSON is in the box below: select it and copy it yourself.' : 'Copying was blocked. Use Export file instead.', bad: true }); }
  };
  return (
    <>
      <p className="empty">{about}</p>
      <div className="filebtns">
        <button onClick={exportFile}>Export file</button>
        <button onClick={copy}>Copy JSON</button>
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
      {onImport && <><p className="sub">Or paste {noun} JSON</p>
      <CodeEditor className="json-box" language="json" label={`${title} JSON`} value={paste} onChange={setPaste}
        placeholder={`Paste ${noun} JSON here`} />
      <button disabled={!paste.trim()} onClick={() => onImport(paste)}>Load pasted JSON</button></>}
    </>
  );
}
