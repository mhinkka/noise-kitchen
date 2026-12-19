// The default cable colours. A file of its own with no imports, so the settings store and the patch
// code can both use it without loading each other.

/** The default cable palette. */
export const CABLE_COLORS = ['#e8423f', '#f2b134', '#3fb950', '#3d8bfd', '#b15cff', '#ff7ab6', '#2ec4e6'];

/** A name for each of CABLE_COLORS, in the same order, for menus and screen readers. */
export const CABLE_COLOR_NAMES = ['Red', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Cyan'] as const;
