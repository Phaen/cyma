import type { AnimationInstance } from '../types';
import { fmt, easeInQuad, hermiteBezier, distribute, type Distribution } from '../math';
import { createPath, createCircle, createGroup } from '../svg';
import { createAnimation, type AnimationOptions } from '../engine';

export interface BubblesOptions extends AnimationOptions {
  /** Bezier segments per bump curve. Default: 12 */
  segments?: number;
  /** Number of bubbles. Default: 8 */
  count?: number;
  /** Bubble radius in viewBox units. A number sets the max (min defaults to 40% of max). Default: 35 */
  size?: number | { min: number; max: number };
  /** Maximum fade duration in seconds. Default: 6 */
  fadeDuration?: number;
  /** How fade durations are spread across bubbles. Default: 'flat' */
  fadeDistribution?: Distribution;
  /** How travel distances are spread across bubbles. Default: 'linear' */
  distanceDistribution?: Distribution;
}

/**
 * Internal state for a single bubble across its grow / rise / pause cycle.
 *
 * Curve family during grow: y(u) = A (1 - u^2)^a,  u in [-1, 1]
 *
 * Parameters sweep via quadratic ease-in (p^2):
 *   a : a0 -> 0.5   (exponent: gaussian-like -> semicircle)
 *   w : w0 -> r     (half-width: wide -> radius)
 *   A : A0 -> r     (amplitude: submerged -> radius)
 *
 * At (a, w, A) = (0.5, r, r) the curve becomes an exact semicircle.
 * The circle then detaches with velocity v = dA/dt|p=1 and fades out.
 */
interface Bump {
  centerX: number;
  radius: number;
  initialWidth: number;
  initialAmplitude: number;
  initialExponent: number;
  growDuration: number;
  riseDuration: number;
  pauseDuration: number;
  totalDuration: number;
  detachVelocity: number;
  fadeRate: number;
  phaseOffset: number;
  circle: SVGCircleElement;
}

/**
 * Attach a bubbles animation to `container`.
 *
 * Bumps emerge from the anchor edge as parametric curves that smoothly
 * morph into semicircles, then detach and float away as fading circles.
 */
export function bubbles(
  container: Element,
  options: BubblesOptions = {},
): AnimationInstance {
  const segmentsPerBump = options.segments ?? 12;
  const bubbleCount = options.count ?? 8;
  const sizeOpt = options.size ?? 35;
  const minRadius = typeof sizeOpt === 'number' ? sizeOpt * 0.4 : sizeOpt.min;
  const maxRadius = typeof sizeOpt === 'number' ? sizeOpt : sizeOpt.max;
  const fadeDuration = options.fadeDuration ?? 6;
  const fadeDistribution = options.fadeDistribution ?? 'flat';
  const distanceDistribution = options.distanceDistribution ?? 'linear';

  return createAnimation(
    container,
    { ...options, viewBox: options.viewBox ?? { width: 1440, height: 160 } },
    ({ svg, fill, width, height, anchor }) => {
      const parameterStep = 2 / segmentsPerBump;
      const edgeY = anchor === 'bottom' ? height : 0;
      const dir = anchor === 'bottom' ? -1 : 1;

      const path = createPath(svg, fill);
      const circleGroup = createGroup(svg, fill);
      const bumps = generateBumps(bubbleCount, width, height, circleGroup, minRadius, maxRadius, fadeDuration, fadeDistribution, distanceDistribution);

      return (t) => {
        let pathData = '';

        for (const bump of bumps) {
          const phase = ((t + bump.phaseOffset) % bump.totalDuration + bump.totalDuration) % bump.totalDuration;

          if (phase < bump.growDuration) {
            pathData += drawGrowPhase(bump, phase, edgeY, dir, segmentsPerBump, parameterStep);
          } else if (phase < bump.growDuration + bump.riseDuration) {
            drawRisePhase(bump, phase, edgeY, dir);
          } else {
            bump.circle.setAttribute('opacity', '0');
          }
        }

        path.setAttribute('d', pathData);
      };
    },
  );
}

