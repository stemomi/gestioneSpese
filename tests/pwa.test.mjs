import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appFiles, readSw } from '../scripts/versione.mjs';

const read = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url));
const manifest = JSON.parse(read('manifest.webmanifest'));

test('il manifest usa percorsi relativi', () => {
  assert.equal(manifest.name, 'Spiccioli');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
});

test('le icone esistono e hanno la misura dichiarata', () => {
  for (const { src, sizes } of manifest.icons) {
    const data = read(src);
    assert.equal(`${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`, sizes, src);
  }
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'));
});

test('nessun percorso inizia con /', () => {
  for (const name of appFiles().files) {
    if (name.includes('vendor/') || name.endsWith('.png')) continue;
    assert.doesNotMatch(read(name).toString(), /(?:href|src)="\/|(?:from|import\(|register\(|url\()\s*['"]\//, name);
  }
});

test('la versione del service worker è aggiornata (altrimenti: npm run versione)', () => {
  const app = appFiles();
  const sw = readSw();
  assert.deepEqual(sw.files, app.files);
  assert.equal(sw.hash, app.hash);
  assert.ok(sw.version >= 1);
});
