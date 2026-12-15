import { PixelCanvas, cylShade, type Ramp } from './pixel';
import { OUTLINE, P } from './palette';

/** Isometric plinth block that every tower stands on. */
export function isoBlock(
  pc: PixelCanvas,
  cx: number,
  topY: number,
  halfW: number,
  depth: number,
  top: Ramp,
  side: Ramp,
  bricks = true,
): void {
  const halfH = halfW / 2;
  const cy = topY + halfH;
  for (let x = Math.floor(cx - halfW); x < Math.ceil(cx + halfW); x++) {
    const dx = Math.abs(x + 0.5 - cx);
    if (dx > halfW) continue;
    const e = halfH * (1 - dx / halfW);
    const left = x + 0.5 < cx;
    for (let y = Math.round(cy - e); y < Math.round(cy + e); y++) {
      // top face: light rim on the back edges, base tone elsewhere
      const rim = y === Math.round(cy - e);
      pc.set(x, y, rim ? top[0] : top[1]);
    }
    for (let d = 0; d < depth; d++) {
      const y = Math.round(cy + e) + d;
      let c = left ? side[1] : side[2];
      if (bricks && d === Math.floor(depth / 2) && (x + (left ? 0 : 2)) % 4 === 0) c = side[3];
      if (d === 0) c = left ? side[0] : side[1];
      pc.set(x, y, c);
    }
  }
}

/** Horizontal mortar lines and staggered joints on a cylinder body. */
function brickify(pc: PixelCanvas, x0: number, x1: number, y0: number, y1: number, mortar: string, step = 4): void {
  for (let y = y0; y <= y1; y += step) {
    for (let x = x0; x <= x1; x++) {
      if (pc.get(x, y) !== null) pc.set(x, y, mortar);
    }
    const off = ((y - y0) / step) % 2 === 0 ? 0 : 3;
    for (let x = x0 + off; x <= x1; x += 6) {
      for (let k = 1; k < step; k++) if (pc.get(x, y + k) !== null && y + k <= y1) pc.set(x, y + k, mortar);
    }
  }
}

function arch(pc: PixelCanvas, x: number, y: number, w: number, h: number, ramp: Ramp): void {
  // wooden arched door with frame
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const roundTop = j === 0 && (i === 0 || i === w - 1);
      if (roundTop) continue;
      const c = i === 0 || i === w - 1 || j === 0 ? OUTLINE : i < w / 2 ? ramp[1] : ramp[2];
      pc.set(x + i, y + j, c);
    }
  }
  pc.set(x + Math.floor(w / 2), y + 1, ramp[3]);
  pc.set(x + Math.floor(w / 2), y + Math.floor(h / 2), ramp[3]);
  pc.set(x + w - 2, y + Math.floor(h * 0.6), P.gold[1]);
}

// ---------------------------------------------------------------- Archer

export function archerTower(frame = 0): PixelCanvas {
  const pc = new PixelCanvas(32, 58);
  isoBlock(pc, 16, 40, 14, 4, P.stone, P.stone);

  // tower body
  pc.cylinder(16, 7.5, 20, 46, 3, P.stoneWarm);
  brickify(pc, 9, 23, 23, 46, P.stoneWarm[2]);
  // keep the lit side clean
  for (let y = 21; y < 48; y++) if (pc.get(11, y) === P.stoneWarm[2]) pc.set(11, y, P.stoneWarm[0]);

  // corbel shadow under the battlement
  pc.cylinder(16, 9, 19, 20, 3, P.stoneWarm.slice(1) as Ramp);
  // battlement ring + walkway
  pc.cylinder(16, 9.5, 15, 18, 3, P.stoneWarm);
  pc.ellipse(16, 14.5, 9.5, 3, P.stoneWarm[0]);
  pc.ellipse(16, 14.5, 7.5, 2, P.wood[2]);
  pc.ellipse(16, 14, 6.5, 1.4, P.wood[3]);

  // back merlons
  for (const mx of [9, 14, 19]) {
    pc.rect(mx, 9, 3, 3, P.stoneWarm[2]);
    pc.rect(mx, 9, 3, 1, P.stoneWarm[1]);
  }

  // archer: hooded, bow drawn to the right
  const bob = frame % 2;
  const ay = bob;
  pc.rect(12, 9 + ay, 6, 5, P.green[2]);      // tunic
  pc.rect(12, 9 + ay, 2, 5, P.green[1]);
  pc.line(12, 9 + ay, 17, 13 + ay, P.leather[1]); // quiver strap
  pc.rect(10, 6 + ay, 2, 6, P.leather[2]);    // quiver
  pc.rect(10, 5 + ay, 1, 1, P.red[1]); pc.rect(11, 4 + ay, 1, 2, P.white);
  pc.ball(14.5, 5.5 + ay, 3, 3, P.green);     // hood
  pc.rect(15, 5 + ay, 3, 3, P.skin[1]);       // face
  pc.set(15, 5 + ay, P.skin[0]);
  pc.set(17, 6 + ay, OUTLINE);                // eye
  pc.rect(18, 9 + ay, 2, 1, P.green[1]);      // arm
  // bow
  pc.set(21, 2 + ay, P.wood[1]); pc.set(22, 3 + ay, P.wood[1]);
  pc.line(23, 4 + ay, 23, 10 + ay, P.wood[1]);
  pc.set(22, 11 + ay, P.wood[1]); pc.set(21, 12 + ay, P.wood[1]);
  pc.line(21, 3 + ay, 19, 9 + ay, P.stone[0]);
  pc.line(19, 9 + ay, 21, 11 + ay, P.stone[0]);
  pc.line(19, 9 + ay, 25, 9 + ay, P.wood[0]); // arrow
  pc.set(26, 9 + ay, P.steel[1]);
  pc.set(19, 9 + ay, P.skin[1]);              // draw hand

  // front merlons
  for (const [mx, by] of [[6, 16], [11, 18], [17, 18], [22, 16]] as const) {
    pc.rect(mx, by - 4, 4, 4, P.stoneWarm[1]);
    pc.rect(mx, by - 4, 4, 1, P.stoneWarm[0]);
    pc.rect(mx + 3, by - 3, 1, 3, P.stoneWarm[2]);
  }

  // flag on a pole (waves with frame)
  pc.line(27, 0, 27, 12, P.wood[2]);
  const wave = frame % 2 === 0 ? 0 : 1;
  pc.poly([[28, 1], [32, 2 + wave], [28, 6]], P.red[1]);
  pc.set(28, 1, P.red[0]); pc.set(28, 2, P.red[0]);
  pc.set(27, 0, P.gold[1]);

  // arrow slits and door
  pc.rect(17, 25, 1, 4, OUTLINE);
  pc.rect(13, 33, 1, 3, OUTLINE);
  arch(pc, 14, 40, 5, 7, P.wood);

  pc.outline(OUTLINE);
  return pc;
}

