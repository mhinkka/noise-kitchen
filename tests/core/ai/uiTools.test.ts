import { describe, expect, it } from 'vitest';
import { ToolInputError } from '../../../src/core/ai/toolInput';
import { planTransport, planUi, transportText, uiStepsText, uiTools, type SettingRule, type UiWorld } from '../../../src/core/ai/uiTools';
import { makeModule } from '../../../src/core/patch';
import { addTrack, makeClip, putClip, songFromPatch, type Song } from '../../../src/core/song';
import { makeSub } from '../../../src/core/subpatch';
import { SubPath } from '../../../src/core/subPath';
import type { ModType, Patch } from '../../../src/core/types';

const rack: Patch = { name: 'Lead', modules: [makeModule('vco', 'vco1'), makeModule('vcf', 'vcf1'), makeModule('vca', 'vca1')], cables: [] };
const withSub = makeSub(rack, ['vcf1', 'vca1'], 'Tone', 'sub1');
const one = songFromPatch(withSub);
const song: Song = addTrack({ ...one, tracks: [{ ...one.tracks[0], clips: [{ id: 'k1', kind: 'notes', start: 0, length: 4, notes: [] }] }] },
  { name: 'Drums', modules: [makeModule('vco', 'osc')], cables: [] });
const world: UiWorld = {
  song, shownTrack: song.tracks[0].id, path: SubPath.ROOT,
  moduleType: k => (['vcf', 'vco'].includes(k.toLowerCase()) ? k.toLowerCase() as ModType : undefined),
};
const RULES: Record<string, SettingRule> = {
  showCpu: { kind: 'bool', about: 'the meter' },
  cableOpacity: { kind: 'range', min: 0.2, max: 1, about: 'opacity' },
  timelineSnap: { kind: 'choice', values: ['beat', 'bar'], about: 'snap' },
};
const plan = (input: unknown, w: Partial<UiWorld> = {}) => planUi(input, { ...world, ...w }, RULES);
const fails = (input: unknown, message: RegExp, w: Partial<UiWorld> = {}) => {
  expect(() => plan(input, w)).toThrow(ToolInputError);
  expect(() => plan(input, w)).toThrow(message);
};

