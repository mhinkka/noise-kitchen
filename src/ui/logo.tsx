// The app's logo: a knob with a centred eighth note, wired into a socket. No lettering: the page title names the app.
export function Logo({ height = 34 }: { height?: number }) {
  return (
    <svg viewBox="0 0 52 40" height={height} width={(height * 52) / 40} role="img" aria-label="Noise Kitchen">
      <circle cx="20" cy="20" r="15" fill="#2b2c31" stroke="#f2b134" strokeWidth="1.5" />
      <path d="M8.5 31 A 16.5 16.5 0 1 1 31.5 31" fill="none" stroke="#f2b134" strokeWidth="1" strokeDasharray="1.2 3" opacity=".6" />
      <g transform="translate(-0.23 0.38)">
        <ellipse cx="17.85" cy="24.9" rx="4.2" ry="3.2" transform="rotate(-20 17.85 24.9)" fill="#f2f2f2" />
        <path d="M21.05 24.9 V11.9" stroke="#f2f2f2" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M21.05 11.9 Q26.55 13.9, 25.65 18.4" fill="none" stroke="#f2f2f2" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path d="M35.6 20 H42.2" stroke="#f2b134" strokeWidth="1.4" />
      <circle cx="46.4" cy="20" r="3.7" fill="#14161a" stroke="#9aa0a8" strokeWidth="1.3" />
      <circle cx="46.4" cy="20" r="1.6" fill="#7dff7a" />
    </svg>
  );
}
