// Dev helper: render chosen sprites (frame 0) zoomed. Usage: tsx scripts/zoom-sprites.ts archer,mage 8 out.png
import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { SPRITES } from '../src/art/index';
const ids = process.argv[2].split(','); const S = Number(process.argv[3]); const out = process.argv[4];
const frs = ids.map((id) => SPRITES.find((s) => s.id === id)!.draw(0));
const W = frs.reduce((a, f) => a + f.w + 4, 4) * S, H = (Math.max(...frs.map((f) => f.h)) + 8) * S;
const png = new PNG({ width: W, height: H });
for (let i = 0; i < W * H; i++) { png.data[i*4]=74; png.data[i*4+1]=134; png.data[i*4+2]=64; png.data[i*4+3]=255; }
let ox = 4;
for (const f of frs) { const d = f.toRGBA();
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const i=(y*f.w+x)*4; if(!d[i+3]) continue;
    for (let j=0;j<S;j++) for(let k=0;k<S;k++){ const o=(((y+4)*S+j)*W+(ox+x)*S+k)*4; png.data[o]=d[i];png.data[o+1]=d[i+1];png.data[o+2]=d[i+2]; } }
  ox += f.w + 4; }
writeFileSync(out, PNG.sync.write(png));
