import type { ViewBox, Anchor, AnimationInstance } from './types';
import { createSvg } from './svg';
import { createLoop } from './loop';

export interface AnimationOptions {
  viewBox?: ViewBox;
  speed?: number;
  fill?: string;
  anchor?: Anchor;
  height?: string;
}

export interface RendererContext {
  svg: SVGSVGElement;
  width: number;
  height: number;
  fill: string;
  anchor: Anchor;
}

export type Renderer = (ctx: RendererContext) => (time: number) => void;

export function createAnimation(
  container: Element,
  options: AnimationOptions,
  renderer: Renderer,
): AnimationInstance {
  const viewBox = options.viewBox ?? { width: 1440, height: 320 };
  const speed = options.speed ?? 1;
  const fill = options.fill ?? 'currentColor';
  const anchor = options.anchor ?? 'top';

  const svg = createSvg(container, viewBox, options.height);
  const draw = renderer({ svg, width: viewBox.width, height: viewBox.height, fill, anchor });

  const loop = createLoop(
    (time) => draw(time * speed),
    () => svg.remove(),
  );

  return { svg, ...loop };
}
