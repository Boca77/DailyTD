// Renders every sprite to PNG: one strip per sprite in public/sprites/,
// plus a scaled preview sheet (path given as argv[2], optional).
import { mkdirSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { SPRITES } from '../src/art/index';
import { hexToRgba } from '../src/art/pixel';

const outDir = 'public/sprites';
mkdirSync(outDir, { recursive: true });

function blit(dst: PNG, rgba: Uint8ClampedArray, w: number, h: number, dx: number, dy: number, s: number) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const a = rgba[i + 3] / 255;
    if (!a) continue;
    for (let j = 0; j < s; j++) for (let k = 0; k < s; k++) {
      const o = ((dy + y * s + j) * dst.width + dx + x * s + k) * 4;
      for (let c = 0; c < 3; c++) dst.data[o + c] = Math.round(rgba[i + c] * a + dst.data[o + c] * (1 - a));
      dst.data[o + 3] = 255;
    }
  }
}

const meta: Record<string, unknown> = {};
for (const s of SPRITES) {
  const frames = Array.from({ length: s.frames }, (_, f) => s.draw(f));
  const w = frames[0].w, h = frames[0].h;
  const png = new PNG({ width: w * s.frames, height: h });
  frames.forEach((fr, i) => {
    const rgba = fr.toRGBA();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4, di = (y * png.width + i * w + x) * 4;
      for (let c = 0; c < 4; c++) png.data[di + c] = rgba[si + c];
    }
  });
  writeFileSync(`${outDir}/${s.id}.png`, PNG.sync.write(png));
  meta[s.id] = { frameWidth: w, frameHeight: h, frames: s.frames, frameMs: s.frameMs, kind: s.kind };
}
writeFileSync(`${outDir}/sprites.json`, JSON.stringify(meta, null, 2));

// preview sheet
const previewPath = process.argv[2];
if (previewPath) {
  const S = Number(process.argv[3] ?? 5);
  const rows = SPRITES.filter((s) => s.kind !== 'projectile');
  const pad = 6;
  const sheetW = Math.max(...rows.map((s) => s.frames * (s.draw(0).w + pad))) * S + pad * S;
  const sheetH = rows.reduce((a, s) => a + (s.draw(0).h + pad) * S, 0) + 30 * S;
  const png = new PNG({ width: sheetW, height: sheetH });
  const [br, bg, bb] = hexToRgba('#3f7838');
  const [gr, gg, gb] = hexToRgba('#4a8640');
  for (let y = 0; y < sheetH; y++) for (let x = 0; x < sheetW; x++) {
    const o = (y * sheetW + x) * 4;
    const checker = (Math.floor(x / (8 * S)) + Math.floor(y / (8 * S))) % 2 === 0;
    png.data[o] = checker ? br : gr; png.data[o + 1] = checker ? bg : gg; png.data[o + 2] = checker ? bb : gb; png.data[o + 3] = 255;
  }
  let y = pad * S;
  for (const s of rows) {
    let x = pad * S;
    for (let f = 0; f < s.frames; f++) {
      const fr = s.draw(f);
      blit(png, fr.toRGBA(), fr.w, fr.h, x, y, S);
      x += (fr.w + pad) * S;
    }
    y += (s.draw(0).h + pad) * S;
  }
  let x = pad * S;
  for (const s of SPRITES.filter((s) => s.kind === 'projectile')) {
    const fr = s.draw(0);
    blit(png, fr.toRGBA(), fr.w, fr.h, x, y, S);
    x += (fr.w + pad * 2) * S;
  }
  writeFileSync(previewPath, PNG.sync.write(png));
}
console.log(`exported ${SPRITES.length} sprites`);
