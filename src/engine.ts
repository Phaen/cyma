import type { ViewBox, Anchor, AnimationInstance } from './types';
import { assertPositive } from './math';
import { createSvg, createTransformGroup } from './svg';
import { createLoop } from './loop';

export interface AnimationOptions {
  viewBox?: ViewBox;
  speed?: number;
  fill?: string;
  anchor?: Anchor;
  height?: string;
}

export interface RendererContext {
  parent: SVGGElement;
  width: number;
  height: number;
  fill: string;
}

export type Renderer = (ctx: RendererContext) => (time: number) => void;

export function createAnimation(
  container: Element,
  options: AnimationOptions,
  renderer: Renderer,
): AnimationInstance {
  const speed = options.speed ?? 1;
  const fill = options.fill ?? 'currentColor';
  const anchor = options.anchor ?? 'top';

  assertPositive({ speed });
  if (options.viewBox) {
    assertPositive({ 'viewBox.width': options.viewBox.width, 'viewBox.height': options.viewBox.height });
  }
  const isVertical = anchor === 'left' || anchor === 'right';

  function detectViewBox(): ViewBox {
    if (options.viewBox) return options.viewBox;
    const rect = container.getBoundingClientRect();
    const edgeLength = isVertical ? rect.height : rect.width;
    const thickness = isVertical ? rect.width : rect.height;
    if (edgeLength > 0 && thickness > 0) {
      const scale = 1440 / edgeLength;
      return { width: 1440, height: Math.round(thickness * scale) };
    }
    return { width: 1440, height: 320 };
  }

  function applySvgViewBox(viewBox: ViewBox): void {
    const svgVB = isVertical ? { width: viewBox.height, height: viewBox.width } : viewBox;
    svg.setAttribute('viewBox', `0 0 ${svgVB.width} ${svgVB.height}`);
  }

  function rebuild(viewBox: ViewBox): (time: number) => void {
    const svgVB = isVertical ? { width: viewBox.height, height: viewBox.width } : viewBox;
    while (svg.firstChild) svg.firstChild.remove();
    const parent = createTransformGroup(svg, anchor, svgVB.width, svgVB.height);
    return renderer({ parent, width: viewBox.width, height: viewBox.height, fill });
  }

  let currentViewBox = detectViewBox();
  const svg = createSvg(container, isVertical
    ? { width: currentViewBox.height, height: currentViewBox.width }
    : currentViewBox, options.height);
  let draw = rebuild(currentViewBox);

  let observer: ResizeObserver | undefined;
  if (!options.viewBox) {
    observer = new ResizeObserver(() => {
      const newViewBox = detectViewBox();
      if (newViewBox.width === currentViewBox.width && newViewBox.height === currentViewBox.height) return;
      currentViewBox = newViewBox;
      applySvgViewBox(newViewBox);
      draw = rebuild(newViewBox);
    });
    observer.observe(container);
  }

  const loop = createLoop(
    (time) => draw(time * speed),
    () => {
      observer?.disconnect();
      svg.remove();
    },
  );

  return { svg, ...loop };
}
