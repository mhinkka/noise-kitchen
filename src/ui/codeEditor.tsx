// A code editor built on CodeMirror 6, used wherever the app shows or edits code: SCRIPT's JavaScript
// and the JSON of instrument and library files. It brings syntax colouring, line numbers, bracket
// matching, auto-indent, search, undo, and for JSON a check that marks mistakes where they are.
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { json, jsonParseLinter } from '@codemirror/lang-json';
import { bracketMatching, foldGutter, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { linter, lintGutter } from '@codemirror/lint';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, placeholder as hint } from '@codemirror/view';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { tags as t } from '@lezer/highlight';
import { useEffect, useRef } from 'react';
import { useLatest } from './hooks';
import { currentTheme, useTheme } from './themes';

/** Whether a keyboard event's target is inside a code editor, where keys are for typing, not app shortcuts. */
export const inEditor = (target: EventTarget | null) => !!(target as Element | null)?.closest?.('.cm-editor');

/** The languages the editor colours and checks. */
export type CodeLanguage = 'javascript' | 'json';

/** Colours for the code, in those of the theme. */
const colours = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.operatorKeyword], color: 'var(--accent)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--code-comment)', fontStyle: 'italic' },
  { tag: [t.string, t.special(t.string)], color: 'var(--code-string)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--code-number)' },
  { tag: [t.propertyName], color: 'var(--code-name)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--code-call)' },
  { tag: [t.className, t.typeName], color: 'var(--code-type)' },
  { tag: [t.operator, t.punctuation, t.bracket], color: 'var(--ink-soft)' },
  { tag: t.invalid, color: 'var(--bad-ink)' },
]);

/** The editor's look, matching the dialogs it sits in. */
const look = EditorView.theme({
  '&': { color: 'var(--ink)', backgroundColor: 'var(--well)', border: '1px solid var(--edge)', borderRadius: '6px', fontSize: '13px' },
  '&.cm-focused': { outline: '2px solid color-mix(in srgb,var(--accent) 60%,transparent)', outlineOffset: '1px' },
  '.cm-scroller': { fontFamily: 'ui-monospace, Consolas, monospace', lineHeight: '1.45' },
  '.cm-content': { caretColor: 'var(--accent)' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: 'color-mix(in srgb,var(--accent) 25%,transparent)' },
  '.cm-gutters': { backgroundColor: 'var(--bar)', color: 'var(--mute)', border: 'none', borderRight: '1px solid var(--line)' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb,var(--strong) 3%,transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb,var(--strong) 5%,transparent)', color: 'var(--ink-dim)' },
  '.cm-matchingBracket': { backgroundColor: 'color-mix(in srgb,var(--accent) 20%,transparent)', outline: '1px solid color-mix(in srgb,var(--accent) 40%,transparent)' },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb,var(--code-name) 20%,transparent)' },
  '.cm-panels': { backgroundColor: 'var(--header)', color: 'var(--ink)' },
  '.cm-tooltip': { backgroundColor: 'var(--raised)', border: '1px solid var(--edge)' },
  '.cm-placeholder': { color: 'var(--mute)' },
});

/** Whether the editor's own parts, such as its search bar, are for a dark theme: switched without building the editor again. */
const darkness = new Compartment();

/** Marks JSON mistakes in place; an empty box, waiting for something to be pasted, is not one. */
const checkJson = jsonParseLinter();
const jsonLinter = linter(view => (view.state.doc.toString().trim() ? checkJson(view) : []), { delay: 300 });

/** The language support, and for JSON a check that marks mistakes in place. */
const languageOf = (lang: CodeLanguage): Extension[] =>
  lang === 'json' ? [json(), jsonLinter, lintGutter()] : [javascript()];

/**
 * A CodeMirror editor showing value. onChange gets every edit; without it, or with readOnly, the code
 * can be read and selected but not changed. onRun is called on Ctrl+Enter (⌘+Enter on a Mac). label
 * is the editor's accessible name. Tab indents; Esc then Tab moves on, as in CodeMirror.
 */
export function CodeEditor({ value, onChange, language, label, readOnly, onRun, placeholder, className, autoFocus }: {
  value: string; onChange?(v: string): void; language: CodeLanguage; label: string;
  readOnly?: boolean; onRun?(): void; placeholder?: string; className?: string;
  /** Puts the cursor in the editor when it appears. */
  autoFocus?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // Callbacks are read through refs, so the editor is built once and never rebuilt for a new closure
  const change = useLatest(onChange), run = useLatest(onRun);
  const editable = !readOnly && !!onChange;

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(), highlightActiveLineGutter(), foldGutter(), history(), drawSelection(), indentOnInput(),
          bracketMatching(), closeBrackets(), highlightActiveLine(), highlightSelectionMatches(),
          EditorState.tabSize.of(2),
          keymap.of([
            { key: 'Mod-Enter', run: () => { run.current?.(); return !!run.current; } },
            ...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, indentWithTab,
          ]),
          syntaxHighlighting(colours), look, darkness.of(EditorView.darkTheme.of(currentTheme().dark)), ...languageOf(language),
          EditorState.readOnly.of(!editable), EditorView.editable.of(editable),
          EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
          ...(placeholder ? [hint(placeholder)] : []),
          EditorView.updateListener.of(u => { if (u.docChanged) change.current?.(u.state.doc.toString()); }),
        ],
      }),
    });
    view.current = v;
    if (autoFocus) v.focus();
    return () => { v.destroy(); view.current = null; };
    // Built once per language and mode; value changes are applied below without rebuilding
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, editable, label, placeholder]);

  const { dark } = useTheme();
  useEffect(() => { view.current?.dispatch({ effects: darkness.reconfigure(EditorView.darkTheme.of(dark)) }); }, [dark]);

  // A value set from outside (an example picked, a file read) replaces the text, as one undoable edit
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} className={'code-editor' + (className ? ' ' + className : '')} />;
}
