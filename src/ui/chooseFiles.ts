// The browser's own dialog for choosing files.

/** Asks for files; none when the user cancels. accept: which to offer, as an input's accept. Call it from a click. */
export function chooseFiles({ accept = '', multiple = false }: { accept?: string; multiple?: boolean } = {}): Promise<File[]> {
  return new Promise(done => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept, multiple });
    input.onchange = () => done([...input.files ?? []]);
    input.oncancel = () => done([]);
    input.click();
  });
}
