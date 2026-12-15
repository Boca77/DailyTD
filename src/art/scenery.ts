// The castle (the player's keep) and large set pieces, 3/4 top-down view.
import { LitCanvas, ditherPick, selectiveOutline } from './pixel';
import { C } from './palette';
import { bricks, coneRoof, cylinderBody, cylT, ivy, shadedPoly, window_ } from './building';

/** Wall-mounted torch: flame glows and casts light. */
function torch(pc: LitCanvas, x: number, y: number, frame: number): void {
  pc.rect(x, y, 2, 4, C.wood[4]);
  pc.rect(x - 1, y, 4, 1, C.steel[4]);
  const f = frame % 2;
  pc.glow(x, y - 1, C.fire[2]); pc.glow(x + 1, y - 1, C.fire[3]);
  pc.glow(x, y - 2, C.fire[1]); pc.glow(x + 1, y - 2 - f, C.fire[2]);
  pc.glow(x + (f ? 0 : 1), y - 3 - f, C.fire[0]);
  pc.light(x + 1, y - 2, 26, C.fire[2]);
}

function banner(pc: LitCanvas, x: number, y: number, up: boolean): void {
  const h = up ? 14 : 6;
  pc.rect(x - 1, y - 1, 7, 1, C.wood[3]);
  for (let j = 0; j < h; j++) for (let i = 0; i < 5; i++) {
    if (up && j >= h - 2 && (i === 2 || (j === h - 1 && i !== 0 && i !== 4))) continue; // swallowtail
    const ramp = up ? C.cloth : C.stone;
    pc.set(x + i, y + j, ditherPick(ramp, (up ? 0.3 : 0.45) + i * 0.06 + j * 0.01, x + i, y + j, 0.5));
  }
  if (up) { pc.set(x + 2, y + 4, C.gold[1]); pc.set(x + 1, y + 5, C.gold[2]); pc.set(x + 3, y + 5, C.gold[2]); pc.set(x + 2, y + 6, C.gold[1]); }
  else { pc.set(x + 1, y + h - 1, C.stone[6]); pc.set(x + 3, y + h, C.stone[5]); }
}

