// The Content Security Policy of the built page: the hashes of its inline scripts, where the tag goes, and what it allows.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inlineScripts, policyFor, scriptHash, withCsp } from '../tools/csp';

const PAGE = '<!DOCTYPE html><html><head><meta charset="UTF-8" /><title>T</title></head>'
  + '<body><script type="module" crossorigin>console.log("hi")</script><script src="x.js"></script></body></html>';

/** The value of the policy's meta tag in a page. */
function policyIn(html: string): string {
  const m = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html);
  if (!m) throw new Error('no policy');
  return m[1];
}

describe('the Content Security Policy', () => {
  it('hashes a script as the browser does', () => {
    expect(scriptHash('alert(1)')).toBe(`'sha256-${createHash('sha256').update('alert(1)').digest('base64')}'`);
  });

  it('finds only the inline scripts', () => {
    expect(inlineScripts(PAGE)).toEqual(['console.log("hi")']);
  });

  it('allows the inline scripts by their hashes and refuses everything not named', () => {
    const p = policyFor(['a()']);
    expect(p).toContain(`script-src ${scriptHash('a()')} blob:`);
    expect(p).toMatch(/^default-src 'none';/);
    expect(p).not.toContain('unsafe-eval');
    expect(p).toContain("object-src 'none'");
    // The service worker is a file beside the page
    expect(p).toContain("worker-src 'self' blob:");
  });

  it('lets the page connect to the Claude API alone on the web', () => {
    const connect = /connect-src ([^;]*)/.exec(policyFor([]))![1].split(' ');
    expect(connect).toEqual(['https://api.anthropic.com', 'blob:', 'data:']);
  });

  it('puts the policy after the charset and before everything else, once', () => {
    const html = withCsp(PAGE);
    expect(html.indexOf('Content-Security-Policy')).toBeGreaterThan(html.indexOf('charset'));
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<title>'));
    expect(withCsp('<html><head><title>T</title></head></html>')).toMatch(/<head>\n<meta http-equiv/);
    expect(withCsp(html)).toBe(html);
  });

  // The built page, when there is one: its policy must allow exactly the script it holds
  it.skipIf(!existsSync('dist/index.html'))('matches the script of the built page', () => {
    const html = readFileSync('dist/index.html', 'utf8');
    const scripts = inlineScripts(html);
    expect(scripts.length).toBeGreaterThan(0);
    for (const s of scripts) expect(policyIn(html)).toContain(scriptHash(s));
  });
});
