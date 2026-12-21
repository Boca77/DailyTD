// Groups of art for the dev preview script.
import type { PixelCanvas } from './pixel';
import { C } from './palette';
import { arrow, magicBolt, iceShard } from './projectiles';
import { archer, mage, iceWizard } from './defenders';
import { goblin, orc, cyclops, dragon, fireball } from './enemies';
import { castle } from './scenery';
import { bird, butterfly, cottage, duck, fence, haystack, lantern, lilyPad, log, reeds, sails, sheep, stump, windmill } from './props';
import { flower, grassTuft, mushroom, rock, tree } from './foliage';

export const GALLERY: Record<string, () => PixelCanvas[]> = {
  castle: () => [castle(5, 0), castle(2, 1)],
  enemies: () => [goblin(0), goblin(1), orc(0), orc(1), cyclops(0), cyclops(1), dragon(0), dragon(1), dragon(2), fireball()],
  defenders: () => [archer(0), archer(2), archer(0, true), archer(1, true), mage(0), mage(2), mage(0, true), mage(1, true), iceWizard(0), iceWizard(2), iceWizard(0, true), iceWizard(1, true), arrow(), magicBolt(), iceShard()],
  props: () => [
    cottage(1), cottage(2, C.roofBlue), windmill(), sails(0), sails(5), lantern(), fence(), haystack(), stump(), log(), reeds(1),
    sheep(0), sheep(1), sheep(2), sheep(3), duck(0), duck(1), bird(0), bird(1), bird(2), butterfly(0, C.gold), butterfly(1, C.arcane), lilyPad(),
  ],
  foliage: () => [
    tree('oak', C.leafGreen, 1), tree('oak', C.leafTeal, 2), tree('oak', C.leafPurple, 3), tree('oak', C.leafAutumn, 4),
    tree('tall', C.leafGreen, 5), tree('pine', C.leafTeal, 6), tree('pine', C.leafGreen, 7),
    tree('bush', C.leafGreen, 8), tree('bush', C.leafPurple, 9), tree('bush', C.leafAutumn, 10),
    rock(11), rock(12, 1.4), grassTuft(13), grassTuft(14), flower(15), flower(16), mushroom(17),
  ],
};