/** The keep. Its 5 banners show the tries left today. Gate bottom-centre = anchor. */
export function castle(triesLeft = 5, frame = 0): LitCanvas {
  const W = 164, H = 132, cx = 82;
  const pc = new LitCanvas(W, H);

  // --- main hall behind
  const hallL = 52, hallR = 112, hallTop = 40, hallBot = 102;
  bricks(pc, hallL, hallTop, hallR - hallL, hallBot - hallTop, C.stoneWarm, (x) => 0.28 + (x - hallL) / (hallR - hallL) * 0.3, 31, { moss: 0.5 });
  // hip roof
  shadedPoly(pc, [[hallL - 6, hallTop + 2], [hallR + 6, hallTop + 2], [hallR - 12, 16], [hallL + 12, 16]], C.roofTeal, (x, y) => {
    const row = (y - 16) % 3 === 2 ? 0.15 : ((x + (Math.floor((y - 16) / 3) % 2) * 2) & 3) === 0 ? 0.07 : 0;
    return 0.18 + (x - hallL) / (hallR - hallL) * 0.35 + row + (y > hallTop ? 0.1 : 0);
  }, 0.5);
  // spire + finial
  shadedPoly(pc, [[cx - 4, 17], [cx + 4, 17], [cx, 0]], C.roofTeal, (x) => (x < cx ? 0.2 : 0.55));
  pc.set(cx, 0, C.gold[0]);
  // rose window
  pc.ellipse(cx, 56, 6, 6, C.stone[5]);
  pc.ellipse(cx, 56, 4.6, 4.6, (nx, ny) => (Math.abs(nx) < 0.18 || Math.abs(ny) < 0.18 ? C.gold[3] : C.windowGlow[(nx + ny > 0 ? 2 : 1)]));
  for (let y = 51; y <= 61; y++) for (let x = cx - 5; x <= cx + 5; x++) { const c = pc.get(x, y); if (c && (C.windowGlow as readonly string[]).includes(c)) pc.glow(x, y, c); }
  pc.light(cx, 56, 28, C.windowGlow[1]);
  window_(pc, hallL + 8, 60, 3, 8);
  window_(pc, hallR - 11, 60, 3, 8);

  // --- side towers
  const tower = (tx: number, seed: number) => {
    cylinderBody(pc, tx, 14, 48, 108, C.stoneWarm, seed, 0.6);
    coneRoof(pc, tx, 6, 48, 19, C.roofTeal, seed);
    pc.rect(tx, 1, 1, 6, C.wood[4]);
    shadedPoly(pc, [[tx + 1, 1], [tx + 9, 2 + (frame % 2)], [tx + 1, 5]], C.cloth, (x) => 0.2 + (x - tx) * 0.04);
    window_(pc, tx - 2, 62, 3, 7);
    window_(pc, tx + 3, 82, 2, 5);
  };
  tower(30, 41);
  tower(134, 43);
  ivy(pc, 22, 56, 40, 7);
  ivy(pc, 140, 70, 30, 8);

  // --- front curtain wall with crenellations
  const wallL = 26, wallR = 138, wallTop = 86, wallBot = 124;
  bricks(pc, wallL, wallTop, wallR - wallL, wallBot - wallTop, C.stoneWarm, (x, y) => 0.25 + (x - wallL) / (wallR - wallL) * 0.25 + (y > wallBot - 6 ? 0.1 : 0), 51, { moss: 0.8 });
  for (let x = wallL; x < wallR; x++) {
    const merlon = Math.floor((x - wallL) / 5) % 2 === 0;
    const top = merlon ? wallTop - 5 : wallTop - 1;
    for (let y = top; y < wallTop; y++) pc.set(x, y, ditherPick(C.stoneWarm, 0.22 + (y === top ? -0.12 : 0) + (x - wallL) / (wallR - wallL) * 0.25, x, y, 0.4));
  }
  for (let x = wallL; x < wallR; x++) pc.set(x, wallTop, C.stoneWarm[4]); // walkway shadow line

  // --- gatehouse
  const gL = cx - 14, gR = cx + 14;
  bricks(pc, gL - 4, 76, gR - gL + 8, wallBot - 76, C.stoneWarm, (x) => 0.2 + (x - gL) / (gR - gL) * 0.25, 61, { bw: 7 });
  for (let x = gL - 4; x < gR + 4; x++) {
    const merlon = Math.floor((x - gL + 4) / 4) % 2 === 0;
    if (merlon) for (let y = 72; y < 76; y++) pc.set(x, y, ditherPick(C.stoneWarm, 0.2 + (y === 72 ? -0.1 : 0), x, y, 0.4));
  }
  // arch + portcullis + glowing interior
  for (let y = 96; y < wallBot; y++) for (let x = gL + 3; x < gR - 3; x++) {
    const nx = (x + 0.5 - cx) / 11;
    const archTop = 96 + 7 * (1 - Math.sqrt(Math.max(0, 1 - nx * nx)));
    if (y < archTop) continue;
    const edge = y < archTop + 1.5;
    if (edge) { pc.set(x, y, C.stoneWarm[1]); continue; }
    const grid = (x - gL) % 4 === 0 || (y - 96) % 5 === 0;
    if (grid && y < wallBot - 4) pc.set(x, y, C.steel[4]);
    else pc.glow(x, y, ditherPick(C.windowGlow, 0.55 + (y - 96) * 0.012, x, y, 0.7));
  }
  pc.light(cx, 112, 40, C.windowGlow[2]);
  // keystone + crest
  pc.rect(cx - 2, 93, 4, 3, C.stoneWarm[0]);
  shadedPoly(pc, [[cx - 4, 80], [cx + 4, 80], [cx + 4, 86], [cx, 89], [cx - 4, 86]], C.roofTeal, (x) => (x < cx ? 0.25 : 0.5));
  pc.set(cx, 83, C.gold[0]); pc.set(cx - 1, 84, C.gold[1]); pc.set(cx + 1, 84, C.gold[1]);
  torch(pc, gL - 2, 100, frame);
  torch(pc, gR, 100, frame);

  // --- the 5 try banners along the wall
  const xs = [36, 48, 60, 100, 112];
  xs.forEach((x, i) => banner(pc, x, 92, i < triesLeft));

  // steps down from the gate
  for (let s = 0; s < 4; s++) {
    const y = wallBot + s * 2;
    for (let x = gL + 1 - s * 2; x < gR - 1 + s * 2; x++) {
      pc.set(x, y, ditherPick(C.cobble, 0.2 + (x - gL) / (gR - gL) * 0.2, x, y));
      pc.set(x, y + 1, ditherPick(C.cobble, 0.6, x, y + 1));
    }
  }
  void cylT;
  selectiveOutline(pc, 0.6);
  return pc;
}
