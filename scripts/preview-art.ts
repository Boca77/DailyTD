// Dev helper: render a gallery of art to a PNG for review.
// Usage: tsx scripts/preview-art.ts <group> <scale> <out.png>
import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { GALLERY } from '../src/art/gallery';

const [group, scaleArg, out] = process.argv.slice(2);
const S = Number(scaleArg ?? 4);
const items = GALLERY[group]();
const maxW = 360;
// simple row packing
let x = 4, y = 4, rowH = 0;
const placed = items.map((pc) => {
  if (x + pc.w > maxW) { x = 4; y += rowH + 4; rowH = 0; }
  const p = { pc, x, y };
  x += pc.w + 4; rowH = Math.max(rowH, pc.h);
  return p;
});
const W = maxW * S, H = (y + rowH + 4) * S;
const png = new PNG({ width: W, height: H });
for (let i = 0; i < W * H; i++) { png.data[i * 4] = 52; png.data[i * 4 + 1] = 92; png.data[i * 4 + 2] = 66; png.data[i * 4 + 3] = 255; }
for (const { pc, x, y } of placed) {
  const d = pc.toRGBA();
  for (let j = 0; j < pc.h; j++) for (let i = 0; i < pc.w; i++) {
    const k = (j * pc.w + i) * 4; const a = d[k + 3] / 255; if (!a) continue;
    for (let u = 0; u < S; u++) for (let v = 0; v < S; v++) {
      const o = (((y + j) * S + u) * W + (x + i) * S + v) * 4;
      for (let c = 0; c < 3; c++) png.data[o + c] = Math.round(d[k + c] * a + png.data[o + c] * (1 - a));
    }
  }
}
writeFileSync(out, PNG.sync.write(png));
