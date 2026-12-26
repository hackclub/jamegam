// Writes src/lib/prize-sizes.json: the width and height of every prize image,
// so the page can hold their space before they load. Run after changing prize
// art: node scripts/prize-sizes.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../static/assets/', import.meta.url);

export function readSizes() {
  const sizes = {};
  for (const f of readdirSync(dir).sort()) {
    if (!/^prize(hd|md)?_.+\.png$/.test(f) || /^prize_(line|corner|notch)\.png$/.test(f)) continue;
    const b = readFileSync(new URL(f, dir)); // PNG header: width at byte 16, height at 20
    sizes[f.slice(0, -4)] = [b.readUInt32BE(16), b.readUInt32BE(20)];
  }
  return sizes;
}

if (import.meta.main) {
  const rows = Object.entries(readSizes()).map(([k, v]) => `  ${JSON.stringify(k)}: [${v.join(', ')}]`);
  writeFileSync(new URL('../src/lib/prize-sizes.json', import.meta.url), `{\n${rows.join(',\n')}\n}\n`);
}