// ---------------------------------------------------------------- Mage

export function mageTower(frame = 0): PixelCanvas {
  const pc = new PixelCanvas(32, 62);
  isoBlock(pc, 16, 44, 14, 4, P.stone, P.stone);

  // slender body
  pc.cylinder(16, 6, 27, 50, 2.5, P.stone);
  brickify(pc, 10, 22, 30, 50, P.stone[2], 5);
  for (let y = 26; y < 53; y++) if (pc.get(12, y) === P.stone[2]) pc.set(12, y, P.stone[0]);

  // gold trim band
  pc.cylinder(16, 7, 25, 26, 2.5, P.gold);

  // cone roof
  const roofShade = (x: number) => cylShade((x + 0.5 - 16) / 10, P.blue);
  pc.poly([[16, 7], [6, 24], [26, 24]], (x) => roofShade(x));
  pc.ellipse(16, 24, 10, 2.5, (nx) => cylShade(nx, P.blue));
  // shingle rows: scalloped darker lines
  for (let y = 12; y < 26; y += 3) {
    for (let x = 0; x < 32; x++) {
      const c = pc.get(x, y);
      if (c === null || c === P.blue[3]) continue;
      const darker = c === P.blue[0] ? P.blue[1] : c === P.blue[1] ? P.blue[2] : P.blue[3];
      pc.set(x, y, (x + Math.floor(y / 3) * 2) % 4 === 0 ? c : darker);
    }
  }
  pc.line(15, 9, 11, 19, P.blue[0]);
  // gold stars on roof
  pc.set(19, 16, P.gold[0]);
  pc.set(13, 21, P.gold[0]);
  pc.set(21, 21, P.gold[1]);

  // spike and floating orb (bobs)
  pc.line(16, 4, 16, 7, P.gold[2]);
  const oy = frame % 4 === 1 || frame % 4 === 2 ? 0 : 1;
    pc.ball(16, 2.5 + oy, 2.6, 2.6, P.purple);
  pc.set(14, 2 + oy, P.purple[0]);
  pc.set(15, 1 + oy, P.white);

  // glowing windows
  pc.rect(15, 31, 3, 4, OUTLINE);
  pc.rect(16, 32, 1, 3, P.glowYellow);
  pc.rect(15, 32, 1, 2, P.gold[1]);
  pc.rect(12, 39, 2, 3, OUTLINE);
  pc.rect(12, 40, 1, 2, P.purple[1]);

  arch(pc, 14, 45, 5, 7, P.purple);

  pc.outline(OUTLINE);

  // sparkles outside the outline
  const sp: [number, number][][] = [
    [[11, 3], [21, 6]],
    [[10, 6], [22, 2]],
    [[12, 1], [20, 8]],
    [[9, 4], [23, 4]],
  ];
  for (const [x, y] of sp[frame % 4]) pc.set(x, y, P.purple[0]);
  return pc;
}

// ---------------------------------------------------------------- Ice Wizard

