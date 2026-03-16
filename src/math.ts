/** Clamp a value to [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Format a number to 1 decimal place for compact SVG path data. */
export function fmt(n: number): string {
  return n.toFixed(1);
}

/** Wall-clock time in seconds. All animations derive from this single source
 *  so they stay in sync regardless of frame rate or tab throttling. */
export function wallClock(): number {
  return Date.now() / 1000;
}

/** Quadratic ease-in: t in [0,1] -> t^2. */
export function easeInQuad(t: number): number {
  return t * t;
}

/**
 * Build a cubic Bezier "C" command from Hermite interpolation data.
 *
 * Given two endpoints (x0,y0) and (x1,y1) with tangent y-components
 * `tangent0` and `tangent1` (each = dy/du * du, i.e. scaled by the
 * parameter step), this computes the standard Hermite-to-Bezier
 * control points:
 *
 *   CP1 = (x0 + dx/3,  y0 + tangent0/3)
 *   CP2 = (x1 - dx/3,  y1 - tangent1/3)
 */
export function hermiteBezier(
  x0: number,
  y0: number,
  tangent0: number,
  x1: number,
  y1: number,
  tangent1: number,
): string {
  const dx3 = (x1 - x0) / 3;
  return (
    `C${fmt(x0 + dx3)},${fmt(y0 + tangent0 / 3)} ` +
    `${fmt(x1 - dx3)},${fmt(y1 - tangent1 / 3)} ` +
    `${fmt(x1)},${fmt(y1)}`
  );
}
