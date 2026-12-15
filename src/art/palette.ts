// Shared limited palette. Every ramp runs light -> dark.
// Keeping all art on one palette is what makes sprites look like one game.

export const OUTLINE = '#1b1626';
export const SHADOW = '#1b162666';

export const P = {
  white: '#f4f0e6',
  black: OUTLINE,

  stone: ['#c9c3cf', '#9590a3', '#68637a', '#433f55'],
  stoneWarm: ['#d8c9b0', '#ab9a82', '#7c6d5d', '#4f4440'],
  wood: ['#d79b5b', '#a86c3c', '#7a4728', '#4a2a1d'],
  red: ['#f0735a', '#c8413c', '#8c2433', '#561729'],
  blue: ['#8fa8f5', '#5a6fd1', '#3a4596', '#262a5c'],
  purple: ['#f0a6ff', '#b660e0', '#7a339e', '#461d63'],
  ice: ['#eafcff', '#a6e6f7', '#5cb5e0', '#2f6fa3'],
  gold: ['#fff1a1', '#f2cc4e', '#c48f2c', '#7a5220'],
  green: ['#b8e070', '#76b043', '#447a32', '#244a2a'],
  orc: ['#a6b77d', '#76895a', '#4e6143', '#2f3d31'],
  skin: ['#f6d2b0', '#dba27f', '#a8705a', '#6b4240'],
  leather: ['#b78350', '#8a5a36', '#5e3a26', '#3a241b'],
  dragon: ['#ff8a5c', '#e0483a', '#9e2436', '#5a1430'],
  belly: ['#ffe7a3', '#f2c066', '#c48a3c'],
  fire: ['#fff6c2', '#ffd24a', '#ff8a2a', '#d9402a'],
  steel: ['#eef0f5', '#b4bac8', '#7a8094', '#4a4f63'],
  grass: ['#9fd468', '#6aa645', '#3f7838', '#25492c'],
  glowYellow: '#ffe98a',
  eyeRed: '#ff4a3d',
} as const;
