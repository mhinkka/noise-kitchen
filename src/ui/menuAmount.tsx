// A line with a slider in a little menu, such as those of Humanize and of a track's ducking.

/** The slider of one amount. usual: what a double click sets. */
export function Amount({ label, tip, value, min = 0, max, step, usual, text, onChange }: {
  label: string; tip: string; value: number; min?: number; max: number; step: number; usual: number; text: string; onChange(v: number): void;
}) {
  return (
    <label className="hum-line" data-tip-title={label} data-tip={tip} data-tip-side="right">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={e => onChange(+e.target.value)} onDoubleClick={() => onChange(usual)} />
      <output>{text}</output>
    </label>
  );
}
