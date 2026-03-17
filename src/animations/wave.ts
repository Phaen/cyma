import type { AnimationInstance } from '../types';
import { assert, assertPositive, clamp, fmt, hermiteBezier, tukeyWindow, tukeyWindowDx } from '../math';
import { createPath } from '../svg';
import { createAnimation, type AnimationOptions } from '../engine';

/** A single sinusoidal component of the wave. */
export interface WaveComponent {
  /** Peak amplitude (relative weight — the wave is normalized to fill the viewBox height). */
  amplitude: number;
  /** Spatial frequency — number of full cycles across the viewport. */
  frequency: number;
  /** Initial phase offset in radians. Default: 0 */
  phase?: number;
  /** Angular velocity in rad/s (before global speed scaling). Negative = travel left. */
  speed: number;
}

export interface WaveOptions extends AnimationOptions {
  /** Number of cubic Bezier segments. Default: 20 */
  segments?: number;
  /** Sinusoidal components to superimpose. Default: a 4-wave preset. */
  waves?: WaveComponent[];
  /** Fraction of the width to taper at each edge (0–0.5). Default: 0 (hard borders). */
  taper?: number;
}

const DEFAULT_WAVES: WaveComponent[] = [
  { amplitude: 80, frequency: 1, phase: 0, speed: 0.3 },
  { amplitude: 40, frequency: 2.5, phase: 1.2, speed: -0.5 },
  { amplitude: 25, frequency: 4, phase: 0.8, speed: 0.7 },
  { amplitude: 15, frequency: 6.5, phase: 2.5, speed: -1.0 },
];

/**
 * Attach a traveling-wave animation to `container`.
 *
 * The wave is a superposition of sine components rendered as a smooth
 * SVG cubic-Bezier path. The filled region extends from the chosen
 * `anchor` edge to the wave contour.
 */
export function wave(container: Element, options: WaveOptions = {}): AnimationInstance {
  const segmentCount = options.segments ?? 20;
  const waves = options.waves ?? DEFAULT_WAVES;
  const taper = clamp(options.taper ?? 0, 0, 0.5);

  assertPositive({ segments: segmentCount });
  assert(waves.length > 0, 'waves must not be empty');
  for (const w of waves) {
    assertPositive({ 'wave amplitude': w.amplitude });
  }

  return createAnimation(container, options, ({ parent, fill, width, height }) => {
    const totalAmplitude = waves.reduce((sum, w) => sum + w.amplitude, 0);
    const scale = height / (2 * totalAmplitude);
    const segmentWidth = width / segmentCount;
    const parameterStep = (Math.PI * 2) / segmentCount;
    const taperWidth = taper * width;

    /** Superposition of all wave components at parameter n (unclamped). */
    function evaluate(n: number, phases: number[]): number {
      let y = totalAmplitude;
      for (let i = 0; i < waves.length; i++) {
        y += waves[i].amplitude * Math.sin(waves[i].frequency * n + phases[i]);
      }
      return y * scale;
    }

    /** Spatial derivative of the wave, scaled by the parameter step. */
    function derivative(n: number, phases: number[]): number {
      let dy = 0;
      for (let i = 0; i < waves.length; i++) {
        dy +=
          waves[i].amplitude *
          waves[i].frequency *
          Math.cos(waves[i].frequency * n + phases[i]);
      }
      return dy * parameterStep * scale;
    }

    const path = createPath(parent, fill);

    return (t) => {
      const phases = waves.map((w) => (w.phase ?? 0) + w.speed * t);

      let rawY = evaluate(0, phases);
      let e = tukeyWindow(0, width, taperWidth);
      let prevY = clamp(e * rawY, 0, height);
      let prevTangent = tukeyWindowDx(0, width, taperWidth) * rawY * segmentWidth + e * derivative(0, phases);
      let pathData = `M0,0 L0,${fmt(prevY)} `;

      for (let i = 0; i < segmentCount; i++) {
        const nextParam = (i + 1) * parameterStep;
        const nextX = (i + 1) * segmentWidth;
        rawY = evaluate(nextParam, phases);
        e = tukeyWindow(nextX, width, taperWidth);
        const nextY = clamp(e * rawY, 0, height);
        const nextTangent = tukeyWindowDx(nextX, width, taperWidth) * rawY * segmentWidth + e * derivative(nextParam, phases);

        pathData +=
          hermiteBezier(
            i * segmentWidth, prevY, prevTangent,
            nextX, nextY, nextTangent,
          ) + ' ';

        prevY = nextY;
        prevTangent = nextTangent;
      }

      pathData += `L${width},0 Z`;
      path.setAttribute('d', pathData);
    };
  });
}
