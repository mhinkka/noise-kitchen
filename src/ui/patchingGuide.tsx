// The patching guide beside the rack: five steps to patch a classic voice, each ticked off as soon as
// its cables are in the rack, then tips on patching, knobs and keys.
import { flatten } from '../core/subpatch';
import type { Cable, ModType, Patch } from '../core/types';

/**
 * Whether the patch, sub-patches opened up, has a cable from a module of type ft (one of the ports fps)
 * to port tp of a module of type tt. extra can ask more of the cable.
 */
const has = (patch: Patch, ft: ModType, fps: string[], tt: ModType, tp: string, extra?: (c: Cable, flat: Patch) => boolean) => {
  const p = flatten(patch); // modules inside sub-patches still count
  const type = (id: string) => p.modules.find(m => m.id === id)?.type;
  return p.cables.some(c => type(c.from.m) === ft && fps.includes(c.from.p) && type(c.to.m) === tt && c.to.p === tp && (!extra || extra(c, p)));
};

/** The patching guide panel for the given patch. onHide: the close button was pressed. */
export function PatchingGuide({ patch, onHide }: { patch: Patch; onHide(): void }) {
  const steps = [
    { t: 'Generate the tone', d: 'Patch VCO Saw (or Sqr) into the VCF In. The filter will sculpt the raw, bright waveform.', ok: has(patch, 'vco', ['saw', 'sqr'], 'vcf', 'in') },
    { t: 'Control the volume', d: 'Patch VCF LPF into VCA In, then VCA Out into AUDIO L.', ok: has(patch, 'vcf', ['lpf'], 'vca', 'in') && (has(patch, 'vca', ['out'], 'audio', 'l') || has(patch, 'vca', ['out'], 'audio', 'r')) },
    { t: 'Trigger the envelope', d: 'Patch the Gate output of KEYS (or SEQ-8) into ADSR Gate. Also patch KEYS V/Oct into VCO V/Oct so the keys set the pitch.', ok: has(patch, 'keys', ['gate'], 'adsr', 'gate') || has(patch, 'seq', ['gate'], 'adsr', 'gate') },
    { t: 'Shape attack, sustain and release', d: 'Patch ADSR Env into VCA CV. The four ADSR knobs now shape how each note fades in, holds and fades out.', ok: has(patch, 'adsr', ['env'], 'vca', 'cv') },
    {
      t: 'Automate the treble', d: 'Drag a second cable from ADSR Env into the VCF Cut input, then turn up the small VCF Cut CV knob so the envelope sweeps the filter open with every note.',
      ok: has(patch, 'adsr', ['env'], 'vcf', 'cutoff', (c, flat) => (flat.modules.find(m => m.id === c.to.m)?.params.cv ?? 0) > 0.05),
    },
  ];
  const done = steps.filter(s => s.ok).length;
  return (
    <aside className="guide" id="guide" aria-label="Patching guide">
      <button className="close guide-close" aria-label="Hide guide" title="Hide the guide (Settings, the cog in the toolbar, brings it back)" onClick={onHide}>×</button>
      <h2>Patch a classic subtractive voice</h2>
      <p className="lead">Play with your computer keyboard (A to ' , sharps on W E T Y U O P) or click the KEYS module, and turn knobs while notes ring.{flatten(patch).modules.some(m => m.type === 'seq') && ' Press Run on SEQ-8 to let it play by itself.'}</p>
      <div className="meter" aria-label={`${done} of 5 steps patched`}><span style={{ width: `${done * 20}%` }} /></div>
      <ol>
        {steps.map((s, i) => (
          <li key={i} className={s.ok ? 'ok' : ''}>
            <b>{s.t}</b>
            <span>{s.d}</span>
          </li>
        ))}
      </ol>
      <h3>Patching</h3>
      <ul className="tips">
        <li>Drag from an empty jack to another to patch a cable. Outputs sit on dark plates.</li>
        <li>Drag a plugged jack to move that end of its newest cable to another jack; the other end stays put. Let go anywhere else, or press Esc, and the end snaps back to where it was.</li>
        <li>Ctrl or ⌘ drag from a plugged jack to add another cable there; on a touch screen, hold your finger on the jack for half a second, until it pulses, then drag. Every jack can take several cables: an output feeds them all, and an input adds up what arrives (a gate input opens while any of its gates is high).</li>
        <li>Click a cable to give it the next colour, or right-click it (or hold a finger on it) to pick one. Click Cables over the rack to hide every cable but its plugs, and again to bring them back.</li>
        <li>Right-click a jack to unplug it, or double-click a cable. On a touch screen, double-tap a plugged jack to pull out its newest cable, or double-tap a cable to remove it. Undo brings it back.</li>
        <li>Drag knobs up and down, Shift for fine, double-click to reset. The mouse wheel works too.</li>
        <li>Right-click a knob, press Enter on it, or hold a finger on it, to type an exact value such as 440, 1.2 kHz or 250 ms. The same box resets the knob and has MIDI learn: press it, then move a knob or slider on your MIDI controller to play that knob from it. A small badge shows the controller number.</li>
        <li>Thick cables are polyphonic: they carry several voices at once. Patch KEYS or MIDI-CV P V/O and P Gate into a VCO and an ADSR, and those modules, and the VCF, VCA, FOLD, RING, SLEW and QUANT after them, play every voice. A thin cable into them reaches all voices; a thick one into any other module is summed.</li>
        <li>The Add module panel, at the left of the rack, has a search box: type a module’s name, or what you want it to do, such as “reverb”, “drum” or “echo”, and press Enter to add the first match.</li>
        <li>Drag a module by its name to move it in the rack: it follows the pointer, and the others make room where it will land. Esc puts it back. Click the name to select the module; Shift-click adds more. Drag a rectangle across the empty rack to select every module it touches (on a touch screen, rest a finger on the empty rack first). Dragging a selected module carries the whole selection.</li>
        <li>Hover over a jack to see the signal on it right now, in volts (on a touch screen, tap the jack; the next touch closes it). Modules of one family share a colour: reds make sound, blues filter and shape it, purples modulate, greens are effects.</li>
        <li>Ctrl+E bypasses the selected modules, or the module menu does: effects and filters let their input pass straight through, other modules go silent. The CPU meter in the toolbar shows how heavy the rack is; click it for the heaviest modules.</li>
        <li>Copy selected modules with Ctrl+C and paste them after the selection with Ctrl+V; Ctrl+D duplicates them. Add Shift to bring their input cables along: the copies then listen to the same sources. Cables between copied modules always come along. Delete removes the selection.</li>
        <li>Right-click a module name, or hold a finger on it, for a menu that does the same, and also Initialize (every knob back to its default) and Randomize (new random settings; undo if you don’t like them).</li>
        <li>Zoom the rack from 25% to 200% with the − and + buttons, Ctrl or ⌘ with the mouse wheel, or a two-finger pinch on a touch screen. Click the percentage to go back to 100%.</li>
        <li>Undo with Ctrl+Z (up to 200 steps) and redo with Ctrl+Y, or use the buttons. A whole knob turn or cable move is one step.</li>
      </ul>
    </aside>
  );
}
