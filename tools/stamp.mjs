// Deploy step: adds ?v=<version> to every relative .js / .css reference in the
// site's HTML and JS, so browsers fetch the new files after each deploy instead
// of mixing them with cached old ones (GitHub Pages caches for 10 minutes).
// Usage: node tools/stamp.mjs <version>   (rewrites files in place; CI only)
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const v = (process.argv[2] || '').replace(/[^\w.-]/g, '').slice(0, 12);
if (!v) { console.error('usage: node tools/stamp.mjs <version>'); process.exit(1); }
const skip = new Set(['.git', 'node_modules', 'tools', '.github']);
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    if (skip.has(n)) continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(html|js)$/.test(n)) files.push(p);
  }
})('.');
const re = /(['"])(\.{1,2}\/[^'"?#\s]+\.(?:js|css))\1/g;
let count = 0;
for (const f of files) {
  const s = readFileSync(f, 'utf8');
  const t = s.replace(re, (_, q, path) => { count++; return `${q}${path}?v=${v}${q}`; });
  if (t !== s) writeFileSync(f, t);
}
console.log(`stamped ${count} references in ${files.length} files with v=${v}`);