describe('set_ui', () => {
  it('is defined with every part and the settings it may change', () => {
    const [ui, transport] = uiTools(RULES);
    expect([ui.name, transport.name]).toEqual(['set_ui', 'transport']);
    expect(Object.keys((ui.input_schema as { properties: object }).properties)).toEqual([
      'view', 'mixer', 'launch', 'present', 'track', 'subPatch', 'selectModules', 'showModule', 'pianoRoll', 'modulePalette', 'instrumentPalette', 'rackZoom', 'settings', 'dialog', 'helpModule',
    ]);
    expect((ui.input_schema as { properties: { settings: { description: string } } }).properties.settings.description).toContain('timelineSnap ("beat", "bar"): snap');
  });

  it('plans the parts in a fixed order, whatever the order given', () => {
    const steps = plan({ dialog: 'settings', showModule: 'vco1', view: 'split', mixer: true });
    expect(steps.map(s => s.do)).toEqual(['view', 'mixer', 'show', 'dialog']);
  });

  it('finds the track by name, and checks modules against the rack it will show', () => {
    const osc = song.tracks[1].instrument.modules[0].id;
    expect(plan({ track: 'drums', showModule: osc })).toEqual([{ do: 'track', id: song.tracks[1].id }, { do: 'show', id: osc }]);
    fails({ showModule: osc }, /no module .*VCO \(vco1\)/);
    fails({ track: 'Bass' }, /no track “Bass”.*Lead.*Drums/);
  });

  it('opens a sub-patch by its path, and checks modules inside it', () => {
    const steps = plan({ subPatch: ['sub1'], selectModules: ['vcf1'] });
    expect(steps[0]).toMatchObject({ do: 'subPatch' });
    expect((steps[0] as { path: SubPath }).path.ids).toEqual(['sub1']);
    expect(steps[1]).toEqual({ do: 'select', ids: ['vcf1'] });
    fails({ subPatch: ['vco1'] }, /not a sub-patch in the rack/);
    fails({ selectModules: ['vco1'] }, /no module “vco1”/, { path: SubPath.of(['sub1']) });
    expect(plan({ subPatch: [] })[0]).toMatchObject({ do: 'subPatch', path: SubPath.ROOT });
  });

  it('opens a notes clip in the piano roll, and closes it', () => {
    expect(plan({ pianoRoll: 'k1' })).toEqual([{ do: 'roll', clip: 'k1' }]);
    expect(plan({ pianoRoll: 'close' })).toEqual([{ do: 'roll', clip: null }]);
    const rec = { ...makeClip(0, 4), id: 'r1', kind: 'audio' as const, audio: { sample: 'smp-a', at: 0, secs: 2 } }, w = { song: putClip(song, song.tracks[0].id, rec) };
    expect(plan({ pianoRoll: 'r1' }, w)).toEqual([{ do: 'roll', clip: 'r1', recording: true }]);
    fails({ pianoRoll: 'k9' }, /no clip “k9”/);
  });

  it('changes only the settings it may, to values they can take', () => {
    expect(plan({ settings: { showCpu: false, timelineSnap: 'bar', cableOpacity: 0.5 } })).toEqual([{ do: 'settings', change: { showCpu: false, timelineSnap: 'bar', cableOpacity: 0.5 } }]);
    fails({ settings: { aiModel: 'x' } }, /no setting “aiModel”/);
    fails({ settings: { showCpu: 'yes' } }, /cannot be "yes"/);
    fails({ settings: { cableOpacity: 3 } }, /cannot be 3/);
    fails({ settings: { timelineSnap: 'bars' } }, /cannot be "bars"/);
  });

  it('opens a module’s documentation by type or name, and closes dialogs', () => {
    expect(plan({ dialog: 'help', helpModule: 'VCF' })).toEqual([{ do: 'dialog', dialog: 'help', module: 'vcf' }]);
    expect(plan({ dialog: 'close' })).toEqual([{ do: 'dialog', dialog: null }]);
    fails({ dialog: 'help' }, /needs helpModule/);
    fails({ dialog: 'export everything' }, /no dialog/);
  });

  it('refuses a wrong input as a whole, before anything is done', () => {
    fails('split', /must be an object/);
    fails({ view: 'mixer' }, /“view” must be one of/);
    fails({ views: 'split' }, /takes no “views”/);
    fails({ mixer: 'on' }, /“mixer” must be a boolean/);
    fails({ selectModules: 'vco1' }, /list of strings/);
    fails({ rackZoom: 5 }, /0.25 to 2/);
    fails({}, /Nothing to change/);
  });

  it('says what it did in a few words', () => {
    expect(uiStepsText(plan({ view: 'tracks', mixer: true, dialog: 'song' }))).toBe('Showed the tracks, Showed the mixer, Opened Song properties');
  });
});

describe('transport', () => {
  it('takes places as bars from 1, in beats', () => {
    expect(planTransport({ action: 'play' }, song)).toEqual({ do: 'play' });
    expect(planTransport({ action: 'play', bar: 3 }, song)).toEqual({ do: 'play', from: 8 });
    expect(planTransport({ action: 'moveTo', bar: 2.5 }, song)).toEqual({ do: 'seek', beat: 6 });
    expect(planTransport({ action: 'loop', bar: 1, toBar: 5 }, song)).toEqual({ do: 'loop', start: 0, end: 16 });
    expect(planTransport({ action: 'loop' }, song)).toEqual({ do: 'loopOn', on: true });
    expect(planTransport({ action: 'loopOff' }, song)).toEqual({ do: 'loopOn', on: false });
  });
  it('refuses what it cannot do', () => {
    for (const [input, message] of [
      [{ action: 'rewind' }, /must be one of/], [{ action: 'record', track: 'Bass' }, /no track/], [{ action: 'moveTo' }, /needs a bar/], [{ action: 'play', bar: 0 }, /bar from 1/],
      [{ action: 'loop', bar: 4, toBar: 2 }, /after bar/], [{ action: 'loop', bar: 4 }, /both bar and toBar/], [{ action: 'stop', at: 1 }, /takes no “at”/],
    ] as const) expect(() => planTransport(input, song)).toThrow(message);
  });
  it('says what it did with places as the app shows them', () => {
    expect(transportText({ do: 'loop', start: 0, end: 16 }, song)).toBe('Looped 1.1 to 5.1');
    expect(transportText({ do: 'play', from: 6 }, song)).toBe('Played from 2.3');
  });
});
