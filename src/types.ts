/** Dimensions for the SVG viewBox. */
export interface ViewBox {
  width: number;
  height: number;
}

/** Which edge the filled region is anchored to. */
export type Anchor = 'top' | 'bottom' | 'left' | 'right';

/** Handle returned by every animation factory. */
export interface AnimationInstance {
  /** The root SVG element. */
  readonly svg: SVGSVGElement;
  /** Stop the animation loop. The SVG remains in the DOM at its last frame. */
  stop(): void;
  /**
   * Resume the animation loop.
   * @param resume - If true, pick up where the animation was stopped.
   *                 If false (default), jump to the current point in the timeline.
   */
  start(resume?: boolean): void;
  /** Stop the animation loop and remove the SVG from the DOM. */
  destroy(): void;
}
