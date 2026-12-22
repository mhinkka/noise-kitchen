// The default colours of cables and tracks, and of the sections of a song. A file of its own with no imports, so the settings store and the patch
// code can both use it without loading each other.

/** The default cable palette. */
export const CABLE_COLORS = ['#e8423f', '#f2b134', '#3fb950', '#3d8bfd', '#b15cff', '#ff7ab6', '#2ec4e6'];

/** A name for each of CABLE_COLORS, in the same order, for menus and screen readers. */
export const CABLE_COLOR_NAMES = ['Red', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Cyan'] as const;

/** The default colours of sections: first those of Intro, Verse, Pre-chorus, Chorus, Bridge, Break, Solo and Outro, and then two more for other names. */
export const SECTION_COLORS = ['#3f6f8f', '#2f7d4f', '#8a6a1f', '#b0413e', '#7a4fa3', '#5c6370', '#b0622a', '#46598c', '#1f7a7a', '#96447d'];

/** A name for each of SECTION_COLORS, in the same order. */
export const SECTION_COLOR_NAMES = ['Steel blue', 'Forest green', 'Ochre', 'Brick red', 'Violet', 'Slate', 'Rust', 'Indigo', 'Teal', 'Plum'] as const;
