// Virtual jacks: inputs that a module does not have, drawn while its track or the song plays it, with the voltages that would make it play the same
// by cable (audio/fedSignal.ts). Nothing can be plugged into them. Inputs that a module does have are lit in the same way by themselves.
import { useRef } from 'react';
import type { AudioModule } from '../audio/AudioModule';
import { strengthOf, voltText } from '../audio/fedSignal';
import type { FeedKind } from '../core/songFeeds';
import { useAudio, usePanel } from './context';
import { Ins, JackFace } from './controls';
import { useRaf } from './hooks';

/** The voltage at which a jack is lit all the way, as the real ones are. */
const FULL = 5;

/** The jacks for each kind of feed, by the name the module's audio knows them by: a label, how many decimals its voltage has, and what it is. */
const JACKS: Partial<Record<FeedKind, readonly (readonly [id: string, label: string, digits: number, about: string])[]>> = {
  notes: [
    ['gate', 'Gate', 0, '10 V while a note sounds. It drops for a moment before each new note.'],
    ['voct', 'V/Oct', 2, 'The pitch of the notes, 1 V per octave, with 0 V at C4. Glide, bends and vibrato are added after this.'],
    ['vel', 'Vel', 1, 'How hard the notes are struck, 0 to 10 V.'],
    ['bend', 'Bend', 1, 'The pitch wheel, or the Pitch bend lane of the track’s clips, −5 to +5 V.'],
    ['mod', 'Mod', 1, 'The modulation wheel, or the Modulation lane of the track’s clips, 0 to 10 V.'],
  ],
  tempo: [['clk', 'Clk', 0, 'A pulse of 10 V for every step, while the song plays.']],
};

/** The row of virtual jacks for one kind of feed. Draws nothing while the module does not get it. */
export function VirtualJacks({ kind }: { kind: FeedKind }) {
  const { spec: { def }, feeds } = usePanel(), audio = useAudio<AudioModule>(), els = useRef(new Map<string, HTMLElement>());
  const feed = feeds?.find(f => f.kind === kind), jacks = JACKS[kind];
  useRaf(() => els.current.forEach((el, id) => {
    const s = audio()?.fed(id), digits = jacks!.find(j => j[0] === id)![2];
    const live = `Now: ${s ? s.all ?? voltText(s.volts, digits) : 'nothing yet'}`;
    if (el.dataset.tipLive === live) return;
    el.dataset.tipLive = live;
    el.style.setProperty('--sig', String(s ? Math.min(1, strengthOf(s) / FULL) : 0));
  }));
  if (!feed || !jacks) return null;
  return (
    <Ins cols={jacks.length}>
      {jacks.map(([id, label, , about]) => (
        <div key={id} className="jack fed vjack" ref={el => { if (el) els.current.set(id, el); else els.current.delete(id); }}
          data-tip={`${about} ${feed.text} This jack only shows what comes: no cable goes here.`} data-tip-title={`${def.name} ${label}: virtual input`} data-tip-hold="">
          <span>{label}</span>
          <div className="jk" role="img" aria-label={`${def.name} ${label} virtual input`}><JackFace /></div>
        </div>
      ))}
    </Ins>
  );
}
