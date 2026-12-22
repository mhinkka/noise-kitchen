// What the output delay watch measures, for Settings: how late the sound is now, beside the buttons that help against it, and the audio details,
// how it is measured and the latest restarts, to see on a tablet whether lag is noticed, with a button that copies it all as text to send on.
import { useEffect, useState } from 'react';
import type { DelayReport, OutputDelay } from '../audio/outputDelay';

/** Whether the app runs from the home screen (installed) rather than in a browser tab. */
function homeScreen(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

const REASONS = { lag: 'sound lagged', wake: 'app opened or came back', hand: 'by hand' } as const;
const ms = (s: number | null) => (s === null ? '–' : `${Math.round(s * 1000)} ms`);
const time = (at: number) => new Date(at).toLocaleTimeString();
const khz = (hz: number) => `${+(hz / 1000).toFixed(1)} kHz`;

/** The report as rows of label and value, shown in Settings and copied as text. */
export function detailRows(r: DelayReport, installed: boolean): [string, string][] {
  return [
    ['Running as', installed ? 'Home screen app' : 'Browser tab'],
    ['Audio', `${r.state}, ${khz(r.sampleRate)}`],
    ['Latency the browser reports', `base ${ms(r.baseLatency)}, output ${ms(r.outputLatency)}`],
    ['Delay from the speakers\u2019 timestamp', ms(r.told)],
    ['Delay added, from the clocks', ms(r.drift)],
    ['Watch goes by', r.method === 'speakers' ? 'the speakers\u2019 timestamp' : r.method === 'clocks' ? 'the clocks' : '–'],
    ['Delay now (best since start)', `${ms(r.current)} (${ms(r.baseline)})`],
    ['Audio clock speed', r.clockRate === null ? '–' : `${r.clockRate.toFixed(3)}× the page\u2019s`],
    ['Restart waiting for a tap', r.pending === null ? 'no' : r.pending.reason === 'wake' ? 'yes, the app opened or came back' : `yes, the sound lagged ${ms(r.pending.delay)}`],
    ['Restarts by itself', r.auto ? 'yes' : 'no (Keep the sound in time is off)'],
    ...r.restarts.map((x, i): [string, string] => [i ? '' : 'Latest restarts',
      `${time(x.at)} ${REASONS[x.reason]}${x.reason === 'lag' ? ` ${ms(x.delay)}` : ''}, ${khz(x.from)} → ${khz(x.to)}`]),
  ];
}

/** How late the sound is, in words for the user. Where the browser does not tell, only what was added since the sound started is known. */
export function lagText(r: Pick<DelayReport, 'state' | 'method' | 'current'>): string {
  if (r.state !== 'running') return 'How late the sound is shows here while it is on.';
  if (r.current === null) return 'Measuring how late the sound is…';
  if (r.method === 'speakers') return `Now the sound comes ${ms(r.current)} late.`;
  return r.current < 0.0005 ? 'Now the sound is no later than when it started.' : `Now the sound comes ${ms(r.current)} later than when it started.`;
}

/** What the delay watch knows, read every second while on. */
function useDelayReport(delay: OutputDelay, on: boolean): DelayReport {
  const [report, setReport] = useState(() => delay.report());
  useEffect(() => {
    if (!on) return;
    const read = () => setReport(delay.report()), first = window.setTimeout(read), t = window.setInterval(read, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [delay, on]);
  return report;
}

/** How late the sound is now. */
export function LagNow({ delay }: { delay: OutputDelay }) {
  return <b className="set-lag">{lagText(useDelayReport(delay, true))}</b>;
}

/** A closed section in Settings that, opened, reads the delay watch every second. */
export function AudioDetails({ delay }: { delay: OutputDelay }) {
  const [open, setOpen] = useState(false);
  const report = useDelayReport(delay, open);
  const [copied, setCopied] = useState(false);
  const rows = detailRows(report, homeScreen());
  const copy = () => {
    const text = rows.map(([k, v]) => `${k || ' '}: ${v}`).join('\n');
    void navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {});
  };
  return (
    <details className="set-details" onToggle={e => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Audio details</summary>
      <dl className="about-facts">
        {rows.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <button onClick={copy}>{copied ? 'Copied' : 'Copy as text'}</button>
    </details>
  );
}
