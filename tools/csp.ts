// The Content Security Policy of the built page: what it may load and connect to, put into index.html as a meta tag
// once the single-file build has inlined the scripts, with each inline script allowed by its hash. See decision 46.
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';

/**
 * The directives of the policy, but for the hashes of the inline scripts, which `withCsp` adds to `script-src`.
 * Each line says why the app needs it; anything not named is refused by `default-src 'none'`.
 */
export const CSP_DIRECTIVES: readonly (readonly [string, string])[] = [
  ['default-src', "'none'"],
  // The app's own inline script (by hash) and the audio worklets it makes from text (blob:). No eval: user scripts run in a worklet.
  ['script-src', 'blob:'],
  // Worklets and workers, where a browser asks this instead of script-src; the service worker, a file beside the page (decision 105).
  ['worker-src', "'self' blob:"],
  // The inlined styles, React's style attributes and the editor's style elements; the Google Fonts stylesheet.
  ['style-src', "'unsafe-inline' https://fonts.googleapis.com"],
  ['font-src', 'https://fonts.gstatic.com'],
  // The icons; pictures made in the page.
  ['img-src', "'self' data: blob:"],
  ['media-src', 'blob: data:'],
  // The assistant talks to Anthropic's API only (decision 48); samples and files come from blob: and data:.
  ['connect-src', 'https://api.anthropic.com blob: data:'],
  ['manifest-src', "'self'"],
  ['object-src', "'none'"],
  ['base-uri', "'none'"],
  ['form-action', "'none'"],
];

/** The CSP source for a script's text: its SHA-256 hash, as the browser works it out. */
export function scriptHash(code: string): string {
  return `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`;
}

/** The inline scripts of a page (those without src), as written between their tags. */
export function inlineScripts(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\bsrc\s*=/i.test(m[1])) out.push(m[2]);
  }
  return out;
}

/** The policy for a page whose inline scripts are these. */
export function policyFor(scripts: readonly string[]): string {
  const hashes = scripts.map(scriptHash).join(' ');
  return CSP_DIRECTIVES.map(([name, value]) => `${name} ${name === 'script-src' && hashes ? `${hashes} ${value}` : value}`).join('; ');
}

/**
 * The page with its policy at the start of its head, after the charset (which must come first), so that it covers every
 * tag that loads something. A page that has one keeps it.
 */
export function withCsp(html: string): string {
  if (/http-equiv=["']?Content-Security-Policy/i.test(html)) return html;
  const tag = `<meta http-equiv="Content-Security-Policy" content="${policyFor(inlineScripts(html))}" />`;
  const head = /<head[^>]*>/i.exec(html);
  if (!head) throw new Error('The page has no <head> to put its Content Security Policy in.');
  const charset = /<meta\s+charset[^>]*>/i.exec(html.slice(head.index));
  const at = charset ? head.index + charset.index + charset[0].length : head.index + head[0].length;
  return html.slice(0, at) + '\n' + tag + html.slice(at);
}

/**
 * The Vite plugin that adds the policy to the built index.html. It runs last, after the single-file plugin has
 * inlined the scripts, so the hashes are of what the browser will run. Only the build gets it: the dev server's
 * hot reload needs what the policy refuses.
 */
export function contentSecurityPolicy(): Plugin {
  return {
    name: 'noise-kitchen-csp',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset' && file.fileName.endsWith('.html') && typeof file.source === 'string') file.source = withCsp(file.source);
      }
    },
  };
}
