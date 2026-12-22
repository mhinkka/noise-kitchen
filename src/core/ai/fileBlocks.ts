// Files attached, as blocks of a message to the API. The messages kept hold only the name of a picture or a PDF file, and its bytes are put
// in as a request is made: the conversation stays small, and every request sends the same bytes, as the API wants its messages unchanged.
// See decision 75.
import type { BetaContentBlockParam, BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { attachmentsText, isBinary, type Attached } from './attachments';

/** Stands before a file's name where its bytes belong. */
const REFERENCE = 'attached:';

/** Files as they go with a question: what is told of all of them, and then the pictures and PDF files, by reference. */
export function fileBlocks(files: readonly Attached[]): BetaContentBlockParam[] {
  if (!files.length) return [];
  return [{ type: 'text', text: attachmentsText(files) }, ...files.filter(isBinary).map((f): BetaContentBlockParam => {
    const data = REFERENCE + f.name;
    return f.kind === 'picture' ? { type: 'image', source: { type: 'base64', media_type: f.type, data } }
      : { type: 'document', title: f.name, source: { type: 'base64', media_type: 'application/pdf', data } };
  })];
}

/** The name of the file a block stands for, or null for any other block. */
function referred(b: BetaContentBlockParam): string | null {
  if ((b.type !== 'image' && b.type !== 'document') || b.source.type !== 'base64') return null;
  return b.source.data.startsWith(REFERENCE) ? b.source.data.slice(REFERENCE.length) : null;
}

/** The blocks of a message, none for one of plain text. */
const blocksOf = (m: BetaMessageParam) => (Array.isArray(m.content) ? m.content as BetaContentBlockParam[] : []);

/** The names of the pictures and PDF files that messages refer to. */
export const filesReferred = (api: readonly BetaMessageParam[]): string[] => api.flatMap(m => blocksOf(m).flatMap(b => referred(b) ?? []));

/** A message with each block that stands for a file made another. */
function replaced(m: BetaMessageParam, by: (block: BetaContentBlockParam, name: string) => BetaContentBlockParam): BetaMessageParam {
  if (!filesReferred([m]).length) return m;
  return { ...m, content: blocksOf(m).map(b => { const name = referred(b); return name === null ? b : by(b, name); }) } as BetaMessageParam;
}

/** The messages with the bytes of their files, to be sent. */
export function withBytes(api: readonly BetaMessageParam[], file: (name: string) => Attached | undefined): BetaMessageParam[] {
  return api.map(m => replaced(m, (b, name) => {
    const f = file(name);
    if (!f || !isBinary(f)) throw new Error(`The file ${name} is not kept any more`);
    return { ...b, source: { ...(b as { source: object }).source, data: f.data } } as BetaContentBlockParam;
  }));
}

/** A message without its files, for one the API refused: else every later question would be refused for them too. */
export const withoutFiles = (m: BetaMessageParam) => replaced(m, (_, name) => ({ type: 'text', text: `(“${name}” could not be read, and is left out.)` }));
