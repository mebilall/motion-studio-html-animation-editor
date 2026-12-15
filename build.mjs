/* Builds the single-file editor: node build.mjs -> index.html and motion-studio.html
   Every script and the stylesheet are inlined, so the result runs from disk with no server.
   The two outputs are the same file: index.html for hosting, motion-studio.html to keep and share. */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(dir, p), 'utf8');
const order = ['core', 'scan', 'runtime', 'agent', 'sandbox', 'presets', 'controls', 'chan', 'link', 'inspector', 'gizmos', 'timeline', 'design', 'panels', 'app'];

/* a "<script", "</script" or "<!--" inside an inline script confuses the HTML parser: write the bracket as an escape */
const safe = (s) => s.replace(/<(?=\/script|script|!--)/gi, '\\x3c');

let js = order.map((n) => read('src/js/' + n + '.js')).join('\n');
js = js.replace('"__DEMO__"', () => JSON.stringify(read('src/demo.html')));
const html = read('src/shell.html').replace('/*CSS*/', () => read('src/app.css')).replace('/*JS*/', () => safe(js));
for (const name of ['index.html', 'motion-studio.html']) writeFileSync(join(dir, name), html);
console.log('index.html + motion-studio.html', (html.length / 1024).toFixed(0) + ' KB');