/** Generate all bumps deterministically from their index. */
function generateBumps(
  count: number,
  width: number,
  height: number,
  circleGroup: SVGGElement,
  minRadius: number,
  maxRadius: number,
  fadeDuration: number,
  fadeDistribution: Distribution,
  distanceDistribution: Distribution,
): Bump[] {
  const bumps: Bump[] = [];

  // First pass: compute raw distribution fractions and find maxima for normalization.
  const raw: { seed: number; radius: number; initialAmplitude: number; distFrac: number; fadeFrac: number; pauseDuration: number }[] = [];
  let maxDistFrac = 0;
  let maxFadeFrac = 0;

  for (let i = 0; i < count; i++) {
    const seed = (i * 7 + 3) % count;
    const radius = minRadius + (maxRadius - minRadius) * distribute(seed, 'linear', 2);
    const distFrac = distribute(seed, distanceDistribution, 0);
    const fadeFrac = distribute(seed, fadeDistribution, 1);
    if (distFrac > maxDistFrac) maxDistFrac = distFrac;
    if (fadeFrac > maxFadeFrac) maxFadeFrac = fadeFrac;

    raw.push({
      seed,
      radius,
      initialAmplitude: -radius * 0.4,
      distFrac,
      fadeFrac,
      pauseDuration: 1.2 + ((seed * 13) % 7) * 0.5,
    });
  }

  // Second pass: normalize and derive velocity + growDuration from distance and fade.
  for (let i = 0; i < count; i++) {
    const b = raw[i];
    const reach = (b.distFrac / maxDistFrac) * height;
    const riseDuration = (b.fadeFrac / maxFadeFrac) * fadeDuration;
    const fadeRate = 1 / riseDuration;
    const velocity = (reach - b.radius) / riseDuration;
    const growDuration = (2 * (b.radius - b.initialAmplitude)) / velocity;
    bumps.push({
      centerX: ((i + 0.5) / count) * width,
      radius: b.radius,
      initialWidth: b.radius * 3 + b.seed * 4,
      initialAmplitude: b.initialAmplitude,
      initialExponent: 3 + (b.seed % 4) * 0.5,
      growDuration,
      riseDuration,
      pauseDuration: b.pauseDuration,
      totalDuration: growDuration + riseDuration + b.pauseDuration,
      detachVelocity: velocity,
      fadeRate,
      phaseOffset: i * 1.7 + b.seed * 0.9,
      circle: createCircle(circleGroup, b.radius),
    });
  }

  return bumps;
}

/** Render a bump's grow phase and return the SVG path fragment. */
function drawGrowPhase(
  bump: Bump,
  phase: number,
  edgeY: number,
  dir: number,
  segmentsPerBump: number,
  parameterStep: number,
): string {
  const progress = phase / bump.growDuration;
  const eased = easeInQuad(progress);
  const exponent = bump.initialExponent + (0.5 - bump.initialExponent) * eased;
  const halfWidth = bump.initialWidth + (bump.radius - bump.initialWidth) * eased;
  const amplitude = bump.initialAmplitude + (bump.radius - bump.initialAmplitude) * eased;

  bump.circle.setAttribute('opacity', '0');

  if (amplitude <= 0) {
    return '';
  }

  /** Curve height at parameter u in [-1, 1]. */
  const curveY = (u: number): number => {
    const q = 1 - u * u;
    return q > 0 ? amplitude * Math.pow(q, exponent) : 0;
  };

  /** Tangent of the curve in parameter space, clamped to avoid infinite slopes. */
  const curveTangent = (u: number): number => {
    const clamped = Math.max(-1 + 0.01, Math.min(1 - 0.01, u));
    const q = 1 - clamped * clamped;
    return 2 * amplitude * exponent * clamped * Math.pow(q, exponent - 1) * parameterStep;
  };

  let prevU = -1;
  let prevY = edgeY;
  let prevTangent = curveTangent(-1) * (-dir);
  let pathFragment = `M${fmt(bump.centerX - halfWidth)},${edgeY} `;

  for (let j = 1; j <= segmentsPerBump; j++) {
    const nextU = -1 + j * parameterStep;
    const nextX = bump.centerX + nextU * halfWidth;
    const nextY = edgeY + dir * curveY(nextU);
    const nextTangent = curveTangent(nextU) * (-dir);

    pathFragment += hermiteBezier(
      bump.centerX + prevU * halfWidth, prevY, prevTangent,
      nextX, nextY, nextTangent,
    ) + ' ';

    prevU = nextU;
    prevY = nextY;
    prevTangent = nextTangent;
  }

  return pathFragment + 'Z ';
}

/** Update a bump's circle during its rise (float away from edge + fade out). */
function drawRisePhase(bump: Bump, phase: number, edgeY: number, dir: number): void {
  const elapsed = phase - bump.growDuration;
  bump.circle.setAttribute('cx', fmt(bump.centerX));
  bump.circle.setAttribute('cy', fmt(edgeY + dir * bump.detachVelocity * elapsed));
  bump.circle.setAttribute('opacity', Math.max(0, 1 - bump.fadeRate * elapsed).toFixed(3));
}
