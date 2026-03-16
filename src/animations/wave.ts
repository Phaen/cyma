import type { AnimationInstance } from '../types';
import { clamp, fmt, hermiteBezier } from '../math';
import { createPath } from '../svg';
import { createAnimation, type AnimationOptions } from '../engine';

/** A single sinusoidal component of the wave. */
export interface WaveComponent {
  /** Peak amplitude in viewBox units. */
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

  return createAnimation(container, options, ({ svg, fill, width, height, anchor }) => {
    const totalAmplitude = waves.reduce((sum, w) => sum + w.amplitude, 0);
    const segmentWidth = width / segmentCount;
    const parameterStep = (Math.PI * 2) / segmentCount;

    const toY = anchor === 'bottom' ? (y: number) => height - y : (y: number) => y;
    const tangentSign = anchor === 'bottom' ? -1 : 1;
    const edgeY = anchor === 'bottom' ? height : 0;

    /** Superposition of all wave components at parameter n. */
    function evaluate(n: number, phases: number[]): number {
      let y = totalAmplitude;
      for (let i = 0; i < waves.length; i++) {
        y += waves[i].amplitude * Math.sin(waves[i].frequency * n + phases[i]);
      }
      return clamp(y, 0, height);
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
      return dy * parameterStep;
    }

    const path = createPath(svg, fill);

    return (t) => {
      const phases = waves.map((w) => (w.phase ?? 0) + w.speed * t);

      let prevY = evaluate(0, phases);
      let prevTangent = derivative(0, phases);
      let pathData = `M0,${edgeY} L0,${fmt(toY(prevY))} `;

      for (let i = 0; i < segmentCount; i++) {
        const nextParam = (i + 1) * parameterStep;
        const nextX = (i + 1) * segmentWidth;
        const nextY = evaluate(nextParam, phases);
        const nextTangent = derivative(nextParam, phases);

        pathData +=
          hermiteBezier(
            i * segmentWidth, toY(prevY), prevTangent * tangentSign,
            nextX, toY(nextY), nextTangent * tangentSign,
          ) + ' ';

        prevY = nextY;
        prevTangent = nextTangent;
      }

      pathData += `L${width},${edgeY} Z`;
      path.setAttribute('d', pathData);
    };
  });
}
