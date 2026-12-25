// The picture in the Analyse window with what is done to it: hearing the sound with a line that moves along, the reading at the pointer or by the
// arrow keys, the range of loudness, and saving it. What a sound is and where it comes from is told by sampleAnalysis.tsx and songAnalysis.tsx.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Pictured } from '../../audio/soundAnalysis';
import { dbOfByte, hzText, noteOf, pitchText, RANGES, ROWS } from '../../core/analysis/scale';
import { levelAt, oneChannel, type Spectrogram } from '../../core/analysis/spectrogram';
import { exportName } from '../../core/fileName';
import { clamp } from '../../core/params';
import { saveFile } from '../download';
import { useRaf } from '../hooks';
import { useSoundListening } from '../samples/samplePreview';
import { drawScene, hzAt, levelsOf, noteAt, pictureCanvas, placesOf, shareOf, wavePeaks, type Scene, type Shown, type TimeMark } from './picture';
import { colors, useTheme } from '../themes';
import { faded } from '../../core/themes';

/** Where the reading is taken: shares of the time and of the pitch, from 0 to 1. */
interface Spot { time: number; pitch: number }
/** How far an arrow key moves it: a share of the time, and a semitone. */
const TIME_STEP = 0.005, SEMITONE = 1 / 120;

const channels = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));

/**
 * The view. name: of the sound; found: what was worked out of it; over: another sound to show over it; marks and barAt: the time in bars, for a song; loop: in seconds;
 * children: the facts, beside the button that plays.
 */
