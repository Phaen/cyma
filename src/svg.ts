import type { ViewBox, Anchor } from './types';

const NS = 'http://www.w3.org/2000/svg';

/** Create an <svg> element and append it to `container`. */
export function createSvg(container: Element, viewBox: ViewBox, height?: string): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${viewBox.width} ${viewBox.height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  Object.assign(svg.style, {
    display: 'block',
    width: '100%',
    ...(height != null && { height }),
  });
  container.appendChild(svg);
  return svg;
}

/** Create a <path> element with a given fill and append it to `parent`. */
export function createPath(parent: SVGElement, fill: string): SVGPathElement {
  const path = document.createElementNS(NS, 'path');
  path.style.fill = fill;
  parent.appendChild(path);
  return path;
}

/** Create a <circle> element (initially invisible) and append it to `parent`. */
export function createCircle(parent: SVGElement, r: number): SVGCircleElement {
  const circle = document.createElementNS(NS, 'circle');
  circle.setAttribute('r', String(r));
  circle.setAttribute('opacity', '0');
  parent.appendChild(circle);
  return circle;
}

/** Create a <g> element with a given fill and append it to `parent`. */
export function createGroup(parent: SVGElement, fill: string): SVGGElement {
  const g = document.createElementNS(NS, 'g');
  g.style.fill = fill;
  parent.appendChild(g);
  return g;
}

/** Create a <g> element with the appropriate SVG transform for `anchor` and append it to `parent`. */
export function createTransformGroup(parent: SVGElement, anchor: Anchor, width: number, height: number): SVGGElement {
  const g = document.createElementNS(NS, 'g');

  switch (anchor) {
    case 'bottom':
      g.setAttribute('transform', `translate(0,${height}) scale(1,-1)`);
      break;
    case 'left':
      g.setAttribute('transform', `translate(0,${height}) rotate(-90)`);
      break;
    case 'right':
      g.setAttribute('transform', `translate(${width},0) rotate(90)`);
      break;
    // 'top' needs no transform
  }

  parent.appendChild(g);
  return g;
}
