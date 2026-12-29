import { describe, expect, it } from 'vitest';
import type { Engine } from '../../../src/audio/Engine';
import { makeModule } from '../../../src/core/patch';
import { songFromPatch, type Song } from '../../../src/core/song';
import { SubPath } from '../../../src/core/subPath';
import { AppControl, SETTABLE, UI_TOOLS, type AppActions } from '../../../src/ui/ai/appControl';
import { getSettings, setSettings } from '../../../src/ui/settings';

/** A transport that records what it is asked. */
function fakeEngine() {
  const did: string[] = [];
  const transport = {
    playing: false, atEnd: false,
    play() { this.playing = true; did.push('play'); }, stop() { this.playing = false; did.push('stop'); }, seek(b: number) { did.push(`seek ${b}`); },
  };
  const recorder = { on: false, state() { return { recording: this.on, armed: null }; } };
  return { engine: { transport, recorder, setOn: (on: boolean) => did.push(`on ${on}`) } as unknown as Engine, did, recorder };
}

/** The Facade over a song, with App's setters recording what they are asked. */
function control(song: Song = songFromPatch({ name: 'Lead', modules: [makeModule('vco', 'vco1')], cables: [] })) {
  const did: string[] = [], { engine, did: played, recorder } = fakeEngine();
  let now = song, drawn = 0;
  const actions: AppActions = {
    engine,
    showTrack: id => did.push(`track ${id}`), goTo: p => did.push(`go ${p.ids.join('/')}`), select: ids => did.push(`select ${ids}`),
    reveal: id => did.push(`reveal ${id}`), openRoll: c => did.push(`roll ${c}`), openDialog: (d, m) => did.push(`dialog ${d}${m ? ` ${m}` : ''}`),
    zoomTo: z => did.push(`zoom ${z}`), changeSong: (fn, label) => { now = fn(now); did.push(`song: ${label}`); },
    openTransaction: () => did.push('open'), commit: label => did.push(`commit ${label}`),
    record: (_, label) => did.push(`deed ${label}`), loadSong: s => s, recording: () => ({ armed: null, recording: false, listening: false, live: null, heard: song, toggle: () => { recorder.on = true; did.push('record'); }, passage: () => {}, arm: () => {}, launch: () => {}, newSlot: null, snapToCells: () => {} }),
  };
  const app = new AppControl({
    world: () => ({ song: now, shownTrack: now.tracks[0].id, path: SubPath.ROOT, moduleType: () => 'vcf' }),
    actions: () => actions, describe: () => `drawn ${drawn}`,
    rendered: async () => { drawn++; },
  });
  return { app, did, played, song: () => now };
}

