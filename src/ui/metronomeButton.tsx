// The metronome in the toolbar: the button switches it on and off, and the arrow beside it opens its menu: the count-in and how long that is, and
// whether it runs all the time.
import { DropMenu } from './dropMenu';
import { type MenuEntry } from './menuLists';
import { getSettings, setSettings, useSettings } from './settings';

/** How long the count-in is, in words. */
const lengthOf = (bars: 1 | 2) => (bars === 2 ? '2 bars' : '1 bar');

/** The menu's entries, read as it opens. */
const entries = (): MenuEntry[] => {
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
      title: 'Clicks also while the song stands still or just plays, not only along with a recording.',
      onSelect: () => setSettings(metronome && metronomeAlways ? { metronomeAlways: false } : { metronome: true, metronomeAlways: true }),
    },
  ];
};

/** The metronome's switch with its menu. */
export function MetronomeButton() {
  const { metronome, metronomeAlways, countIn, countInBars } = useSettings();
  return (
    <span className="recsplit">
      <button className={'tl-metro' + (metronome ? ' on' : '')} aria-pressed={metronome} aria-label="Metronome" onClick={() => setSettings({ metronome: !metronome })}
        title={`Metronome: clicks along with every recording${metronomeAlways ? '. It is set to run all the time, also while nothing is recorded' : ''}. Now ${metronome ? 'on' : 'off'}${countIn ? `, with ${lengthOf(countInBars)} counted in before a recording` : ', without a count-in'}.`}>
        <i className="swled" />
        <svg className="rec-knob" viewBox="0 0 12 12" width="14" height="14" aria-hidden="true"><path d="M4.4 1.5h3.2L9.8 10.5H2.2zM6 8 9.8 2.6" /></svg>
      </button>
      {/* Over the page, so that the look of the toolbar's own buttons does not reach the menu */}
      <DropMenu overPage label="Metronome" buttonLabel="How the metronome runs" buttonClass="rec-more" title="Choose the count-in, and whether the metronome runs all the time" button={null} entries={entries} />
    </span>
  );
}
