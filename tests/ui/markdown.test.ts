// Markdown in instrument descriptions: built-in descriptions follow the house style (docs/recipes.md),
// and text from other people (share links, files) cannot run code or load pictures.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown } from '../../src/ui/markdown';
import { PRESETS } from '../../src/presets';
import { EXAMPLE_SONGS } from '../../src/songs';

/** The HTML a description becomes, without its wrapper. */
const html = (text: string) => renderToStaticMarkup(createElement(Markdown, { text })).replace(/^<div class="md">|<\/div>$/g, '');

describe('Markdown descriptions', () => {
  it('draws formatting, lists and headings', () => {
    expect(html('# Title\n\n**bold** and *italic*\n\n- one\n- two')).toBe(
      '<h1>Title</h1>\n<p><strong>bold</strong> and <em>italic</em></p>\n<ul>\n<li>one</li>\n<li>two</li>\n</ul>');
  });

  it('keeps a single line break, as typed', () => {
    expect(html('a\nb')).toBe('<p>a<br/>\nb</p>');
  });

  it('opens links in a new tab, without telling the other site where they came from', () => {
    expect(html('[site](https://example.com)')).toBe('<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">site</a></p>');
  });

  it('never draws raw HTML as HTML, script links or pictures', () => {
    const out = html('<script>alert(1)</script> <b onclick="x()">b</b>\n\n[x](javascript:alert(1)) ![p](https://example.com/p.png)');
    // Raw HTML shows as text, escaped; it never becomes an element
    expect(out).not.toMatch(/<script|<b[ >]|<img|href="javascript:/i);
    expect(out).toContain('&lt;script&gt;');
  });

  it('are well formed and in the house style in every built-in instrument and song', () => {
    for (const { name, desc } of [...PRESETS, ...EXAMPLE_SONGS.map(s => ({ name: s.name, desc: s.make().desc ?? '' }))]) {
      const out = html(desc);
      expect(out, name).toMatch(/^<p>/); // it opens with a plain summary
      // Every mark was read: none is left over as text
      expect(out.replace(/<[^>]+>/g, ''), name).not.toMatch(/\*\*|__|`/);
      // No headings, links, code or pictures: the tooltip is narrow (see docs/recipes.md)
      expect(out, name).not.toMatch(/<(h\d|a|code|pre|img|blockquote|hr)[ >/]/);
      // The section labels are always bold
      expect(out.replace(/<strong>(Play|Try):<\/strong>/g, ''), name).not.toMatch(/\b(Play|Try):/);
    }
  });
});
