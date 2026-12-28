# Mixing

Effect tracks, ducking, groups, the mixer, levels and frozen tracks. Part of the guide to the code: read [AGENTS.md](../../AGENTS.md) first.

## Shared effects

An effect track is one whose instrument holds RETURN (`modules/return.ts`, `isEffectTrack` in `core/sends.ts`); other tracks send to it by `Track.sends`, after their volume and pan. `TrackBus.setSends` wires the sends, which the engine does in `syncBuses` once every strip exists, and RETURN listens to `AudioHost.sendReturn`. See decision 41.

## Ducking

`Track.duck` (`core/ducking.ts`) makes a track softer while another sounds; `Ducker` (`audio/ducker.ts`, `duckDsp.ts`) is that gain in its strip, which listens to `TrackBus.played` of the other, before its volume. Whatever plays only some tracks must take the ones listened to along, silent, as `heardAlone` does (`asDuckSource`), views ask `ducksOf` who ducks under whom, and what changes the ids of tracks goes through `withRenamedTracks`. See decision 114.

## Track groups

- A group is a track with `isGroup`, whose instrument starts from RETURN; those in it name it by `Track.group` and stand right after it (`gathered` in `core/groups.ts`).
- Change places only with `placeTrack`, `stepTrack`, `joinGroup` and `moveTrack`, which keep to that, (`groupOnto` in `core/groupTrack.ts` is a drop of one track on another), and never take `s.tracks[i + 1]` for a track just added: ask `addedTrack`.
- Whether a track is computed is `isOn(s, t)`, not `t.off`, and what goes with it when it is heard by itself is `heardAlone`.
- `TrackBus.setOutput` wires a track into its group.
- The rows shown (`tracksInSight` in `ui/tracks/groupView.tsx`) are fewer than `song.tracks` while a group is folded. See decision 102.

## Mixer

- `ui/tracks/mixer.tsx` shows the master and the tracks as strips in place of the timeline (`settings.mixer`), switched by the button in the header that is also the meter of the whole output (`ui/mixerButton.tsx`); its controls are those of the heads, shared in `ui/tracks/trackMix.tsx` (decision 45).
- `ui/fader.tsx` is the fader of a track and of the master, with its dB scale, volume and peak; write a level in dB with `dbText` (`core/levels.ts`).
- Recording also writes the wheels of a MIDI keyboard into the lanes of a clip: `AudioHost.wheelMoved`, `NoteRecorder.wheel`, `recordLane` in `core/recording.ts` (decision 44).

## Levels

- `engine.loudness(trackId?)` gives the peaks that `ui/levelMeter.tsx` draws, for a track or the whole output.
- Lists of instruments and songs to choose from are made by `Choices` (`ui/choices.ts`), their categories by `CategoryRules` and `CategoryStore`, and the stars of both palettes by `ShortlistStore`.
- See decision 18 for where a song ends.

## Playing what is silent

`core/whySilent.ts` says why a track played by hand is not heard (mute, its group, a solo elsewhere, a volume at 0), and `ui/silentWarning.ts` tells the user. What newly silences a track in `trackLevels` needs its words there.

## Frozen tracks

- A track with `frozen` plays as a recording of its instrument while one is ready that matches it.
- `core/freeze.ts` says which tracks can be frozen, what is recorded and the key of what it depends on: whatever new changes what an instrument plays must be in `frozenPart`.
- `audio/frozenTracks.ts` makes them, `frozenStore.ts` keeps them, `frozenPlayer.ts` plays them, and `ui/useFrozenTracks.ts` joins them to the app, which gives those that play to `engine.syncSong`.
- Ask `isFrozen`, not `t.frozen`, except to show or switch it. See decision 100.
