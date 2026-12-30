// Joins the display and the pads of a known MIDI controller to the app, once the user has switched that on in Settings: it names the track on
// show and what a struck pad plays, and lights the pads by what they play. ControllerInput tells the display what its knobs do.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { padLights } from '../../core/padLights';
import { isNoteOn } from '../../core/midiMessage';
import { sampleName } from '../../audio/samples';
import { kitIn, soundName } from '../../core/kitSounds';
import { drumOfPad, padPlays } from '../../core/padMap';
import { padTrack } from '../../core/padRoute';
import { trackName, type Song, type Track } from '../../core/song';
import { useLatest } from '../hooks';
import { midiPorts, useMidiStatus } from '../midi';
import { launchedText } from '../../core/launch';
import { launchLights } from '../../core/launchPads';
import { padsLaunchNow } from '../launch/launchPads';
import { getSettings, useSettings } from '../settings';
import { ControllerScreen } from './controllerScreen';

/** How often the pads are looked at, in ms. */
const LOOK = 40;

/** instead: two lines to show in place of the track's name for now. The screen, which shows nothing while the option is off or no such device is there. */
export function useControllerScreen(engine: Engine, song: Song, track: Track, instead?: readonly [title: string, text: string]): ControllerScreen {
  const [screen] = useState(() => new ControllerScreen(of => midiPorts.show(of)));
  const { midiShow, padDrums } = useSettings(), { outs, full } = useMidiStatus();
  const device = midiShow && full ? outs.find(p => p.device.shows)?.device : undefined;
  const name = trackName(track), instrument = track.instrument.name ?? '';
  const [title, text] = instead ?? [name, instrument === name ? 'Noise Kitchen' : instrument];
  const drums = padDrums ? padTrack(song, track.id) : undefined;
  const latest = useLatest({ song, drums, id: track.id, color: track.color });

  useEffect(() => { if (device) screen.renew(); }, [device, screen]);
  useEffect(() => { if (device) screen.rest(title, text); }, [device, screen, track.id, title, text]);
  useEffect(() => {
    if (!device) return;
    /** What a drum of the track that the pads play is called: by the sound it has. */
    const nameNow = (note: number) => {
      const { song: s, drums: kit } = latest.current, t = s.tracks.find(x => x.id === kit);
      return soundName(t && kitIn(t.instrument)?.sounds, note, sampleName);
    };
    /** What a pad plays now, known by the note it sends. */
    const playedBy = (note: number) => {
      const { song: s, drums: kit } = latest.current;
      return drumOfPad(kit ? s.tracks.find(t => t.id === kit)?.instrument.drums?.pads : undefined, device.padPlace(note), note);
    };
    const timer = setInterval(() => {
      const { song: s, drums: kit, id, color } = latest.current, played = kit ?? id, now = getSettings();
      if (padsLaunchNow(now)) {
        screen.light(launchLights(device.pads, engine.transport.launcher.state(), s, id, performance.now(), now.sectionPalette));
        return;
      }
      // By the song, or by hand for as long as the pad is down
      const struck = [...engine.transport.strikesNow(played), ...engine.held.of(played)];
      screen.light(padLights(device.pads, device.pads.map(playedBy), struck, kit ? undefined : color));
    }, LOOK);
    const stop = midiPorts.monitor((d, { on, device: from }) => {
      if (!on) return;
      const place = from.padPlace(d[1]);
      // Pads that launch are told of by what they start, below
      if (from.shows && from.isPad(d) && isNoteOn(d) && place >= 0 && !padsLaunchNow(getSettings()))
        screen.say(`Pad ${from.padName(place)}`, padPlays(playedBy(d[1]), !!latest.current.drums, nameNow), true);
      if (from.relights(d)) screen.relight();
    });
    return () => { stop(); clearInterval(timer); screen.end(); };
  }, [device, screen, engine, latest]);
  // What is launched shows for a moment, as a knob that moves does
  const { launcher } = engine.transport, plays = useSyncExternalStore(launcher.subscribe, () => launchedText(launcher.state(), latest.current.song));
  useEffect(() => { if (device && plays) screen.say('Playing', plays); }, [device, screen, plays]);
  return screen;
}
