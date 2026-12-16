// NITOR motion: one ease-out curve, no springs, nothing bounces. Ceremony
// (the rise) takes ~400 ms; everyday UI feedback stays under 200 ms.
// Mirrors --ease-nitor in globals.css for CSS transitions.

export const EASE = [0.22, 1, 0.36, 1] as const;

/** Default for every motion component (set on MotionConfig). */
export const QUICK = { duration: 0.18, ease: EASE } as const;

/** Sheets and other surfaces that travel. */
export const TRAVEL = { duration: 0.32, ease: EASE } as const;

/** The one ceremonial movement: a record rising. */
export const RISE = { duration: 0.4, ease: EASE } as const;
