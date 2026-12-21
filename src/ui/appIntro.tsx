// The app's logo beside its name and a few words on what it is, at the top of the About and Welcome dialogs.
import { Logo } from './logo';

/** children: more under the description. */
export const AppIntro = ({ children }: { children?: React.ReactNode }) => (
  <div className="about-head">
    <Logo height={96} />
    <div>
      <h3>Noise Kitchen</h3>
      <p className="empty">A modular synthesizer in your browser. Connect oscillators, filters, envelopes, sequencers and effects with patch cables, play, listen and experiment.</p>
      {children}
    </div>
  </div>
);
