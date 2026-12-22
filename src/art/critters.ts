// Wild and tame animals about the place. They face right; frames 0-1 rest, 2-3 walk.
import { LitCanvas, ditherPick, selectiveOutline, type Ramp } from './pixel';
import { C } from './palette';
import { blob } from './building';

export type CritterKind = 'hen' | 'heron' | 'deer' | 'crow';
export const CRITTERS: CritterKind[] = ['hen', 'heron', 'deer', 'crow'];

const DEER: Ramp = ['#b58a5e', '#936a45', '#704e36', '#50392b', '#372a25', '#241f20'];

export function critter(kind: CritterKind, frame: number): LitCanvas {
  const rest = frame < 2, k = frame % 2;
  if (kind === 'hen') {
    const pc = new LitCanvas(14, 13), y = rest && k ? 6 : 1, coat: Ramp = ['#c08a58', '#9a663e', '#734930', '#4e3426'];
    pc.rect(5 + (rest ? 0 : k), 10, 1, 3, C.gold[2]); pc.rect(8 - (rest ? 0 : k), 10, 1, 3, C.gold[3]);
    blob(pc, 6.5, 8, 4.6, 3.2, coat, 0, 0.3);
    pc.poly([[0, 2], [3, 4], [4, 8], [1, 7]], coat[3]);
    pc.rect(9, y + 1, 3, 4, coat[1]); pc.rect(9, y, 2, 1, C.cloth[1]); pc.set(12, y + 2, C.gold[1]); pc.set(11, y + 2, '#17181b'); pc.set(11, y + 4, C.cloth[2]);
    if (y < 3) pc.rect(8, 5, 3, 2, coat[1]);
    selectiveOutline(pc, 0.55);
    return pc;
  }
  if (kind === 'crow') {
    const pc = new LitCanvas(13, 9), y = rest && k ? 3 : 0, c: Ramp = ['#555b66', '#363b45', '#24272f', '#181a20'];
    pc.rect(5, 7, 1, 2, c[3]); pc.rect(7, 7, 1, 2, c[3]);
    pc.poly([[0, 6], [5, 2], [9, 3], [9, 6], [5, 7]], (x, yy) => (x + yy * 2 < 9 ? c[0] : yy > 5 ? c[3] : c[2]));
    pc.rect(8, y + 1, 3, 3, c[1]); pc.set(8, y + 1, c[0]); pc.rect(11, y + 2, 2, 1, c[3]);
    return pc;
  }
  if (kind === 'heron') {
    const pc = new LitCanvas(22, 34), coat: Ramp = ['#c4c8c6', '#9aa2a6', '#727c84', '#4f5861', '#353c45'];
    pc.rect(8, 22, 1, 12, C.thatch[3]); pc.rect(rest ? 11 : 12 - k, 22, 1, rest ? 12 : 11, C.thatch[4]);
    pc.poly([[1, 20], [5, 13], [12, 12], [14, 17], [10, 23], [5, 23]], (x, y) => ditherPick(coat, 0.1 + (y - 12) * 0.06 + (x < 5 ? 0.2 : 0) + ((x + y * 2) % 5 === 0 ? 0.14 : 0), x, y, 0.3));
    pc.line(0, 21, 6, 19, coat[4]);
    const dip = rest && k ? 3 : 0; // peers into the water
    for (let i = 0; i < 12; i++) { const x = 12 + Math.round(Math.sin(i / 3.6) * 2.2) + (dip && i > 6 ? 1 : 0); pc.rect(x, 14 - i + (i > 7 ? dip : 0), 2, 1, coat[0]); pc.set(x + 1, 14 - i + (i > 7 ? dip : 0), coat[i % 3 ? 1 : 3]); }
    pc.rect(12, 2 + dip, 4, 3, coat[0]); pc.rect(10, 2 + dip, 4, 1, coat[4]); pc.rect(16, 3 + dip, 5, 1, C.gold[2]); pc.rect(16, 4 + dip, 3, 1, C.gold[3]); pc.set(14, 3 + dip, '#17181b');
    selectiveOutline(pc, 0.5);
    return pc;
  }
  // a doe
  const pc = new LitCanvas(44, 40), down = rest && k === 0;
  for (const [x, far] of [[13, 1], [27, 1], [10, 0], [24, 0]] as const) {
    const s = rest ? 0 : (far ? 1 : -1) * (k ? 2 : -2);
    for (let i = 0; i < 16; i++) pc.rect(x + Math.round((s * i) / 15 + (x < 20 ? Math.sin(i / 3) * 1.4 : 0)), 22 + i, i < 3 ? 4 : i < 6 ? 2 : 1 + (i > 13 ? 1 : 0), 1, DEER[far ? 4 : i > 13 ? 5 : 2]);
  }
  pc.poly([[6, 15], [10, 13], [20, 14], [29, 12], [32, 16], [30, 22], [21, 23], [15, 22], [9, 24], [6, 20]], (x, y) => ditherPick(DEER, 0.08 + (y - 12) * 0.05 + (x > 26 ? 0.06 : 0) + (y < 18 && (x * 5 + y * 3) % 13 === 0 ? -0.2 : 0), x, y, 0.4));
  pc.rect(5, 16, 2, 5, C.bone[1]); pc.set(6, 15, DEER[3]);
  const [hx, hy] = down ? [37, 30] : [35, 3];
  pc.poly(down ? [[28, 13], [32, 14], [36, 22], [37, 31], [34, 31], [32, 23], [28, 20]] : [[27, 13], [32, 6], [35, 7], [34, 13], [31, 20], [28, 19]], (x, y) => ditherPick(DEER, 0.2 + (x - 26) * 0.03, x, y, 0.3));
  pc.poly([[hx - 3, hy], [hx + 2, hy], [hx + 6, hy + 3], [hx + 6, hy + 5], [hx - 1, hy + 5]], (x, y) => DEER[y < hy + 3 ? 1 : 2]);
  pc.set(hx + 6, hy + 3, '#17181b'); pc.set(hx + 1, hy + 2, '#17181b');
  pc.poly([[hx - 3, hy + 1], [hx - 7, hy - 2], [hx - 4, hy - 2]], DEER[2]); pc.poly([[hx - 1, hy], [hx - 2, hy - 4], [hx + 1, hy - 1]], DEER[1]);
  selectiveOutline(pc, 0.55);
  return pc;
}
