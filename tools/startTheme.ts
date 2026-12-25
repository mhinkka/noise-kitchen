// A short script at the start of the page that gives it the background of the chosen theme, as the app itself, some megabytes, takes a moment to be read:
// without it a pale theme would start dark. The security policy allows it by its hash, as it does the app's own (tools/csp.ts). See decision 121.
import type { Plugin } from 'vite';
import { MIXED, THEMES } from '../src/core/themes';

/** What the page needs before the app runs, by theme: its background, the colour of its text, and whether it is dark. Mixed is in the styles. */
const looks = Object.fromEntries(THEMES.filter(t => t !== MIXED).map(t => [t.id, [t.colors.bg, t.colors.mute, t.dark ? 'dark' : 'light']]));

/** The script. It must never fail: what it cannot read, or does not know, leaves the page as it is. */
export const START_SCRIPT = `try{var l=${JSON.stringify(looks)}[JSON.parse(localStorage.getItem('modsynth.settings.v1')).theme],s=document.documentElement.style;if(l){s.setProperty('--bg',l[0]);s.setProperty('--mute',l[1]);s.background=l[0];s.colorScheme=l[2]}}catch(e){}`;

/** The Vite plugin that puts it into the head. */
export function startTheme(): Plugin {
  return { name: 'noise-kitchen-start-theme', transformIndexHtml: () => [{ tag: 'script', children: START_SCRIPT, injectTo: 'head-prepend' }] };
}
