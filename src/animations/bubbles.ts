import type { AnimationInstance } from '../types';
import { assert, assertPositive, fmt, easeInQuad, hermiteBezier, distribute, tukeyWindow, tukeyWindowDx, type Distribution } from '../math';
import { createPath, createCircle, createGroup } from '../svg';
import { createAnimation, type AnimationOptions } from '../engine';

export interface BubblesOptions extends AnimationOptions {
  /** Bezier segments per bump curve. Default: 12 */
  segments?: number;
  /** Number of bubbles. Default: 8 */
  count?: number;
  /** Bubble radius as a fraction of the viewBox height (0–1). A number sets the max (min defaults to 40% of max). Default: 0.3 */
  size?: number | { min: number; max: number };
  /** Maximum fade duration in seconds. Default: 6 */
  fadeDuration?: number;
  /** How fade durations are spread across bubbles. Default: 'flat' */
  fadeDistribution?: Distribution;
  /** How travel distances are spread across bubbles. Default: 'linear' */
  distanceDistribution?: Distribution;
  /** Fraction of the width to taper at each edge (0–0.5). Default: 0 (hard borders). */
  taper?: number;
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
  const sizeOpt = options.size ?? 0.3;
  const fadeDuration = options.fadeDuration ?? 6;
  const fadeDistribution = options.fadeDistribution ?? 'flat';
  const distanceDistribution = options.distanceDistribution ?? 'linear';
  const taper = Math.max(0, Math.min(0.5, options.taper ?? 0));

  assertPositive({ segments: segmentsPerBump, count: bubbleCount, fadeDuration });
  if (typeof sizeOpt === 'number') {
    assert(sizeOpt > 0 && sizeOpt <= 1, 'size must be in (0, 1]');
  } else {
    assertPositive({ 'size.min': sizeOpt.min });
    assert(sizeOpt.max > 0 && sizeOpt.max <= 1, 'size.max must be in (0, 1]');
    assert(sizeOpt.min <= sizeOpt.max, 'size.min must be <= size.max');
  }

  return createAnimation(
    container,
    options,
    ({ parent, fill, width, height }) => {
      const parameterStep = 2 / segmentsPerBump;
      const maxRadius = (typeof sizeOpt === 'number' ? sizeOpt : sizeOpt.max) * height;
      const minRadius = (typeof sizeOpt === 'number' ? sizeOpt * 0.4 : sizeOpt.min) * height;
      const taperWidth = taper * width;

      assert(width > 2 * (taperWidth + maxRadius), 'taper + size too large for container width');

      const path = createPath(parent, fill);
      const circleGroup = createGroup(parent, fill);
      const bumps = generateBumps(bubbleCount, width, height, circleGroup, minRadius, maxRadius, fadeDuration, fadeDistribution, distanceDistribution, taperWidth);

      return (t) => {
        let pathData = '';

        for (const bump of bumps) {
          const phase = ((t + bump.phaseOffset) % bump.totalDuration + bump.totalDuration) % bump.totalDuration;

          if (phase < bump.growDuration) {
            pathData += drawGrowPhase(bump, phase, segmentsPerBump, parameterStep, width, taperWidth);
          } else if (phase < bump.growDuration + bump.riseDuration) {
            drawRisePhase(bump, phase);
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
  taperWidth: number,
): Bump[] {
  const bumps: Bump[] = [];

  // First pass: compute raw distribution fractions and find maxima for normalization.
  const raw: { seed: number; centerX: number; radius: number; distFrac: number; fadeFrac: number; pauseDuration: number }[] = [];
  let maxDistFrac = 0;
  let maxFadeFrac = 0;

  for (let i = 0; i < count; i++) {
    const seed = (i * 7 + 3) % count;
    const radius = minRadius + (maxRadius - minRadius) * distribute(seed, 'linear', 2);
    // Place bubbles so their mature semicircle (radius) stays outside the taper zone.
    // The wide early tail extends into the taper zone and is smoothly enveloped to zero.
    const inset = taperWidth + radius;
    const centerX = inset + ((i + 0.5) / count) * (width - 2 * inset);
    const distFrac = distribute(seed, distanceDistribution, 0);
    const fadeFrac = distribute(seed, fadeDistribution, 1);
    if (distFrac > maxDistFrac) maxDistFrac = distFrac;
    if (fadeFrac > maxFadeFrac) maxFadeFrac = fadeFrac;

    raw.push({
      seed,
      centerX,
      radius,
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
    const growDuration = (2 * b.radius) / velocity;
    bumps.push({
      centerX: b.centerX,
      radius: b.radius,
      initialWidth: b.radius * 8 + b.seed * 6,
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

/**
 * Internal state for a single bubble across its grow / rise / pause cycle.
 */
interface Bump {
  centerX: number;
  radius: number;
  initialWidth: number;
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

/** Render a bump's grow phase and return the SVG path fragment. */
function drawGrowPhase(
  bump: Bump,
  phase: number,
  segmentsPerBump: number,
  parameterStep: number,
  width: number,
  taperWidth: number,
): string {
  const progress = phase / bump.growDuration;
  const eased = easeInQuad(progress);
  const exponent = bump.initialExponent + (0.5 - bump.initialExponent) * eased;
  const halfWidth = bump.initialWidth + (bump.radius - bump.initialWidth) * progress;
  const amplitude = bump.radius * eased;

  bump.circle.setAttribute('opacity', '0');

  if (amplitude <= 0) {
    return '';
  }

  /** Curve height at parameter u in [-1, 1]. */
  const curveY = (u: number): number => {
    const q = 1 - u * u;
    return q > 0 ? amplitude * Math.pow(q, exponent) : 0;
  };

  /** Tangent of the curve in parameter space. */
  const curveTangent = (u: number): number => {
    const clamped = Math.max(-1 + 0.01, Math.min(1 - 0.01, u));
    const q = 1 - clamped * clamped;
    return -2 * amplitude * exponent * clamped * Math.pow(q, exponent - 1) * parameterStep;
  };

  let prevX = bump.centerX - halfWidth;
  let prevRawY = curveY(-1);
  let prevE = tukeyWindow(prevX, width, taperWidth);
  let prevY = prevRawY * prevE;
  let prevTangent = curveTangent(-1) * prevE + prevRawY * tukeyWindowDx(prevX, width, taperWidth) * halfWidth * parameterStep;
  let pathFragment = `M${fmt(prevX)},0 `;

  for (let j = 1; j <= segmentsPerBump; j++) {
    const nextU = -1 + j * parameterStep;
    const nextX = bump.centerX + nextU * halfWidth;
    const nextRawY = curveY(nextU);
    const nextE = tukeyWindow(nextX, width, taperWidth);
    const nextY = nextRawY * nextE;
    const nextTangent = curveTangent(nextU) * nextE + nextRawY * tukeyWindowDx(nextX, width, taperWidth) * halfWidth * parameterStep;

    pathFragment += hermiteBezier(
      prevX, prevY, prevTangent,
      nextX, nextY, nextTangent,
    ) + ' ';

    prevX = nextX;
    prevY = nextY;
    prevTangent = nextTangent;
  }

  return pathFragment + 'Z ';
}

/** Update a bump's circle during its rise (float away from edge + fade out). */
function drawRisePhase(bump: Bump, phase: number): void {
  const elapsed = phase - bump.growDuration;
  bump.circle.setAttribute('cx', fmt(bump.centerX));
  bump.circle.setAttribute('cy', fmt(bump.detachVelocity * elapsed));
  bump.circle.setAttribute('opacity', Math.max(0, 1 - bump.fadeRate * elapsed).toFixed(3));
}
