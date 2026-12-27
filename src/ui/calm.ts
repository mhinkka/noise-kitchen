// Whether the user asked their system for less motion.
const wish = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;

/** Whether less should move. Ask each time, as it may change. */
export const calm = () => !!wish?.matches;
