// The app's logo beside its name, its slogan and a few words on what it is and what sets it apart, at the top of the About and Welcome dialogs.
import { Logo } from './logo';
import { APP_NAME, SLOGAN } from './slogan';

/** children: more under the description. */
export const AppIntro = ({ children }: { children?: React.ReactNode }) => (
  <div className="about-head">
    <Logo height={96} />
    <div>
      <h3>{APP_NAME}: {SLOGAN}</h3>
      <p className="empty">A modular synthesizer and a music studio in one. Every track plays an instrument that you can open, down to its cables, and change while the song runs.</p>
      <p className="empty">Hum a melody and get its notes, turn a recorded song into tracks, let clips follow the chords, play live from a grid of clips, and show the lyrics to your audience.</p>
      {children}
    </div>
  </div>
);