describe('the assistant’s control of the UI', () => {
  it('records the track asked for, and the microphone only with the user’s yes', async () => {
    const withMic = songFromPatch({ name: 'Voice', modules: [makeModule('vco', 'vco1')], cables: [] });
    const t = { ...withMic.tracks[0], mic: true };
    const { app, did } = control({ ...withMic, tracks: [t] });
    const asked: string[] = [];
    const no = await app.run('transport', { action: 'record' }, async q => { asked.push(q); return false; });
    expect(no).toMatchObject({ error: true });
    expect(no.text).toMatch(/did not allow/);
    expect(did).not.toContain('record');
    const yes = await app.run('transport', { action: 'record', bar: 2 }, async () => true);
    expect(yes).toMatchObject({ error: false, chip: 'Recorded on “Voice” from 2.1' });
    expect(did).toEqual([`track ${t.id}`, 'record']);
    expect(asked[0]).toMatch(/microphone on “Voice”/);
  });

  it('records notes without asking', async () => {
    const { app, did } = control();
    const r = await app.run('transport', { action: 'record' }, async () => { throw new Error('asked'); });
    expect(r.error).toBe(false);
    expect(did.at(-1)).toBe('record');
  });

  it('offers set_ui and transport, and changes no key, model or MIDI device', () => {
    expect(UI_TOOLS.map(t => t.name)).toEqual(['set_ui', 'transport']);
    expect(AppControl.owns('set_ui') && AppControl.owns('transport') && !AppControl.owns('read_song')).toBe(true);
    for (const k of ['aiModel', 'aiEffort', 'assistantOpen', 'midiIn', 'midiOut', 'paused']) expect(SETTABLE).not.toHaveProperty(k);
  });

  it('does what a click would, and answers with the UI as drawn afterwards', async () => {
    setSettings({ view: 'tracks', mixer: false });
    const { app, did } = control();
    const r = await app.run('set_ui', { showModule: 'vco1', dialog: 'help', helpModule: 'vcf' });
    expect(did).toEqual(['select vco1', 'reveal vco1', 'dialog help vcf']);
    // A module is shown on the rack, which the tracks view hides
    expect(getSettings().view).toBe('split');
    expect(r).toEqual({ error: false, chip: 'Showed a module, Opened the documentation', text: JSON.stringify({ done: 'Showed a module, Opened the documentation', stateNow: 'drawn 1' }) });
  });

  it('shows the mixer and the piano roll where they can be seen', async () => {
    setSettings({ view: 'instrument', mixer: false });
    const { app } = control();
    await app.run('set_ui', { mixer: true });
    expect(getSettings()).toMatchObject({ mixer: true, view: 'split' });
    setSettings({ view: 'instrument' });
    const song = songFromPatch({ modules: [], cables: [] });
    const withClip: Song = { ...song, tracks: [{ ...song.tracks[0], clips: [{ id: 'k1', kind: 'notes', start: 0, length: 4, notes: [] }] }] };
    const c = control(withClip);
    await c.app.run('set_ui', { pianoRoll: 'k1' });
    expect(c.did).toEqual(['roll k1']);
    expect(getSettings().view).toBe('split');
  });

  it('changes the theme to one there is', async () => {
    const { app } = control();
    expect(await app.run('set_ui', { settings: { theme: 'contrast', decorations: false } })).toMatchObject({ error: false });
    expect(getSettings()).toMatchObject({ theme: 'contrast', decorations: false });
    expect(await app.run('set_ui', { settings: { theme: 'plaid' } })).toMatchObject({ error: true });
    expect(getSettings().theme).toBe('contrast');
    setSettings({ theme: 'mixed', decorations: true });
  });

  it('changes settings it may, and none at all when one part is wrong', async () => {
    setSettings({ showCpu: true, metronome: true });
    const { app, did } = control();
    expect(await app.run('set_ui', { settings: { showCpu: false } })).toMatchObject({ error: false });
    expect(getSettings().showCpu).toBe(false);
    const bad = await app.run('set_ui', { view: 'tracks', dialog: 'settings', settings: { metronome: false, aiModel: 'claude-haiku-5-5' } });
    expect(bad).toMatchObject({ error: true, text: expect.stringMatching(/aiModel/) });
    expect(getSettings()).toMatchObject({ metronome: true, view: 'split' });
    expect(did).toEqual([]);
  });

  it('plays from a bar, stops, and moves the playhead', async () => {
    const { app, played } = control();
    expect(await app.run('transport', { action: 'play', bar: 2 })).toMatchObject({ chip: 'Played from 2.1' });
    await app.run('transport', { action: 'stop' });
    await app.run('transport', { action: 'moveTo', bar: 3 });
    expect(played).toEqual(['on true', 'seek 4', 'play', 'stop', 'seek 8']);
  });

  it('sets the loop as one undo step, and switches it off', async () => {
    const { app, did, song } = control();
    await app.run('transport', { action: 'loop', bar: 2, toBar: 4 });
    expect(song().loop).toEqual({ start: 4, end: 12 });
    await app.run('transport', { action: 'loopOff' });
    expect(song().loop?.off).toBe(true);
    await app.run('transport', { action: 'loopOff' });
    expect(did).toEqual(['song: Looped 2.1 to 4.1', 'song: Turned the loop off']);
  });

});
