// Disegna le icone dell’app (due monete, con una "S"), senza librerie: node scripts/icone.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const OUT = new URL('../public/icons/', import.meta.url);
// Colori.
const BG_FROM = [47, 163, 116];
const BG_TO = [18, 80, 58];
const LETTER = [20, 85, 58];
const FRONT = { rim: [217, 154, 30], from: [255, 226, 142], to: [244, 186, 46] };
const BACK = { rim: [176, 122, 22], from: [240, 190, 70], to: [214, 154, 34] };

// Misure in frazioni del lato dell'immagine: centro e raggio delle due monete.
const BACK_COIN = { x: -0.1, y: -0.11, r: 0.23 };
const FRONT_COIN = { x: 0.06, y: 0.06, r: 0.29 };
const GAP = 0.025; // stacco fra le monete
const CORNER = 0.23; // angoli arrotondati dell'icona normale

// Misure in frazioni del raggio della moneta davanti.
const RIM_INNER = 0.85;
const BEND = 0.25; // raggio delle due curve della S
const STROKE = 0.105; // mezzo spessore della S
const ARCS = [
  { cy: -BEND, from: 90, to: 330 }, // curva alta, aperta in basso a destra
  { cy: BEND, from: 270, to: 510 }, // curva bassa, aperta in alto a sinistra
];

const rad = (deg) => (deg * Math.PI) / 180;
const point = (arc, deg) => [BEND * Math.cos(rad(deg)), arc.cy + BEND * Math.sin(rad(deg))];

function onLetter(x, y) {
  return ARCS.some((arc) => {
    const angle = (Math.atan2(y - arc.cy, x) * 180) / Math.PI;
    const turn = (((angle - arc.from) % 360) + 360) % 360;
    if (turn <= arc.to - arc.from) return Math.abs(Math.hypot(x, y - arc.cy) - BEND) <= STROKE;
    return [arc.from, arc.to].some((end) => {
      const [px, py] = point(arc, end);
      return Math.hypot(x - px, y - py) <= STROKE; // estremità arrotondate
    });
  });
}

const mix = (from, to, t) => from.map((v, i) => v + (to[i] - v) * Math.min(Math.max(t, 0), 1));
const hex = (color) => `#${color.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

// x e y vanno da -0,5 a 0,5.
function inRoundedSquare(x, y) {
  const dx = Math.max(Math.abs(x) - (0.5 - CORNER), 0);
  const dy = Math.max(Math.abs(y) - (0.5 - CORNER), 0);
  return Math.hypot(dx, dy) <= CORNER;
}

function coinColor(coin, colors, x, y) {
  const distance = Math.hypot(x - coin.x, y - coin.y) / coin.r;
  if (distance > 1) return null;
  if (distance > RIM_INNER) return colors.rim;
  return mix(colors.from, colors.to, 0.5 + (x - coin.x + y - coin.y) / (2 * coin.r));
}

// Colore di un punto, o null se trasparente. zoom ingrandisce il disegno.
function colorAt(x, y, { zoom, rounded }) {
  if (rounded && !inRoundedSquare(x, y)) return null;
  const background = mix(BG_FROM, BG_TO, (x + y + 1) / 2);
  const u = x / zoom;
  const v = y / zoom;
  const front = coinColor(FRONT_COIN, FRONT, u, v);
  if (front) {
    const inLetter = onLetter((u - FRONT_COIN.x) / FRONT_COIN.r, (v - FRONT_COIN.y) / FRONT_COIN.r);
    return inLetter ? LETTER : front;
  }
  if (Math.hypot(u - FRONT_COIN.x, v - FRONT_COIN.y) < FRONT_COIN.r + GAP) return background;
  return coinColor(BACK_COIN, BACK, u, v) ?? background;
}

function draw(size, options) {
  const SAMPLES = 4;
  const raw = Buffer.alloc(size * (size * 4 + 1)); // un byte di filtro per riga
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const sum = [0, 0, 0];
      let hits = 0;
      for (let i = 0; i < SAMPLES * SAMPLES; i++) {
        const x = (col + ((i % SAMPLES) + 0.5) / SAMPLES) / size - 0.5;
        const y = (row + (Math.floor(i / SAMPLES) + 0.5) / SAMPLES) / size - 0.5;
        const color = colorAt(x, y, options);
        if (!color) continue;
        hits++;
        color.forEach((value, c) => { sum[c] += value; });
      }
      const offset = row * (size * 4 + 1) + 1 + col * 4;
      if (hits) sum.forEach((value, c) => { raw[offset + c] = Math.round(value / hits); });
      raw[offset + 3] = Math.round((hits / (SAMPLES * SAMPLES)) * 255);
    }
  }
  return png(size, raw);
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size, raw) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bit, RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function svg(zoom) {
  const SIZE = 64;
  const n = (value) => Number((value * SIZE).toFixed(2));
  const at = (value) => n(value * zoom + 0.5);
  const len = (value) => n(value * zoom);
  const circle = ({ x, y }, r, fill) => `  <circle cx="${at(x)}" cy="${at(y)}" r="${len(r)}" fill="${fill}"/>`;
  const gradient = (id, from, to) => `    <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${hex(from)}"/><stop offset="1" stop-color="${hex(to)}"/>
    </linearGradient>`;

  const R = FRONT_COIN.r;
  const xy = (arc, deg) => {
    const [px, py] = point(arc, deg);
    return `${at(FRONT_COIN.x + px * R)} ${at(FRONT_COIN.y + py * R)}`;
  };
  const [top, bottom] = ARCS;
  const bend = len(BEND * R);
  const path = `M${xy(top, 330)}A${bend} ${bend} 0 1 0 ${xy(top, 90)}A${bend} ${bend} 0 1 1 ${xy(bottom, 510)}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
${gradient('bg', BG_FROM, BG_TO)}
${gradient('front', FRONT.from, FRONT.to)}
${gradient('back', BACK.from, BACK.to)}
  </defs>
  <rect width="${SIZE}" height="${SIZE}" rx="${n(CORNER)}" fill="url(#bg)"/>
${circle(BACK_COIN, BACK_COIN.r, hex(BACK.rim))}
${circle(BACK_COIN, BACK_COIN.r * RIM_INNER, 'url(#back)')}
${circle(FRONT_COIN, FRONT_COIN.r + GAP, 'url(#bg)')}
${circle(FRONT_COIN, FRONT_COIN.r, hex(FRONT.rim))}
${circle(FRONT_COIN, FRONT_COIN.r * RIM_INNER, 'url(#front)')}
  <path d="${path}" fill="none" stroke="${hex(LETTER)}" stroke-width="${len(STROKE * 2 * R)}" stroke-linecap="round"/>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('icon-192.png', OUT), draw(192, { zoom: 1.12, rounded: true }));
writeFileSync(new URL('icon-512.png', OUT), draw(512, { zoom: 1.12, rounded: true }));
// Maskable: sfondo pieno e monete entro l'80% centrale.
writeFileSync(new URL('maskable-512.png', OUT), draw(512, { zoom: 1, rounded: false }));
writeFileSync(new URL('favicon.svg', OUT), svg(1.12));
console.log('Icone create in public/icons/');
