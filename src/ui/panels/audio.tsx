// The panel of AUDIO (modules/audio.ts).
import { useCallback, useRef, useState } from 'react';
import { FORMATS, loadRecSettings, recordingName, type RecSettings } from '../../audio/recordSettings';
import { RecordSettings } from '../recordSettings';
import { useAudio, usePanel } from '../context';
import { prepareDownloads, saveFile } from '../download';
import { Grow, Ins, J, K, Knobs } from '../controls';
import { useRaf } from '../hooks';
import { PanelCog } from '../panelCog';
import type { AudioOutAudio } from '../../modules/audio';

/** m:ss for a number of seconds. */
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Short name of the format the next recording uses, e.g. "MP3 192" or "WAV 24". */
function formatTag(s: RecSettings) {
  return s.format === 'mp3' ? `MP3 ${s.kbps}` : FORMATS.find(f => f.id === s.format)!.label.replace(', ', ' ').replace('-bit', '').replace(' float', 'f');
}

/** Record button and its settings: records what AUDIO plays and saves the file when stopped. */
function RecordButton() {
  const { a, spec } = usePanel();
  const audio = useAudio<AudioOutAudio>();
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tag, setTag] = useState(() => formatTag(loadRecSettings()));
  /** The settings of the recording running now. */
  const running = useRef<RecSettings | null>(null);
  const time = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const s = audio()?.recordedSeconds() ?? -1;
    if (time.current) time.current.textContent = s >= 0 ? clock(s) : s === -2 ? 'wait' : '';
  }, true); // the recording clock keeps running even with live displays off
  const start = () => {
    a.engine.resume();
    prepareDownloads();
    const s = loadRecSettings();
    const m = audio();
    const problem = m ? m.startRecording(s) : 'The audio output is not running.';
    if (problem) { setNote(problem); return; }
    running.current = s;
    setRecording(true);
    setNote('');
  };
  const stop = async () => {
    setRecording(false);
    const file = audio()?.stopRecording();
    const s = running.current;
    running.current = null;
    if (!s) return;
    if (!file) { setNote('Nothing was saved: no sound came.'); return; }
    const name = recordingName(s.prefix, s.format);
    try { setNote(`Saved ${await saveFile(name, file)}`); }
    catch { setNote('The download was blocked or declined.'); }
  };
  const closeSettings = useCallback(() => { setSettingsOpen(false); setTag(formatTag(loadRecSettings())); }, []);
  return <>
    <div className="recrow">
      <button className={'tg rec' + (recording ? ' on' : '')} aria-pressed={recording}
        data-tip-title="AUDIO Record" data-tip={spec.doc.extra?.rec.text} onClick={recording ? stop : start}>
        <span className="recled" />{recording ? 'Stop' : 'Rec'}<span className="rectime" ref={time} />
      </button>
      <PanelCog label="Recording settings" tip={spec.doc.extra?.recset.text} onClick={() => setSettingsOpen(true)} />
    </div>
    <div className="recnote" title={note || undefined}>{note || tag}</div>
    {settingsOpen && <RecordSettings sampleRate={a.engine.ctx.sampleRate} recording={recording} onClose={closeSettings} />}
  </>;
}

/** The panel of AUDIO. */
export default function AudioPanel() {
  const audio = useAudio<AudioOutAudio>();
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  useRaf(() => {
    const m = audio();
    if (m) bars.current.forEach((el, i) => { if (el) el.style.height = m.meter(i) * 100 + '%'; });
  });
  return <>
    <Knobs cols={1}><K p="vol" size="lg" /></Knobs>
    <div className="vu">{[0, 1].map(i => <div key={i}><span ref={el => { bars.current[i] = el; }} /></div>)}</div>
    <RecordButton />
    <Grow />
    <Ins><J p="l" /><J p="r" /></Ins>
  </>;
}
