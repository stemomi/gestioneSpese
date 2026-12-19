// Disegna le icone dell'app (una moneta con una "S"), senza librerie: node scripts/icone.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const OUT = new URL('../public/icons/', import.meta.url);
const GREEN = [31, 111, 74];
const GOLD = [242, 201, 76];
const RIM = [201, 154, 30];

// Misure in frazioni del raggio della moneta.
const RIM_INNER = 0.86;
const BEND = 0.25; // raggio delle due curve della S
const STROKE = 0.1; // mezzo spessore della S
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

// Colore di un punto, o null se trasparente.
function colorAt(x, y, background) {
  const distance = Math.hypot(x, y);
  if (distance > 1) return background;
  if (onLetter(x, y)) return GREEN;
  return distance > RIM_INNER ? RIM : GOLD;
}

// coin: raggio della moneta rispetto al lato dell'immagine.
function draw(size, coin, background) {
  const SAMPLES = 4;
  const raw = Buffer.alloc(size * (size * 4 + 1)); // un byte di filtro per riga
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const sum = [0, 0, 0];
      let hits = 0;
      for (let i = 0; i < SAMPLES * SAMPLES; i++) {
        const x = (col + ((i % SAMPLES) + 0.5) / SAMPLES) / size - 0.5;
        const y = (row + (Math.floor(i / SAMPLES) + 0.5) / SAMPLES) / size - 0.5;
        const color = colorAt(x / coin, y / coin, background);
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

function svg() {
  const r = 30;
  const n = (value) => Number((32 + value * r).toFixed(2));
  const xy = (arc, deg) => point(arc, deg).map(n).join(' ');
  const [top, bottom] = ARCS;
  const path = `M${xy(top, 330)}A${BEND * r} ${BEND * r} 0 1 0 ${xy(top, 90)}`
    + `A${BEND * r} ${BEND * r} 0 1 1 ${xy(bottom, 510)}`;
  const hex = (color) => `#${color.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <circle cx="32" cy="32" r="${r}" fill="${hex(RIM)}"/>
  <circle cx="32" cy="32" r="${r * RIM_INNER}" fill="${hex(GOLD)}"/>
  <path d="${path}" fill="none" stroke="${hex(GREEN)}" stroke-width="${STROKE * 2 * r}" stroke-linecap="round"/>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('icon-192.png', OUT), draw(192, 0.48, null));
writeFileSync(new URL('icon-512.png', OUT), draw(512, 0.48, null));
// Maskable: sfondo pieno e soggetto entro l'80% centrale.
writeFileSync(new URL('maskable-512.png', OUT), draw(512, 0.34, GREEN));
writeFileSync(new URL('favicon.svg', OUT), svg());
console.log('Icone create in public/icons/');
