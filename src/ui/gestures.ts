// How long and how far presses, taps and clicks may last and wander, for the rack's gestures. Shared
// by the cable drawing (ui/cables.tsx), the jack finder (ui/jackFinder.ts) and the rack (App.tsx).
/** How long a finger must rest on a plugged jack before the press adds a new cable instead of moving the old one, in ms. */
export const LONG_PRESS = 450;
/** How far the finger may drift during that time, in pixels. */
export const LONG_PRESS_SLOP = 10;
/**
 * How long a mouse click on a cable waits before changing its colour, in ms: long enough for the second
 * click of a double-click (which removes the cable instead) to cancel it.
 */
export const CABLE_CLICK_WAIT = 300;
/** How far the mouse may move between pressing and releasing for a click on a cable to count, in pixels. */
export const CLICK_SLOP = 4;
/** Two touches on the same jack or cable within this many ms, this many pixels apart, are a double tap. */
export const DOUBLE_TAP = 400, DOUBLE_TAP_REACH = 24;
