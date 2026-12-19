// Aggiorna in sw.js l'elenco dei file e, se sono cambiati, il numero di versione: npm run versione
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const SW = join(PUBLIC, 'sw.js');
const TEXT = /\.(html|css|js|svg|webmanifest|LICENSE)$/;

/** File da tenere in cache (tutti tranne sw.js) e impronta del loro contenuto. */
export function appFiles() {
  const files = readdirSync(PUBLIC, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(PUBLIC, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((name) => name !== 'sw.js')
    .sort();

  const hash = createHash('sha256');
  for (const name of files) {
    let content = readFileSync(join(PUBLIC, name));
    if (TEXT.test(name)) content = content.toString('utf8').replaceAll('\r\n', '\n');
    hash.update(name).update(content);
  }
  return { files: files.map((name) => `./${name}`), hash: hash.digest('hex').slice(0, 16) };
}

/** I tre valori scritti in sw.js. */
export function readSw() {
  const source = readFileSync(SW, 'utf8');
  return {
    source,
    version: Number(source.match(/^const VERSION = (\d+);/m)[1]),
    hash: source.match(/^const FILES_HASH = '(\w*)';/m)[1],
    files: [...source.match(/^const FILES = \[([^\]]*)\];/m)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const app = appFiles();
  const sw = readSw();
  if (app.hash === sw.hash) {
    console.log(`Nessuna modifica: resta la versione v${sw.version}.`);
  } else {
    const list = app.files.map((name) => `\n  '${name}',`).join('');
    writeFileSync(SW, sw.source
      .replace(/^const VERSION = .*$/m, `const VERSION = ${sw.version + 1};`)
      .replace(/^const FILES_HASH = .*$/m, `const FILES_HASH = '${app.hash}';`)
      .replace(/^const FILES = \[[^\]]*\];/m, `const FILES = [${list}\n];`));
    console.log(`Nuova versione: v${sw.version + 1}.`);
  }
}