export function AnalysisView({ name, sound, found, over, marks, barAt, loop, children }: {
  name: string; sound: AudioBuffer; found: Pictured; over?: { name: string; picture: Spectrogram }; marks?: readonly TimeMark[]; barAt?(secs: number): string;
  loop?: { from: number; to: number }; children: React.ReactNode;
}) {
  const [shown, setShown] = useState<Shown>('spectrogram'), [range, setRange] = useState<number>(80), [spot, setSpot] = useState<Spot | null>(null), [note, setNote] = useState('');
  const [size, setSize] = useState({ w: 0, h: 0 }), theme = useTheme();
  const box = useRef<HTMLDivElement>(null), still = useRef<HTMLCanvasElement>(null), live = useRef<HTMLCanvasElement>(null);
  const listening = useSoundListening(sound), { secs } = found.picture;
  const wave = useMemo(() => wavePeaks(oneChannel(channels(sound)), 1600), [sound]);
  const { scene, levels, pixels } = useMemo(() => {
    const s: Scene = { shown, picture: found.picture, wave, range, over, marks, attacks: found.facts.hits.map(h => h.at), loop }, l = levelsOf(s);
    return { scene: s, levels: l, pixels: pictureCanvas(s, l) };
  }, [shown, found, wave, range, over, marks, loop]);

  useEffect(() => {
    const el = box.current!, seen = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  /** Draws on a canvas made as large as the picture. */
  const paint = useCallback((c: HTMLCanvasElement) => {
    const dpr = devicePixelRatio || 1;
    c.width = Math.round(size.w * dpr); c.height = Math.round(size.h * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(g, size.w, size.h, scene, pixels, levels);
    // Its colours are those of the theme
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, scene, pixels, levels, theme]);
  useEffect(() => { if (size.w && size.h) paint(still.current!); }, [paint, size]);

  const across = shown === 'average', places = placesOf(size.w, size.h, shown);
  /** What moves is drawn over the picture, so that the picture need not be drawn again. */
  useRaf(() => {
    const c = live.current;
    if (!c || !size.w) return;
    const dpr = devicePixelRatio || 1, W = Math.round(size.w * dpr), H = Math.round(size.h * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext('2d')!, { picture: b, wave: w } = places;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size.w, size.h);
    if (spot) {
      g.fillStyle = faded(colors().screenBright, .65);
      const x = b.x + (across ? spot.pitch : spot.time) * b.w;
      g.fillRect(x, b.y, 1, across ? b.h : (w ? w.y + w.h : b.y + b.h) - b.y);
      if (!across) g.fillRect(b.x, b.y + (1 - spot.pitch) * b.h, b.w, 1);
    }
    const at = listening.place();
    if (at !== null && !across) { g.fillStyle = colors().on; g.fillRect(b.x + at * b.w - 0.75, b.y, 1.5, (w ? w.y + w.h : b.y + b.h) - b.y); }
  });

  const spotAt = (e: React.PointerEvent | React.MouseEvent): Spot => {
    const r = e.currentTarget.getBoundingClientRect(), k = r.width / (size.w || 1), b = places.picture, x = clamp(((e.clientX - r.left) / k - b.x) / b.w, 0, 1), y = clamp(1 - ((e.clientY - r.top) / k - b.y) / b.h, 0, 1);
    return across ? { time: spot?.time ?? 0, pitch: x } : { time: x, pitch: y };
  };
  const levelText = (p: Spectrogram, s: Spot) => {
    const v = across ? p.average[clamp(Math.floor(s.pitch * ROWS), 0, ROWS - 1)] : levelAt(p, Math.min(s.time, 0.9999), noteAt(s.pitch));
    return v ? `${dbOfByte(v).toFixed(0).replace('-', '−')} dB` : 'nothing';
  };
  const reading = spot && [
    ...(across ? [] : [`${(spot.time * secs).toFixed(secs < 10 ? 3 : 2)} s`, ...(barAt ? [barAt(spot.time * secs)] : [])]), hzText(hzAt(spot.pitch)), pitchText(noteAt(spot.pitch)),
    over ? `${name} ${levelText(found.picture, spot)}, ${over.name} ${levelText(over.picture, spot)}` : levelText(found.picture, spot),
  ].join(' · ');

  const key = (e: React.KeyboardEvent) => {
    const by = e.shiftKey ? 10 : 1, s = spot ?? { time: 0, pitch: shareOf(found.facts.pitch?.note ?? noteOf(440)) }, k = e.key;
    const way = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[k];
    if (k === 'Enter' || k === ' ') { if (across) listening.toggle(); else listening.play(s.time * secs); } else if (way) {
      const inTime = !across && (k === 'ArrowLeft' || k === 'ArrowRight');
      setSpot(inTime ? { ...s, time: clamp(s.time + way * by * TIME_STEP, 0, 1) } : { ...s, pitch: clamp(s.pitch + way * by * SEMITONE, 0, 1) });
    } else return;
    e.preventDefault();
  };

  const save = async () => {
    const c = document.createElement('canvas'), out = document.createElement('canvas'), dpr = devicePixelRatio || 1, head = Math.round(26 * dpr);
    paint(c);
    out.width = c.width; out.height = c.height + head;
    const g = out.getContext('2d')!;
    g.fillStyle = colors().screenDeep;
    g.fillRect(0, 0, out.width, out.height);
    g.fillStyle = colors().screenInk;
    g.font = `${Math.round(14 * dpr)}px sans-serif`;
    g.fillText(over ? `${name}, with ${over.name}` : name, 10 * dpr, 18 * dpr, out.width - 20 * dpr);
    g.drawImage(c, 0, head);
    const png = await new Promise<Blob | null>(done => out.toBlob(done, 'image/png'));
    try { setNote(`Saved ${await saveFile(exportName(name, 'sound', 'png', new Date()), png!)}.`); } catch { setNote('The picture could not be saved.'); }
  };

  return <>
    <div className="ana-top">
      <button className="ana-hear" onClick={listening.toggle} aria-label={listening.playing ? `Stop ${name}` : `Play ${name}`}>{listening.playing ? '■ Stop' : '▶ Hear'}</button>
      {children}
    </div>
    <div className="ana-box" ref={box}>
      <canvas ref={still} aria-hidden="true" />
      <canvas ref={live} tabIndex={0} role="application" aria-roledescription="picture of sound" aria-describedby="ana-how"
        aria-label={`${across ? 'Average spectrum' : 'Spectrogram'} of ${name}`} onKeyDown={key}
        onPointerMove={e => setSpot(spotAt(e))} onPointerLeave={e => { if (e.pointerType === 'mouse') setSpot(null); }}
        onClick={e => { const s = spotAt(e); setSpot(s); if (!across) listening.play(s.time * secs); }} />
      <p id="ana-how" className="ana-hidden">{across ? 'The arrow keys read the level at a pitch.' : 'The arrow keys read the level at a time and a pitch, with Shift in larger steps. Enter plays from there.'}</p>
    </div>
    {over && <p className="ana-legend">{across
      ? <><i style={{ background: 'var(--screen-wave)' }} />{name} <i style={{ background: 'var(--screen-blue)' }} />{over.name}</>
      : <><i style={{ background: 'var(--screen-blue)' }} />Blue is where {over.name} is as loud as {name}, or louder, and may cover it.</>}</p>}
    <p className="ana-read" role="status">{reading ?? (note || (across ? 'Point at the picture to read it.' : 'Point at the picture to read it, or press in it to hear from there.'))}</p>
    <div className="ana-bar">
      <span role="group" aria-label="What is shown">
        {([['spectrogram', 'Spectrogram'], ['average', 'Average spectrum']] as const).map(([id, text]) => <button key={id} aria-pressed={shown === id} className={shown === id ? 'on' : ''} onClick={() => { setShown(id); setSpot(null); }}>{text}</button>)}
      </span>
      <label>Range <select value={range} onChange={e => setRange(Number(e.target.value))} aria-label="How far below the loudest a sound still shows">{RANGES.map(r => <option key={r} value={r}>{r} dB</option>)}</select></label>
      <button onClick={() => void save()}>Save picture</button>
    </div>
  </>;
}
