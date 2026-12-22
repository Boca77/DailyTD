// The one great power a player picks at the start of a siege. It can be used once, and once more
// after each fifth wave that was held.
export type PowerId = 'rain' | 'guards' | 'frost';
export type Power = { name: string; text: string; /** where it goes has to be shown on the road */ aim: boolean; hint: string };

export const POWERS: Record<PowerId, Power> = {
  rain: { name: 'Arrow rain', text: 'Volleys from the walls on one stretch of road. Hits flyers too, but bounces off iron.', aim: true, hint: 'Tap the road to call the arrows down' },
  guards: { name: 'Castle guard', text: 'Two guards run out and block the road for a while.', aim: true, hint: 'Tap the road where the guards should stand' },
  frost: { name: 'Winter bell', text: 'Freezes everyone on the road for a moment. Bosses only slow down.', aim: false, hint: '' },
};
export const POWER_IDS = Object.keys(POWERS) as PowerId[];

export const RAIN = { radius: 44, ms: 2400, every: 200, dmg: 2.7, /** flyers do not toughen from wave to wave */ air: 5, pierce: 0.4 };
export const GUARDS = { count: 2, ms: 15000, gap: 17 };
export const FROST = { ms: 2600, slow: 0.5, slowMs: 4500 };
/** Waves after which the power can be used once more, and how many uses can be saved up. */
export const RECHARGE = { every: 5, most: 2 };
