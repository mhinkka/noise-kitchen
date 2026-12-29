// The Welcome dialog, shown at the first visit and from Settings: what the app is, a song to hear and an instrument to
// play at one press, first steps, and where the project lives.
import { useEffect, useRef, useState } from 'react';
import { REPO_URL, SITE_URL } from '../buildInfo';
import { asChosen } from '../core/instrumentInfo';
import { instrumentCategories, songCategories } from '../core/categories';
import type { Song } from '../core/song';
import { songName } from '../core/songShare';
import { PRESETS, type Preset } from '../presets';
import { EXAMPLE_SONGS } from '../songs';
import { AppIntro } from './appIntro';
import type { Choices } from './choices';
import { MidiStart } from './controller/midiStart';
import { ResizeGrip } from './dialogResize';
import { DropMenu } from './dropMenu';
import { type TipSource } from './menuLists';
import { Markdown } from './markdown';
import { FeedbackLink, OutLink } from './outLink';
import { instrumentChoices, instrumentsToChoose, instrumentTip } from './presetMenu';
import { songsToChoose, songTip } from './songMenu';

/** The song and the instrument offered first: a song that shows what the tracks can do and has words to present, and a layered sound that plays chords from KEYS. */
export const FIRST_SONG = 'Eisenherz', FIRST_INSTRUMENT = 'Atmosphere';

/** The first paragraph of a description. */
const opening = (desc = '') => desc.split('\n\n')[0];

/**
 * One way to start: what is chosen, with its colour and tooltip, on a button that opens the menu of all there is (the
 * examples by category, with a search, as in the Song and Instrument menus), a few words on it, and the button that
 * opens it.
 */
function Start<T>({ title, name, color, desc, tip, choices, button, onStart }: {
  title: string; name: string; color?: string; desc?: string; tip: TipSource; choices: Choices<T>; button: string; onStart(): void;
}) {
  const go = useRef<HTMLButtonElement>(null), before = useRef(name);
  // Once something else is picked, Enter starts it
  useEffect(() => { if (before.current !== name) go.current?.focus(); before.current = name; }, [name]);
  const all = choices.where(c => !c.mine);
  return (
    <section className="welcome-start">
      <h4>{title}</h4>
      <DropMenu overPage label={title} buttonClass="inst welcome-pick" buttonTip={tip} entries={() => all.categories()} search={all.search()}
        button={<><i className="pm-bar" style={{ background: color }} /><span className="inst-name">{name}</span></>} />
      <Markdown text={opening(desc)} className="welcome-desc" />
      <button className="primary" ref={go} onClick={onStart}>{button}</button>
    </section>
  );
}

/**
 * onSong opens a song and plays it; onInstrument opens an instrument in a new song; onMidi opens a song to play from a MIDI keyboard. These leave closing to this
 * dialog. onMidiFile asks for a MIDI file; the dialog stays until one has been read, so that nothing is lost by changing one's mind.
 */
export function WelcomeDialog({ onSong, onInstrument, onMidi, onMidiFile, onClose }: {
  onSong(s: Song): void; onInstrument(p: Preset): void; onMidi(): void; onMidiFile(): void; onClose(): void;
}) {
  const [song, setSong] = useState(() => EXAMPLE_SONGS.find(s => s.name === FIRST_SONG)!.make());
  const [inst, setInst] = useState(() => PRESETS.find(p => p.name === FIRST_INSTRUMENT)!);
  const tune = songName(song);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The dialog itself, so that a key pressed by habit does not start anything
    box.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title" ref={box} tabIndex={-1}>
        <header>
          <h2 id="welcome-title">Welcome</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <AppIntro>
            <p className="empty">It is free, with nothing to install and no account, and what you make stays in this browser.</p>
          </AppIntro>
          <MidiStart onStart={() => { onMidi(); onClose(); }} />
          <div className="welcome-starts">
            <Start title="Hear a song" name={tune} color={songCategories.color(song.category)} desc={song.desc} tip={songTip(tune, song, { song: 'example', name: tune })}
              choices={songsToChoose(setSong, song)}
              button="Open and play" onStart={() => { onSong(song); onClose(); }} />
            <Start title="Play an instrument" name={inst.name} color={instrumentCategories.color(inst.category)} desc={inst.desc} tip={instrumentTip(inst.name, inst.patch, { instrument: 'preset', name: inst.name }, inst)}
              choices={instrumentsToChoose(instrumentChoices((_, name) => setInst(PRESETS.find(p => p.name === name)!), asChosen(inst.patch, inst.name, inst)))}
              button="Open instrument" onStart={() => { onInstrument(inst); onClose(); }} />
          </div>
          <section className="welcome-start welcome-midi welcome-file">
            <div><h4>Have a MIDI or tracker file?</h4><p className="welcome-desc">Open it as a song, with an instrument for each of its parts, or for a tracker’s .mod, .xm or .s3m file its own samples. You see the parts first.</p></div>
            <button onClick={() => onMidiFile()}>Import MIDI or tracker file…</button>
          </section>
          <h4>First steps</h4>
          <ul className="welcome-steps">
            <li><b>Play notes</b> with the keys A to ' on your computer keyboard, or on the KEYS module. W E T Y U O P are the sharps, and Z and X change the octave.</li>
            <li><b>Change the sound:</b> drag a knob up or down. Drag from one jack to another to connect them with a cable. Undo takes back anything you try.</li>
            <li><b>Ask what something is:</b> point at any knob or jack to read about it, or press <b>?</b> on a module for its full help.</li>
            <li><b>Play and stop the song</b> with Space. The three buttons at the top left show the tracks, the instrument, or both.</li>
            <li><b>Sing along:</b> a song you open here fills the screen, with its words, if it has any, over a picture that moves with it. Press Esc to leave the full screen, then <b>Present</b> at the top to see its tracks, and again to come back.</li>
            <li><b>Look inside a song:</b> among its tracks, click the name of a track to see the instrument that plays it, and turn its knobs as it plays.</li>
            <li><b>Find more</b> in the Song and Instrument menus. What you make is kept in this browser; save it under a name to find it again.</li>
          </ul>
          <p className="welcome-links">
            <OutLink href={REPO_URL}>Project and user guide on GitHub</OutLink>
            <OutLink href={SITE_URL}>The app on GitHub Pages</OutLink>
            <FeedbackLink />
          </p>
          <div className="about-bar">
            <span className="empty">Settings, the cog at the top, opens this again.</span>
            <button onClick={onClose}>Start on my own</button>
          </div>
        </section>
        <ResizeGrip />
      </div>
    </div>
  );
}
