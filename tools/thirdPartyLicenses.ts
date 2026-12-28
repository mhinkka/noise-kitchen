// The license of the app and those of the libraries built into it, as one Markdown text. vite.config.ts puts it into the page
// itself, since most of them ask that their notice goes with every copy, and the page is one file that may be copied alone.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A library the app uses, with the name of its license and the text that came with it. */
export interface Library { name: string; version: string; license: string; text: string }

/** What the lock file says of a package. */
interface Locked { version: string; dev?: boolean }

const read = (...path: string[]) => readFileSync(join(...path), 'utf8').replace(/\r\n/g, '\n').trim();

/**
 * What is said of a library that ships no license text of its own: where its license is. The text is not made up here, and
 * a library missing from this list makes the licenses test fail, so that a new one is looked at.
 */
const NO_TEXT: Record<string, string> = {
  standardwebhooks: 'This package ships no license text. Its package.json names the MIT License; its source, ' +
    '[github.com/standard-webhooks/standard-webhooks](https://github.com/standard-webhooks/standard-webhooks), is under the Apache License, ' +
    'Version 2.0, whose text is given here with @anthropic-ai/sdk. It comes with the Claude SDK, which the app uses only when you give it a key.',
};

/** Every library the app needs when it runs, from the lock file of the project in the folder root. Packages of types only leave nothing in the build. */
export function librariesOf(root: string): Library[] {
  const { packages } = JSON.parse(read(root, 'package-lock.json')) as { packages: Record<string, Locked> };
  return Object.entries(packages).filter(([path, p]) => path && !p.dev && !path.includes('node_modules/@types/') && existsSync(join(root, path))).map(([path, p]) => {
    const file = readdirSync(join(root, path)).find(f => /^(licen[sc]e|copying)/i.test(f));
    return {
      name: path.replace(/.*node_modules\//, ''), version: p.version,
      license: (JSON.parse(read(root, path, 'package.json')) as { license?: string }).license ?? '',
      text: file ? read(root, path, file) : NO_TEXT[path.replace(/.*node_modules\//, '')] ?? '',
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/** A text as it is, whatever is in it. */
const verbatim = (text: string) => `~~~~~~\n${text}\n~~~~~~`;

/** The MP3 encoder, whose license asks for more than a notice: that the reader is told of it, both license texts, and a way to use another version of it. */
const LAMEJS = '@breezystack/lamejs';

/** The one example song whose notes are not in the public domain. Descriptions of songs have no links, so those its license asks for are here. */
const CANON = 'The notes of the example song *Canon in D* are from [Canon per 3 Violini e Basso](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2047), ' +
  'edited by Michael Fischer v. Mollard for the Mutopia Project, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They were converted from MIDI, and the last note is held longer.';

/** All the licenses, for the app's license dialog. repo: where the app's own source code is. */
export function licenseText(root: string, repo: string) {
  const all = librariesOf(root), lame = all.find(l => l.name === LAMEJS), others = all.filter(l => l !== lame);
  return [
    `Noise Kitchen itself is licensed under the [GNU Affero General Public License](${repo}/blob/main/LICENSE), version 3 or later, with an exception: what you make with it is yours. Its [source code](${repo}) is public. The exact words are here, and the license itself is at the end.`,
    verbatim(read(root, 'NOTICE')),
    `It is built with the libraries below, which belong to their authors and keep their own licenses.`,
    CANON,
    ...(lame ? [
      `## ${lame.name} ${lame.version} (${lame.license})`,
      'Makes the MP3 files. It is a JavaScript version of [LAME](https://lame.sourceforge.io), and is used here unchanged, under the GNU Lesser General Public License, version 3. ' +
      `Its source code is at [gideonstele/lamejs](https://github.com/gideonstele/lamejs) and [on npm](https://www.npmjs.com/package/${lame.name}/v/${lame.version}). ` +
      `You may change it and use your own version in Noise Kitchen: get [the app’s source code](${repo}), replace the library, and build the app as its README says. ` +
      'The texts of the GNU licenses are at the end.',
      verbatim(lame.text),
    ] : []),
    ...others.flatMap(l => [`## ${l.name} ${l.version} (${l.license})`, verbatim(l.text)]),
    ...(lame ? ['LGPL-3.0', 'GPL-3.0'].flatMap(id => [`## ${id === 'GPL-3.0' ? 'GNU General Public License' : 'GNU Lesser General Public License'}, version 3`, verbatim(read(root, 'tools', 'licenses', id + '.txt'))]) : []),
    '## GNU Affero General Public License, version 3', verbatim(read(root, 'LICENSE')),
  ].join('\n\n');
}
