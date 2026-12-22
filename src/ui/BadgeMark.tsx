type Bit = [fill: string, x: number, y: number, w: number, h: number];
const INK = '#3a2418', LIGHT = '#f4e2b8', RED = '#942d24', STEEL = '#c9ccc8', GOLD = '#eec05a', ICE = '#9cc4d4';
/** What is stamped on each medal, inside x 4–11, y 4–11. */
const STAMP: Record<string, Bit[]> = {
  watch: [[LIGHT, 7, 4, 2, 1], [LIGHT, 5, 5, 6, 3], [LIGHT, 6, 8, 4, 1], [INK, 7, 6, 2, 2]],
  held: [[STEEL, 5, 5, 6, 6], [INK, 6, 7, 4, 4], [STEEL, 7, 7, 1, 4], [STEEL, 9, 7, 1, 4]],
  atonce: [[GOLD, 6, 7, 4, 3], [GOLD, 7, 6, 2, 1], [GOLD, 4, 8, 1, 1], [GOLD, 11, 8, 1, 1], [GOLD, 5, 5, 1, 1], [GOLD, 10, 5, 1, 1], [INK, 4, 10, 8, 1]],
  lastchance: [[LIGHT, 7, 6, 2, 5], [GOLD, 7, 4, 2, 2], [INK, 6, 11, 4, 1]],
  thread: [[RED, 5, 5, 2, 2], [RED, 9, 5, 2, 2], [RED, 5, 6, 6, 2], [RED, 6, 8, 4, 1], [RED, 7, 9, 2, 2], [INK, 8, 5, 1, 2], [INK, 7, 7, 1, 2]],
  scratch: [[STEEL, 5, 4, 6, 4], [STEEL, 6, 8, 4, 2], [STEEL, 7, 10, 2, 1], [LIGHT, 5, 4, 2, 3]],
  cold: [[INK, 4, 6, 8, 1], [INK, 5, 7, 6, 4], [ICE, 6, 7, 1, 2], [ICE, 7, 4, 1, 1], [ICE, 9, 5, 1, 1]],
  proud: [[GOLD, 5, 8, 6, 2], [GOLD, 5, 5, 1, 3], [GOLD, 7, 5, 2, 3], [GOLD, 10, 5, 1, 3]],
  few: [[LIGHT, 5, 6, 1, 4], [LIGHT, 7, 5, 1, 5], [LIGHT, 9, 5, 1, 5], [LIGHT, 5, 8, 6, 3], [LIGHT, 11, 7, 1, 2]],
  coffers: [[GOLD, 5, 9, 5, 2], [GOLD, 6, 7, 5, 2], [GOLD, 5, 5, 5, 2], [INK, 5, 9, 5, 1], [INK, 6, 7, 5, 1]],
  heroic: [[STEEL, 7, 4, 2, 5], [INK, 5, 8, 6, 1], [INK, 7, 9, 2, 2], [GOLD, 7, 11, 2, 1]],
  masters: [['#7a6048', 6, 4, 1, 8], [RED, 7, 4, 4, 2], [RED, 7, 6, 3, 1], [RED, 10, 6, 1, 1], [LIGHT, 7, 5, 3, 1]],
  weekly: [[STEEL, 5, 5, 1, 1], [STEEL, 6, 6, 1, 1], [STEEL, 7, 7, 2, 2], [STEEL, 9, 9, 1, 1], [STEEL, 10, 5, 1, 1], [STEEL, 9, 6, 1, 1], [STEEL, 6, 9, 1, 1], [GOLD, 5, 10, 1, 1], [GOLD, 10, 10, 1, 1], [INK, 4, 9, 1, 1], [INK, 11, 9, 1, 1]],
  seasons: [['#8aa04a', 5, 5, 3, 3], [GOLD, 8, 5, 3, 3], ['#b8602c', 8, 8, 3, 3], [ICE, 5, 8, 3, 3]],
  days3: [[LIGHT, 5, 6, 1, 4], [LIGHT, 7, 6, 1, 4], [LIGHT, 9, 6, 1, 4]],
  days7: [[LIGHT, 5, 5, 6, 1], [LIGHT, 10, 6, 1, 1], [LIGHT, 9, 7, 1, 2], [LIGHT, 8, 9, 1, 2]],
  days30: [[GOLD, 7, 4, 2, 2], [GOLD, 4, 6, 8, 1], [GOLD, 5, 7, 6, 1], [GOLD, 6, 8, 4, 1], [GOLD, 5, 9, 2, 2], [GOLD, 9, 9, 2, 2]],
};
/** A worn bronze medal; dull and empty until it is won. */
export function BadgeMark({ id, won, size = 48 }: { id: string; won: boolean; size?: number }) {
  const [rim, face, low] = won ? ['#5c3c1c', '#a8743a', '#8a5a2a'] : ['#a8906c', '#cdb38b', '#c2a77e'];
  const bits: Bit[] = [[rim, 5, 1, 6, 14], [rim, 3, 2, 10, 12], [rim, 2, 3, 12, 10], [rim, 1, 5, 14, 6], [face, 5, 2, 6, 12], [face, 3, 4, 10, 8], [face, 4, 3, 8, 10], [face, 2, 5, 12, 6], [low, 4, 12, 8, 1], [low, 5, 13, 6, 1], ...(won ? [['#d8a864', 4, 3, 4, 1], ['#d8a864', 3, 4, 1, 3]] as Bit[] : [])];
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges" aria-hidden>
      {[...bits, ...(won ? STAMP[id] : [])].map(([fill, x, y, width, height], i) => <rect key={i} {...{ fill, x, y, width, height }} />)}
    </svg>
  );
}
