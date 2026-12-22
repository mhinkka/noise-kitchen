// Files imported as text at build time with Vite's `?raw`, such as the README the assistant is given (see ui/ai/systemPrompt.ts).
declare module '*?raw' {
  /** The file's text. */
  const text: string;
  export default text;
}

/** A worker built into the page, started from a blob: address. */
declare module '*?worker&inline' {
  const InlineWorker: new () => Worker;
  export default InlineWorker;
}
