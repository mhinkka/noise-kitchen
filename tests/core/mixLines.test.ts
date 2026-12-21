// Lines for the mix: a track's volume and pan, and the master volume, kept with the song and played as knobs of made-up modules.
import { describe, expect, it } from 'vitest';
import { MASTER, MIX, masterLine, mixLinesOf, playedMixLines } from '../../src/core/mixLines';
import { recordLine } from '../../src/core/recordedLine';
import { addTrack, engineId, MASTER_PARAM, MIX_PARAMS, sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { lineAtPlace, linesOfTrack, putLine } from '../../src/core/trackLines';
import { withLine } from '../../src/core/automation';
import { voicePatch } from '../fixtures';

const VOL = { module: MIX, param: 'vol' }, PAN = { module: MIX, param: 'pan' }, MAIN = { module: MASTER, param: 'vol' };
const two = () => addTrack(songFromPatch(withLine(voicePatch(), 'vcf', 'cutoff', [[0, 200]])), voicePatch());

describe('mix lines', () => {
  it('keeps a track\'s volume and pan lines with the track, before the lines of its instrument', () => {
    const s0 = two(), id = s0.tracks[0].id;
    const s = putLine(putLine(s0, id, PAN, [[4, -1], [0, 1]]), id, VOL, [[0, 0.5], [8, 3]]);
    expect(s.tracks[0].auto).toEqual({ pan: [[0, 1], [4, -1]], vol: [[0, 0.5], [8, 2]] }); // in order, and within the slider
    expect(linesOfTrack(s.tracks[0]).map(l => l.name)).toEqual(['Volume', 'Pan', 'VCF Cutoff']);
    expect(lineAtPlace(s, id, PAN)).toEqual([[0, 1], [4, -1]]);
    expect(s.tracks[1].auto).toBeUndefined();
    const gone = putLine(putLine(s, id, PAN, []), id, VOL, []);
    expect(gone.tracks[0]).not.toHaveProperty('auto');
  });

  it('keeps the master volume\'s line with the song, whatever track is named', () => {
    const s = putLine(two(), 'anything', MAIN, [[0, 1], [16, 0]]);
    expect(s.auto).toEqual({ vol: [[0, 1], [16, 0]] });
    expect(masterLine(s)?.pd).toBe(MASTER_PARAM);
    expect(lineAtPlace(s, '', MAIN)).toEqual([[0, 1], [16, 0]]);
    expect(putLine(s, '', MAIN, [])).not.toHaveProperty('auto');
  });

  it('comes back from storage, with bad points and unknown knobs dropped', () => {
    const s = two(), raw = JSON.parse(JSON.stringify({
      ...s, auto: { vol: [[0, 5], ['x', 1]], what: [[0, 1]] },
      tracks: s.tracks.map((t, i) => (i ? { ...t, auto: 'no' } : { ...t, auto: { pan: [[2, -3]], cutoff: [[0, 1]] } })),
    }));
    const back = sanitizeSong(raw) as Song;
    expect(back.auto).toEqual({ vol: [[0, MASTER_PARAM.max]] });
    expect(back.tracks[0].auto).toEqual({ pan: [[2, -1]] });
    expect(back.tracks[1]).not.toHaveProperty('auto');
  });

  it('plays the lines of tracks that are on, by the engine ids of their MIX, and the master\'s', () => {
    const s0 = two(), [a, b] = s0.tracks.map(t => t.id);
    let s = putLine(putLine(s0, a, VOL, [[0, 1]]), b, PAN, [[0, 0]]);
    s = putLine(s, '', MAIN, [[0, 1]]);
    expect(playedMixLines(s).map(l => [l.module, l.pd.id])).toEqual([[engineId(a, MIX), 'vol'], [engineId(b, MIX), 'pan'], [MASTER, 'vol']]);
    s = { ...s, tracks: s.tracks.map(t => (t.id === a ? { ...t, off: true } : t)) };
    expect(playedMixLines(s).map(l => l.module)).toEqual([engineId(b, MIX), MASTER]);
    expect(mixLinesOf(s.tracks[1])[0].pd).toBe(MIX_PARAMS.pan);
  });

  it('records a movement of a slider into its line, and of the master volume', () => {
    const s0 = two(), id = s0.tracks[0].id;
    const s = recordLine(s0, id, VOL, MIX_PARAMS.vol, 1, [[4, 1], [5, 0.5], [6, 0]]);
    expect(s.tracks[0].auto?.vol).toEqual([[4, 1], [6, 0]]);
    const m = recordLine(s0, '', MAIN, MASTER_PARAM, 1, [[0, 1], [2, 1.5]]);
    expect(m.auto?.vol).toEqual([[0, 1], [2, 1.5]]);
  });
});
