// Grafico ad anello delle spese, disegnato a mano in SVG.
import { CATEGORIES } from './parser.js';

const SVG = 'http://www.w3.org/2000/svg';
const RADIUS = 78;
const LENGTH = 2 * Math.PI * RADIUS;
const GAP = 2; // spazio fra gli spicchi

function node(tag, attributes, text) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

/**
 * @param {SVGElement} svg
 * @param {{category:string, totale:number, percentuale:number}[]} rows
 * @param {{selected:string|null, total:number, format:(n:number)=>string, onSelect:(c:string)=>void}} options
 */
export function drawDonut(svg, rows, { selected, total, format, onSelect }) {
  // Ordine fisso delle categorie: i colori vicini restano quelli verificati insieme.
  const ordered = [...rows].sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
  const current = rows.find((row) => row.category === selected);

  let start = 0;
  const slices = ordered.map(({ category, totale, percentuale }) => {
    const length = (totale / total) * LENGTH;
    const visible = ordered.length > 1 ? Math.max(length - GAP, 1) : length;
    const slice = node('circle', {
      cx: 100,
      cy: 100,
      r: RADIUS,
      class: `slice cat-${category}${current && category !== selected ? ' dimmed' : ''}`,
      'stroke-dasharray': `${visible} ${LENGTH - visible}`,
      'stroke-dashoffset': -start,
      transform: 'rotate(-90 100 100)',
    });
    slice.append(node('title', {}, `${category}: ${format(totale)} (${percentuale.toLocaleString('it-IT')}%)`));
    slice.addEventListener('click', () => onSelect(category));
    start += length;
    return slice;
  });

  svg.replaceChildren(
    ...slices,
    node('text', { x: 100, y: 92, class: 'donut-label' }, current?.category ?? 'Spese'),
    node('text', { x: 100, y: 116, class: 'donut-value' }, format(current?.totale ?? total)),
  );
}
