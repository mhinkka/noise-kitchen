// Reading the operations a tool of the assistant is given: a list of objects, each named in "op", whose fields are read with their checks
// and whose unknown fields are refused, as a misspelt field would otherwise be ignored. Shared by edit_song, edit_instrument and library.
import { ToolInputError } from './toolInput';

/** Reads one operation's fields, each checked, and refuses fields it does not take (a misspelt field would otherwise be ignored). */
export class Fields {
  readonly #used = new Set<string>(['op']);

  constructor(private readonly o: Record<string, unknown>, private readonly where: string) {}

  /** Whether a field was given. */
  has(k: string) { return this.o[k] !== undefined && this.o[k] !== null; }

  /** A field as given, for one whose checks depend on more than its type (a pitch, a knob's value). */
  raw(k: string): unknown { this.#used.add(k); return this.o[k]; }

  #fail(k: string, what: string): never { throw new ToolInputError(`${this.where}: “${k}” must be ${what}.`); }

  str(k: string): string {
    this.#used.add(k);
    const v = this.o[k];
    if (typeof v !== 'string') this.#fail(k, 'a string');
    return v;
  }
  optStr(k: string): string | undefined { return this.has(k) ? this.str(k) : undefined; }

  num(k: string, min: number, max: number): number {
    this.#used.add(k);
    const v = this.o[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) this.#fail(k, `a number from ${min} to ${max}`);
    return v;
  }
  optNum(k: string, min: number, max: number): number | undefined { return this.has(k) ? this.num(k, min, max) : undefined; }

  /** A whole number, such as one that counts bars. */
  whole(k: string, min: number, max: number): number {
    const v = this.num(k, min, max);
    if (!Number.isInteger(v)) this.#fail(k, 'a whole number');
    return v;
  }

  optWhole(k: string, min: number, max: number): number | undefined { return this.has(k) ? this.whole(k, min, max) : undefined; }

  optBool(k: string): boolean | undefined {
    if (!this.has(k)) return undefined;
    this.#used.add(k);
    if (typeof this.o[k] !== 'boolean') this.#fail(k, 'true or false');
    return this.o[k] as boolean;
  }

  list(k: string): unknown[] {
    this.#used.add(k);
    const v = this.o[k];
    if (!Array.isArray(v)) this.#fail(k, 'a list');
    return v;
  }
  strings(k: string): string[] {
    const v = this.list(k);
    if (!v.every(x => typeof x === 'string')) this.#fail(k, 'a list of strings');
    return v as string[];
  }
  object(k: string): Record<string, unknown> | undefined {
    if (!this.has(k)) return undefined;
    this.#used.add(k);
    const v = this.o[k];
    if (typeof v !== 'object' || Array.isArray(v)) this.#fail(k, 'an object');
    return v as Record<string, unknown>;
  }

  /** Refuses the fields given that this operation did not read; one given as null counts as left out. */
  done() {
    const extra = Object.keys(this.o).filter(k => !this.#used.has(k) && this.has(k));
    if (extra.length) throw new ToolInputError(`${this.where} takes no ${extra.map(k => `“${k}”`).join(', ')}.`);
  }
}

/** Each operation as an object with its name in `op`, with a reader of its fields. */
export function operationsOf(ops: unknown): { op: string; f: Fields; given: object }[] {
  if (!Array.isArray(ops) || !ops.length) throw new ToolInputError('“operations” must be a list of at least one operation.');
  return ops.map((o, i) => {
    if (!o || typeof o !== 'object' || Array.isArray(o) || typeof (o as { op?: unknown }).op !== 'string') {
      throw new ToolInputError(`Operation ${i + 1} must be an object with its name in “op”.`);
    }
    const op = (o as { op: string }).op;
    return { op, given: o, f: new Fields(o as Record<string, unknown>, `Operation ${i + 1} (${op})`) };
  });
}
