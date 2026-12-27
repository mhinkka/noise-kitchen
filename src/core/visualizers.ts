// The visualizers of the Present view, moving pictures of the music behind the lyrics or by themselves: their names. They are drawn in ui/present/visualizers/. See decision 180.

/** Those there are, in the order they are offered. */
export const VISUALIZERS = [
  { id: 'aurora', name: 'Northern lights' },
  { id: 'lights', name: 'Notes as lights' },
  { id: 'stars', name: 'Flight through stars' },
  { id: 'bars', name: 'Spectrum' },
] as const;

/** Which visualizer. */
export type VisualizerId = (typeof VISUALIZERS)[number]['id'];
