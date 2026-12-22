/**
 * Update 6 · D2 / §18 — the shared motion of VOIDEX. One place for the curves the shell and the apps
 * reuse, so the same kind of surface moves the same way everywhere.
 *
 *   EASE        quick start, long soft finish: panels, menus, pages (no bounce)
 *   SHEET_IN    bottom sheets coming up: a short spring that runs a few px past and settles back
 *               (the «rubber» of the reference videos), damped so it never wobbles
 *   SHEET_OUT   sheets going away: a plain quick slide, nothing springs on the way out
 *   SHEET_DRAG  how far a sheet stretches when pulled the wrong way (up): a little, like rubber
 *
 * Reduced motion (the system setting): sheets only fade, nothing springs or slides.
 */
export const EASE = [0.22, 1, 0.36, 1] as const;
export const SHEET_IN = { type: "spring", stiffness: 520, damping: 34, mass: 0.85, restDelta: 0.5 } as const;
export const SHEET_OUT = { duration: 0.22, ease: [0.4, 0, 1, 1] } as const;
export const SHEET_DRAG = { top: 0.06, bottom: 0.6 } as const;
/** A sheet let go this far down (px) or this fast (px/s) closes. */
export const SHEET_CLOSE = { offset: 120, velocity: 600 } as const;

/** The enter / leave of a bottom sheet (or of a dialog, which only fades and scales a little). */
export function sheetMotion(kind: "sheet" | "dialog", reduce: boolean | null) {
  if (reduce) return { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.16 } };
  if (kind === "dialog") return { initial: { opacity: 0, scale: 0.96, y: 8 }, animate: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.2, ease: EASE } }, exit: { opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.16, ease: EASE } } };
  return { initial: { y: "100%" }, animate: { y: 0, transition: SHEET_IN }, exit: { y: "100%", transition: SHEET_OUT } };
}
