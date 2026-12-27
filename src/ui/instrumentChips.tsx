// The instruments a song plays, drawn as a row of chips in its tooltip: one per track, in the track's
// colour, with a bar in the colour of the instrument's category, each carrying that instrument's own tooltip (description and modules), which the page's tooltip
// opens beside it when the pointer is on the chip. The counterpart of moduleChips.tsx for songs.
import { gmLabel } from '../core/generalMidi';
import type { InstrumentUse } from '../core/songInstruments';
import { TIP_MODULES, tipModules } from './moduleChips';
import { TIP_OPENS, tipOpens, type SongRef } from './properties/tipOpens';
import { TIP_MARKDOWN } from './tooltip';

/** The chips for a song's instruments, labelled with their tracks' names. of: the song, for a click on a chip to open the properties of its instrument. */
export function InstrumentChips({ uses, of }: { uses: readonly InstrumentUse[]; of?: SongRef }) {
  return (
    <div className="modchips instchips">
      {uses.map((u, i) => (
        <i key={i} className="modchip instchip" style={{ '--mc': u.color } as React.CSSProperties} {...chipTip(u, of)}>
          {u.track === u.name ? <>{bar(u)}{u.name}</> : <>{u.track}<small>{bar(u)}{u.name}</small></>}
        </i>
      ))}
    </div>
  );
}

/** The bar in the instrument's colour, before its name. */
const bar = (u: InstrumentUse) => <i className="pm-bar pm-inline" style={{ background: u.tint }} />;

/** A chip's tooltip attributes: the instrument's name, its General MIDI program, its description as Markdown, and its modules. */
function chipTip(u: InstrumentUse, of?: SongRef) {
  return {
    'data-tip': u.desc ?? '', 'data-tip-title': u.name, 'data-tip-sub': u.gm ? gmLabel(u.gm) : undefined, [TIP_MARKDOWN]: '',
    ...(of ? { [TIP_OPENS]: tipOpens({ instrument: 'in', of, at: u.at }) } : {}),
    ...(u.modules.length ? { [TIP_MODULES]: tipModules(u.modules) } : {}),
  };
}

/** The data attribute that hands a song's instruments to the page's tooltip, beside data-tip. */
export const TIP_INSTRUMENTS = 'data-tip-insts';

/** The instrument list as that attribute's value. */
export const tipInstruments = (uses: readonly InstrumentUse[]) => JSON.stringify(uses);

/** The instrument list an element hands to the tooltip, or null when it has none (or it is damaged). */
export function readTipInstruments(el: HTMLElement): InstrumentUse[] | null {
  const raw = el.getAttribute(TIP_INSTRUMENTS);
  if (!raw) return null;
  try { const x = JSON.parse(raw); return Array.isArray(x) && x.length ? x : null; } catch { return null; }
}
