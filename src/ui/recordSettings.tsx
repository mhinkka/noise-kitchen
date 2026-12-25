// The AUDIO module's recording settings window. Changes are saved as they are made and apply to
// the next recording.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cleanPrefix, DEFAULT_REC, extension, FORMATS, loadRecSettings, MP3_KBPS, mbPerMinute, saveRecSettings, type RecSettings } from '../audio/recordSettings';

/** Settings window for the Rec button. sampleRate: the audio's, for file sizes. recording: one is running now. */
export function RecordSettings({ sampleRate, recording, onClose }: { sampleRate: number; recording: boolean; onClose(): void }) {
  const [s, setS] = useState(loadRecSettings);
  const [prefix, setPrefix] = useState(s.prefix);
  const close = useRef<HTMLButtonElement>(null);
  const set = (p: Partial<RecSettings>) => setS(o => { const n = { ...o, ...p }; saveRecSettings(n); return n; });

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('keydown', esc);
    return () => { removeEventListener('keydown', esc); prev?.focus?.(); };
  }, [onClose]);

  const wav = s.format !== 'mp3';
  const mb = mbPerMinute(s, sampleRate);
  const fmt = FORMATS.find(f => f.id === s.format)!;
  const d = new Date(), two = (n: number) => String(n).padStart(2, '0');
  const example = `${cleanPrefix(prefix)}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-153000.${extension(s.format)}`;

  return createPortal(
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="help recset" role="dialog" aria-modal="true" aria-labelledby="recset-title" style={{ '--acc': 'var(--bad-edge)' } as React.CSSProperties}>
        <header>
          <div>
            <h2 id="recset-title">Recording settings</h2>
            <p>For the Rec button of AUDIO. Kept in this browser for every instrument.</p>
          </div>
          <button ref={close} className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="help-body">
          {recording && <p className="recset-warn">A recording is running: changes apply to the next one.</p>}

          <h3>Format</h3>
          <div className="recset-choices" role="radiogroup" aria-label="Format">
            {FORMATS.map(f => (
              <label key={f.id} className={s.format === f.id ? 'on' : undefined}>
                <input type="radio" name="recfmt" checked={s.format === f.id} onChange={() => set({ format: f.id })} />
                {f.label}
              </label>
            ))}
          </div>
          <p className="recset-note">{fmt.about}</p>

          {!wav && <>
            <h3>MP3 bit rate</h3>
            <div className="recset-choices" role="radiogroup" aria-label="MP3 bit rate">
              {MP3_KBPS.map(k => (
                <label key={k} className={s.kbps === k ? 'on' : undefined}>
                  <input type="radio" name="reckbps" checked={s.kbps === k} onChange={() => set({ kbps: k })} />
                  {k}{k === DEFAULT_REC.kbps ? ' (default)' : ''}
                </label>
              ))}
            </div>
            <p className="recset-note">kbit/s. Higher keeps more detail: 128 is fine for sharing, 192 sounds transparent to most ears, 320 is the most MP3 can do.</p>
          </>}

          <h3>Channels</h3>
          <div className="recset-choices" role="radiogroup" aria-label="Channels">
            {[false, true].map(m => (
              <label key={String(m)} className={s.mono === m ? 'on' : undefined}>
                <input type="radio" name="recch" checked={s.mono === m} onChange={() => set({ mono: m })} />
                {m ? 'Mono' : 'Stereo'}
              </label>
            ))}
          </div>
          <p className="recset-note">Mono mixes left and right into one channel{wav ? ', which halves the file size' : ''}.</p>

          <h3>Start</h3>
          <label className="recset-check">
            <input type="checkbox" checked={s.waitForSound} onChange={e => set({ waitForSound: e.target.checked })} />
            Wait for the first sound
          </label>
          <p className="recset-note">Press Rec in advance; recording begins when the first note sounds, so the file does not start with silence.</p>

          <h3>File name</h3>
          <input className="recset-name" value={prefix} maxLength={60} spellCheck={false} aria-label="File name start"
            onChange={e => { setPrefix(e.target.value); set({ prefix: cleanPrefix(e.target.value) }); }}
            onBlur={() => setPrefix(cleanPrefix(prefix))} />
          <p className="recset-note">Files are named like <code>{example}</code></p>

          <p className="recset-size">
            About <b>{mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB a minute</b> at {(sampleRate / 1000).toLocaleString()} kHz, the audio's sample rate.
          </p>
          <button className="recset-reset" onClick={() => { setPrefix(DEFAULT_REC.prefix); set({ ...DEFAULT_REC }); }}>Restore defaults</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
