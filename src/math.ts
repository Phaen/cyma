/** Throw a RangeError when `condition` is false. */
export function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new RangeError(`Cyma: ${message}`);
}

/** Assert every value is > 0. Keys are used in error messages. */
export function assertPositive(values: Record<string, number>): void {
  for (const [name, value] of Object.entries(values)) {
    assert(value > 0, `${name} must be > 0`);
  }
}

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

/** Distribution shape for per-element variation. */
export type Distribution = 'flat' | 'linear' | 'normal';

/** Deterministic pseudo-random hash in (0, 1). */
function hash(seed: number, salt: number): number {
  let h = (seed * 2654435761 + salt * 340573321) | 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Map a seed to a value in (0, 1) shaped by the distribution.
 * Use different `salt` values to decorrelate multiple distributions
 * derived from the same seed.
 *
 * - flat:   always 1 (all elements identical)
 * - linear: uniform spread (equal chance of any value)
 * - normal: Bates distribution (n=3) — averages three uniform samples
 *           for a bell-curve approximation via the central limit theorem
 */
export function distribute(seed: number, distribution: Distribution, salt = 0): number {
  if (distribution === 'flat') return 1;
  if (distribution === 'linear') return hash(seed, salt);
  return (hash(seed, salt) + hash(seed, salt + 100) + hash(seed, salt + 200)) / 3;
}

/** Quadratic ease-in: t in [0,1] -> t^2. */
export function easeInQuad(t: number): number {
  return t * t;
}

/** Tukey window: 1 in the middle, cosine taper to 0 at edges. */
export function tukeyWindow(x: number, width: number, fadeWidth: number): number {
  if (fadeWidth <= 0) return 1;
  if (x <= 0 || x >= width) return 0;
  if (x < fadeWidth) return 0.5 * (1 - Math.cos(Math.PI * x / fadeWidth));
  if (x > width - fadeWidth) return 0.5 * (1 - Math.cos(Math.PI * (width - x) / fadeWidth));
  return 1;
}

/** Derivative of the Tukey window with respect to x. */
export function tukeyWindowDx(x: number, width: number, fadeWidth: number): number {
  if (fadeWidth <= 0) return 0;
  if (x <= 0 || x >= width) return 0;
  if (x < fadeWidth) return (Math.PI / (2 * fadeWidth)) * Math.sin(Math.PI * x / fadeWidth);
  if (x > width - fadeWidth) return -(Math.PI / (2 * fadeWidth)) * Math.sin(Math.PI * (width - x) / fadeWidth);
  return 0;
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
