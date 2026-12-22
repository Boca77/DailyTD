// One limited, earthy palette for the whole game, sampled from the reference painting
// (castle on a crag, midday sun). Every ramp runs light -> dark: sunlit tones are warm
// ochre, and every ramp ends in the same neutral near-black, so shadows join up.

export const C = {
  // foliage
  leafGreen: ['#a89c3c', '#837c2e', '#62622a', '#454c27', '#2e3625', '#202724', '#14181b'],
  leafPine: ['#767634', '#56602c', '#3d4a29', '#2a3727', '#1e2925', '#171f21', '#101519'],
  leafDeep: ['#908a34', '#6c6c2c', '#4e5528', '#384126', '#272f25', '#1c2323', '#13171a'],
  leafAutumn: ['#d09440', '#a86c30', '#824c28', '#5c3624', '#3e2822', '#281e1f', '#181619'],
  grass: ['#a0943e', '#7d782f', '#62622a', '#4a4f28', '#363d26', '#272f25', '#1b2122'],
  moss: ['#8c8434', '#66662b', '#474e28', '#2f3726'],

  // ground
  dirt: ['#dcc096', '#c4a67e', '#a08760', '#7e674d', '#57493b', '#342e2c'],
  cobble: ['#dcc8a2', '#b59e7b', '#8e7a60', '#665a4b', '#433e3a', '#27272a'],

  // building materials
  stone: ['#d8d4c8', '#b4b0a6', '#8c8a86', '#666666', '#46484c', '#2e3035', '#1a1c20'],
  stoneWarm: ['#e4d0ac', '#c8b08a', '#a28a6c', '#7c6a54', '#575046', '#3a393a', '#222327'],
  /** weathered castle stone and its tiles */
  castle: ['#e8d2aa', '#cdb38b', '#a88f6e', '#846f54', '#5f5545', '#413f3d', '#2a2b2f', '#191b1f'],
  crag: ['#dac29c', '#b99f7a', '#957f60', '#6d5f4c', '#49443e', '#2d2e31', '#1a1c20'],
  roofTile: ['#dc7044', '#b94c30', '#96362a', '#70241e', '#4e1d1c', '#321a1c', '#1c1417'],
  thatch: ['#d0ac6c', '#a8854e', '#80633c', '#5c4830', '#403428', '#2a2523', '#1a191b'],
  slate: ['#a3a9aa', '#7f878c', '#626a72', '#484f58', '#343a43', '#252930', '#191b20'],
  bark: ['#a88a64', '#7e6448', '#5a4836', '#3e332a', '#292422', '#18181b'],
  wood: ['#c49a68', '#96704a', '#6c4e36', '#4a382b', '#302723', '#1c1a1c'],
  roofBlue: ['#c8d8ff', '#90a8f8', '#6474d8', '#4650b0', '#323688', '#22245e', '#16163c'],
  gold: ['#fbe6a0', '#eec05a', '#c8903a', '#94652c', '#644423', '#3a2a1e'],
  cloth: ['#e0643e', '#ba422c', '#942d24', '#6c201e', '#48191c', '#281417'],

  // magic + light
  arcane: ['#ffe8ff', '#f0a8ff', '#c070f0', '#8a48d0', '#5a2ea0', '#381c6c'],
  ice: ['#ffffff', '#d8f8ff', '#9ce4f8', '#60bce8', '#3a88c8', '#2a5c9c', '#1c3a6c'],
  fire: ['#ffffe0', '#fff080', '#ffc040', '#ff8030', '#e04828', '#a02428'],
  windowGlow: ['#fff8d0', '#ffe080', '#ffb040', '#e07830'],

  water: ['#cfdfdc', '#92b5bd', '#6493aa', '#48758e', '#355a70', '#264251', '#1a2b36'],

  // creatures
  goblin: ['#e0f090', '#b0d468', '#80b04c', '#58883e', '#3c6236', '#26402c', '#18282a'],
  orc: ['#c8d0a0', '#9cac80', '#748a66', '#526650', '#38483e', '#24302e', '#181e22'],
  skin: ['#fff0d8', '#f8cca8', '#e0a080', '#b87464', '#8a5052', '#5c3442', '#3a2232'],
  leather: ['#d8a878', '#b07c56', '#86583e', '#603c30', '#402626', '#28181c'],
  steel: ['#f0f0e8', '#c8ccc8', '#989ea0', '#6c747a', '#4a5158', '#30353b', '#1c2024'],
  dragon: ['#ffb088', '#f07050', '#d0403c', '#a02838', '#701c34', '#48142c', '#2a0c1e'],
  belly: ['#fff0b0', '#f8d078', '#e0a450', '#b0783c', '#7a4c2c'],
  bone: ['#fffaf0', '#ece0cc', '#cbb89c', '#9a8670', '#685a50'],
  eye: '#ff5040',
  white: '#fffaf0',
} as const;

/** Sky gradients per mood: top -> horizon. */
export const SKY = {
  day: ['#3f74c5', '#4279c9', '#4279c9', '#4a88cf', '#5a9ad0', '#62a2ce', '#82b2cc', '#a2bfcb'],
  dusk: ['#38406e', '#4c4c7c', '#6e5880', '#96647a', '#be746c', '#d88e62', '#e6ac6c', '#eec88c'],
  night: ['#060a1e', '#0a1028', '#0e1634', '#121e42', '#18284e', '#20345a', '#2a4264', '#34506c'],
} as const;

/** Colour the air adds to things far away, per mood. */
export const HAZE = { day: '#9db7bd', dusk: '#d2a088', night: '#6c80a4' } as const;
