// A sound in memory, as rendering gives it and as it is measured.

/** A sound rendered: one array for each channel. */
export interface Sound { channels: readonly Float32Array[]; rate: number }

/** How long a sound is, in seconds. */
export const secondsOf = ({ channels, rate }: Sound) => (channels[0]?.length ?? 0) / rate;