export function iceWizard(frame = 0): PixelCanvas {
  const pc = new PixelCanvas(32, 56);
  // frozen plinth
  isoBlock(pc, 16, 38, 14, 4, P.ice, P.ice, false);
  // frost cracks on top
  pc.set(10, 45, P.ice[0]); pc.set(11, 46, P.ice[0]); pc.set(21, 42, P.ice[0]); pc.set(22, 43, P.ice[0]);

  // back crystals
  const crystal = (pts: [number, number][], lit: boolean) =>
    pc.poly(pts, (x) => {
      const mid = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2;
      return x < mid ? (lit ? P.ice[0] : P.ice[1]) : (lit ? P.ice[1] : P.ice[2]);
    });
  crystal([[5, 44], [6, 30], [8, 27], [10, 31], [10, 44]], true);
  crystal([[22, 42], [24, 32], [26, 29], [28, 34], [27, 43]], false);

  const bob = frame % 2;

  // robe
  pc.poly(
    [[13, 22 + bob], [19, 22 + bob], [22, 45], [10, 45]],
    (x) => cylShade((x + 0.5 - 16) / 6, P.blue),
  );
  // robe trim
  for (let x = 10; x < 23; x++) if (pc.get(x, 44) !== null) pc.set(x, 44, P.ice[1]);
  for (let x = 10; x < 23; x++) if (pc.get(x, 43) !== null && x % 2 === 0) pc.set(x, 43, P.ice[0]);
  // belt
  for (let x = 11; x < 22; x++) if (pc.get(x, 31 + bob) !== null) pc.set(x, 31 + bob, P.leather[1]);
  pc.set(16, 31 + bob, P.gold[1]);

  // face + beard
  pc.rect(14, 17 + bob, 5, 4, P.skin[1]);
  pc.rect(14, 17 + bob, 2, 4, P.skin[0]);
  pc.set(17, 18 + bob, OUTLINE); // eye
  pc.poly([[13, 20 + bob], [20, 20 + bob], [16.5, 30 + bob]], (x) => (x < 16 ? P.white : P.stone[0]));

  // hat
  pc.poly([[12, 17 + bob], [21, 17 + bob], [18, 3 + bob]], (x) => cylShade((x + 0.5 - 16.5) / 5, P.blue));
  pc.poly([[18, 3 + bob], [22, 5 + bob], [19, 6 + bob]], P.blue[2]); // floppy tip
  pc.ellipse(16.5, 17 + bob, 6.5, 1.6, (nx) => (nx < 0 ? P.blue[1] : P.blue[2]));
  pc.set(16, 10 + bob, P.ice[0]); pc.set(15, 11 + bob, P.ice[1]); pc.set(17, 11 + bob, P.ice[1]); pc.set(16, 12 + bob, P.ice[0]);

  // arm + staff
  pc.rect(20, 25 + bob, 3, 3, P.blue[2]);
  pc.line(24, 15, 24, 46, P.wood[1]);
  pc.line(25, 15, 25, 46, P.wood[2]);
  pc.rect(23, 26 + bob, 2, 2, P.skin[1]);
  // staff crystal
  pc.poly([[24.5, 5], [28, 10], [24.5, 16], [21, 10]], (x) => (x < 24 ? P.ice[0] : x < 25 ? P.ice[1] : P.ice[2]));

  // front crystal
  crystal([[11, 50], [12, 41], [14, 39], [16, 43], [16, 50]], true);

  pc.outline(OUTLINE);

  // frost sparkles
  const glints: [number, number][][] = [
    [[20, 6], [28, 14]],
    [[29, 7], [20, 13]],
    [[27, 4], [21, 16]],
    [[29, 11], [20, 8]],
  ];
  for (const [x, y] of glints[frame % 4]) pc.set(x, y, P.ice[0]);
  return pc;
}

// ---------------------------------------------------------------- Projectiles

export function arrow(): PixelCanvas {
  const pc = new PixelCanvas(10, 3);
  pc.line(1, 1, 7, 1, P.wood[1]);
  pc.set(8, 1, P.steel[0]); pc.set(9, 1, P.steel[1]);
  pc.set(0, 0, P.white); pc.set(0, 2, P.white); pc.set(1, 0, P.red[1]); pc.set(1, 2, P.red[1]);
  return pc;
}

export function magicBolt(frame = 0): PixelCanvas {
  const pc = new PixelCanvas(9, 9);
  pc.ball(4.5, 4.5, 3, 3, P.purple);
  pc.set(3, 3, P.white);
  const tips: [number, number][] = frame % 2 ? [[0, 4], [8, 4], [4, 0], [4, 8]] : [[1, 1], [7, 7], [7, 1], [1, 7]];
  for (const [x, y] of tips) pc.set(x, y, P.purple[0]);
  return pc;
}

export function iceShard(): PixelCanvas {
  const pc = new PixelCanvas(9, 5);
  pc.poly([[0, 2.5], [5, 0], [9, 2.5], [5, 5]], (x, y) => (y < 2 ? P.ice[0] : x > 5 ? P.ice[2] : P.ice[1]));
  return pc;
}
