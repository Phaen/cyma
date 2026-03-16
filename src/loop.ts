import { wallClock } from './math';

/**
 * Create a requestAnimationFrame loop driven by wall-clock time.
 *
 * - Performs one synchronous draw immediately (avoids empty-frame flash).
 * - Returns stop / start / destroy controls.
 * - The loop passes adjusted time (accounting for paused durations) to `draw`.
 * - `cleanup` is called once on destroy (e.g. to remove the SVG element).
 */
export function createLoop(
  draw: (time: number) => void,
  cleanup?: () => void,
) {
  let rafId: number | null = null;
  let running = true;
  let delta = 0;
  let stopTime = 0;

  function now() {
    return wallClock() - delta;
  }

  function tick() {
    draw(now());
    if (running) {
      rafId = requestAnimationFrame(tick);
    }
  }

  // Synchronous first draw
  draw(now());
  rafId = requestAnimationFrame(tick);

  return {
    stop() {
      running = false;
      stopTime = wallClock();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    start(resume = false) {
      if (!running) {
        if (resume) {
          delta += wallClock() - stopTime;
        } else {
          delta = 0;
        }
        running = true;
        rafId = requestAnimationFrame(tick);
      }
    },
    destroy() {
      running = false;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      cleanup?.();
    },
  };
}
