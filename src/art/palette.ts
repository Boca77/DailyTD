// Painterly, hue-shifted palette. Every ramp runs light -> dark:
// highlights lean warm (yellow), shadows lean cool (teal / blue / purple).

export const INK = '#141028';

export const C = {
  // foliage
  leafGreen: ['#d2d676', '#a6b64e', '#7a953c', '#557536', '#385832', '#24402c', '#162b26'],
  leafTeal: ['#b8f0c8', '#78d0a8', '#46a890', '#2e8080', '#215c66', '#183f4e', '#102838'],
  leafPine: ['#9cb86c', '#6c9250', '#4a7142', '#315539', '#213f33', '#162d2c', '#0e1f24'],
  leafDeep: ['#b4c468', '#86a048', '#5f8038', '#426234', '#2c4a30', '#1c352b', '#122424'],
  leafPurple: ['#f4c0dc', '#d08cbc', '#a8649e', '#7c4a84', '#56366a', '#3a2650', '#241838'],
  leafAutumn: ['#f6d07a', '#dea04a', '#b8743a', '#8a5030', '#60362a', '#402426', '#28181e'],
  grass: ['#c2ca66', '#9cb04c', '#789440', '#587a38', '#3e6034', '#2a4830', '#1c342a'],
  moss: ['#b0bc58', '#849c44', '#5c7a38', '#3e5a34'],

  // ground
  dirt: ['#ecd6a4', '#d0b284', '#ac8c66', '#856a50', '#5e4a3e', '#3e302e'],
  cobble: ['#e8e0d0', '#c4bcb0', '#9a9490', '#726e72', '#4e4c58', '#323242'],

  // building materials
  stone: ['#eeeaf0', '#c8c4d4', '#a09cb4', '#7a7894', '#575674', '#3a3a56', '#24243c'],
  stoneWarm: ['#f6e8cc', '#dcc6a4', '#b8a084', '#8e7a6a', '#66564e', '#44383c', '#2a2230'],
  /** weathered castle stone and its tiles */
  castle: ['#f4e8cc', '#d8caac', '#b6a88f', '#918573', '#6c635e', '#4b4650', '#322f3f', '#201e2e'],
  crag: ['#e4dcc8', '#bdb4a4', '#948c84', '#6e6868', '#4e4a54', '#343342', '#22212f'],
  roofTile: ['#ffa078', '#e8684a', '#c4412f', '#97302c', '#6c2329', '#451a26', '#2a1220'],
  bark: ['#d8a878', '#a87650', '#7c5238', '#56382c', '#382420', '#221618'],
  wood: ['#f0c088', '#c88c58', '#9a643c', '#6e442e', '#4a2c24', '#2c1a1a'],
  roofTeal: ['#d0fff4', '#8ee8e0', '#50c0c8', '#3090a8', '#226884', '#1a4660', '#122c44'],
  roofRed: ['#ffc0a0', '#f08068', '#d0504a', '#a03444', '#72243c', '#4a1830', '#2c1024'],
  roofBlue: ['#c8d8ff', '#90a8f8', '#6474d8', '#4650b0', '#323688', '#22245e', '#16163c'],
  gold: ['#fff8c0', '#ffe070', '#f0b040', '#c07c2c', '#8a5226', '#56321e'],
  cloth: ['#ffb0a0', '#f06858', '#c83c4c', '#962a44', '#641c36', '#3c1228'],

  // magic + light
  arcane: ['#ffe8ff', '#f0a8ff', '#c070f0', '#8a48d0', '#5a2ea0', '#381c6c'],
  ice: ['#ffffff', '#d8f8ff', '#9ce4f8', '#60bce8', '#3a88c8', '#2a5c9c', '#1c3a6c'],
  fire: ['#ffffe0', '#fff080', '#ffc040', '#ff8030', '#e04828', '#a02428'],
  windowGlow: ['#fff8d0', '#ffe080', '#ffb040', '#e07830'],

  water: ['#d8f4f4', '#98d0dc', '#5ca4c0', '#3c80a4', '#2c6086', '#224668', '#1a324c'],

  // creatures
  goblin: ['#e0f090', '#b0d468', '#80b04c', '#58883e', '#3c6236', '#26402c', '#18282a'],
  orc: ['#c8d0a0', '#9cac80', '#748a66', '#526650', '#38483e', '#24302e', '#181e22'],
  skin: ['#fff0d8', '#f8cca8', '#e0a080', '#b87464', '#8a5052', '#5c3442', '#3a2232'],
  leather: ['#d8a878', '#b07c56', '#86583e', '#603c30', '#402626', '#28181c'],
  steel: ['#ffffff', '#dce4f0', '#aab4c8', '#7a84a0', '#535a78', '#363a54', '#22243a'],
  dragon: ['#ffb088', '#f07050', '#d0403c', '#a02838', '#701c34', '#48142c', '#2a0c1e'],
  belly: ['#fff0b0', '#f8d078', '#e0a450', '#b0783c', '#7a4c2c'],
  bone: ['#fffaf0', '#ece0cc', '#cbb89c', '#9a8670', '#685a50'],
  eye: '#ff5040',
  white: '#fffaf0',
} as const;

/** Sky gradients per mood: top -> horizon. */
export const SKY = {
  day: ['#2c5cac', '#3568b8', '#4177c2', '#5188cc', '#669ad6', '#80aede', '#9cc2e6', '#bcd6ea'],
  dusk: ['#2c2c64', '#4a3a78', '#7a4a80', '#b05a76', '#d8746a', '#f09a60', '#f8c068', '#fce08a'],
  night: ['#060a1e', '#0a1028', '#0e1634', '#121e42', '#18284e', '#20345a', '#2a4264', '#34506c'],
} as const;
