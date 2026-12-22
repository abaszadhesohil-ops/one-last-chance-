// Packs the whole game (code, styles, art) into one HTML file for quick play in a phone browser.
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, posix } from 'node:path';
const tmp = '.cjs';
execSync(`tsc -p tsconfig.json --module commonjs --outDir ${tmp}`, { stdio: 'inherit' });
const mods = readdirSync(tmp, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => f.replaceAll('\\', '/'));
const bundle = `const M={${mods.map((m) => `${JSON.stringify(m)}:(require,exports)=>{${readFileSync(join(tmp, m), 'utf8')}}`).join(',\n')}},C={};
const load=(id)=>{if(!C[id]){C[id]={};M[id]((p)=>load(new URL(p,'file:///'+id).pathname.slice(1)),C[id]);}return C[id];};load('main.js');`;
rmSync(tmp, { recursive: true });
const art = Object.fromEntries(readdirSync('public/img').map((f) => [f, 'data:image/webp;base64,' + readFileSync('public/img/' + f).toString('base64')]));
const inline = (s) => s.replace(/img\/(\w+\.webp)/g, (m, f) => art[f] ?? m);
// Images are referenced as `img/${name}.webp` at runtime, so resolve those through a lookup table.
let js = bundle.replaceAll('img/${n}.webp', '${ART[n + ".webp"]}').replaceAll('img/${name}.webp', '${ART[name + ".webp"]}');
js = `const ART=${JSON.stringify(art)};\n${js}`;
let html = readFileSync('public/index.html', 'utf8')
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>${inline(readFileSync('public/styles.css', 'utf8'))}</style>`)
  .replace('<script type="module" src="js/main.js"></script>', () => `<script>${js}</script>`);
writeFileSync('../one-last-chance-play.html', html);
console.log('Wrote ../one-last-chance-play.html', (html.length / 1024) | 0, 'KB');
