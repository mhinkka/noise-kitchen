// The metronome in the toolbar: the button switches it on and off, and the arrow beside it opens its menu: the count-in and how long that is, and
// whether it runs all the time. While it does, a button beside Record captures what was just played.
import { DropMenu } from './dropMenu';
import { type MenuEntry } from './menuLists';
import { getSettings, setSettings, useSettings } from './settings';
import type { Capture } from './useCapture';

/** What capturing does, for the button and the menu. */
const CAPTURE = 'Writes what you just played into the song, as if you had recorded it: back to the last silence of two bars. Played along with the song, it goes where you heard it; with the song stopped, into the next empty bars of the track.';

/** How long the count-in is, in words. */
const lengthOf = (bars: 1 | 2) => (bars === 2 ? '2 bars' : '1 bar');

/** The menu's entries, read as it opens. */
const entries = ({ on, ready, run, clear }: Capture): MenuEntry[] => {
  const { metronome, metronomeAlways, countIn, countInBars } = getSettings();
  return [
    {
      key: 'countin', label: 'Count-in', on: countIn, tipTitle: 'Before a recording',
      title: `Clicks ${lengthOf(countInBars)} before a recording starts, of any kind: notes, knobs or the microphone, in the song, the piano roll or the grid of clips to launch. The edges of the page flash red as the recording begins. When off, a recording starts at once.`,
      onSelect: () => setSettings({ countIn: !countIn }),
    },
    {
      kind: 'sub', key: 'length', label: 'Length of the count-in', badge: lengthOf(countInBars), sep: true,
      items: ([1, 2] as const).map(bars => ({ key: `${bars}`, label: lengthOf(bars), cur: countInBars === bars, onSelect: () => setSettings({ countInBars: bars, countIn: true }) })),
    },
    {
      key: 'always', label: 'Always on', on: metronome && metronomeAlways, tipTitle: 'Click all the time',
      title: 'Clicks also while the song stands still or just plays. What you play on the keys meanwhile is kept for ten minutes, so that you can capture a good take afterwards, without having pressed Record. On a track with R and the microphone on, a recording starts by itself once the microphone hears you.',
      onSelect: () => setSettings(metronome && metronomeAlways ? { metronomeAlways: false } : { metronome: true, metronomeAlways: true }),
    },
    { key: 'capture', label: 'Capture what I played', keys: 'Ctrl+Enter', disabled: !on || !ready, tipTitle: 'Capture', title: on ? CAPTURE : `${CAPTURE} It needs Always on.`, onSelect: run },
    {
      key: 'clear', label: 'Clear what is kept', disabled: !on || !ready, tipTitle: 'Start afresh',
      title: 'Forgets what you have played until now, so that Capture takes only what you play from here on. The song does not change. This cannot be undone.', onSelect: clear,
    },
  ];
};

/** The metronome's switch with its menu. */
export function MetronomeButton({ capture }: { capture: Capture }) {
  const { metronome, metronomeAlways, countIn, countInBars } = useSettings();
  return (
    <span className="recsplit">
      <button className={'tl-metro' + (metronome ? ' on' : '')} aria-pressed={metronome} aria-label="Metronome" onClick={() => setSettings({ metronome: !metronome })}
        title={`Metronome: clicks along with every recording${metronomeAlways ? '. It is set to run all the time, also while nothing is recorded' : ''}. Now ${metronome ? 'on' : 'off'}${countIn ? `, with ${lengthOf(countInBars)} counted in before a recording` : ', without a count-in'}.`}>
        <i className="swled" />
        <svg className="rec-knob" viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M4.4 1.5h3.2L9.8 10.5H2.2zM6 8 9.8 2.6" /></svg>
      </button>
      {/* Over the page, so that the look of the toolbar's own buttons does not reach the menu */}
      <DropMenu overPage label="Metronome" buttonLabel="How the metronome runs" buttonClass="rec-more" title="Choose the count-in, and whether the metronome runs all the time" button={null} entries={() => entries(capture)} />
    </span>
  );
}

/** Captures what was just played. It stands there only while that is kept. */
export function CaptureButton({ capture: { ready, run } }: { capture: Capture }) {
  return (
    <button disabled={!ready} onClick={run} aria-label="Capture what I played" title={`Capture (Ctrl+Enter). ${CAPTURE}${ready ? '' : ' Nothing has been played yet.'}`}>
      <svg className="rec-knob" viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M3.6 1.4H1.4v2.2M8.4 1.4h2.2v2.2M3.6 10.6H1.4V8.4M8.4 10.6h2.2V8.4" /><circle cx="6" cy="6" r="2" fill="currentColor" stroke="none" /></svg>
    </button>
  );
}
