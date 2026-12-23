// What the Analyse window is opened for: a sample, or the song or one of its tracks.

/** What the note found can be used for, where the window was opened from something that has a tuning. use: does it, with the note as MIDI counts. */
export interface NoteUse { label: string; tip: string; use(note: number): void }

/** A sample. loop: the part of it that goes round where it was opened from, in samples of its file. */
export interface SampleSubject { sample: string; loop?: { from: number; to: number }; use?: NoteUse }
/** The song as it is mixed, or one of its tracks by its id. */
export interface SongSubject { track: string | null }

export type AnalyseSubject = SampleSubject | SongSubject;
