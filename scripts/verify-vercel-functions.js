/**
 * Cuenta archivos que Vercel convertirá en Serverless Functions.
 * Regla: cada .js/.ts/.mjs en /api (excepto _*, .*, *.d.ts) = 1 función.
 */
const fs = require('fs');
const path = require('path');

const API_DIR = path.join(__dirname, '..', 'api');
const IGNORE = (name) =>
  name.startsWith('_') || name.startsWith('.') || name.endsWith('.d.ts');

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(js|mjs|cjs|ts)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walk(API_DIR).map((f) => path.relative(path.join(__dirname, '..'), f));
const count = files.length;
const limit = 12;

console.log('Archivos en api/ que generan Serverless Functions:');
files.forEach((f) => console.log(' -', f.replace(/\\/g, '/')));
console.log('');
console.log(`Total: ${count} / límite Hobby ${limit}`);

if (count === 0) {
  console.error('ERROR: no hay función API.');
  process.exit(1);
}
if (count > limit) {
  console.error(`ERROR: supera el límite (${count} > ${limit}).`);
  process.exit(1);
}
console.log('OK: compatible con Vercel Hobby.');
process.exit(0);
