// Painterly, hue-shifted palette. Every ramp runs light -> dark:
// highlights lean warm (yellow), shadows lean cool (teal / blue / purple).

export const INK = '#141028';

export const C = {
  // foliage
  leafGreen: ['#e2f08a', '#b0d85a', '#78b444', '#4c8c3e', '#2e6a3e', '#1c4a3c', '#12302f'],
  leafTeal: ['#b8f0c8', '#78d0a8', '#46a890', '#2e8080', '#215c66', '#183f4e', '#102838'],
  leafPurple: ['#f4c0dc', '#d08cbc', '#a8649e', '#7c4a84', '#56366a', '#3a2650', '#241838'],
  leafAutumn: ['#ffe08a', '#f8a848', '#d8703a', '#a84a30', '#74322c', '#4a2228', '#2c161e'],
  grass: ['#b8dc6a', '#8cc252', '#62a046', '#45823e', '#306638', '#204a32', '#16362a'],
  moss: ['#c8e070', '#94c050', '#5e963e', '#3c6e36'],

  // ground
  dirt: ['#f0d8a0', '#d8b47c', '#b48c62', '#8c6a4e', '#64493c', '#42302c'],
  cobble: ['#e8e0d0', '#c4bcb0', '#9a9490', '#726e72', '#4e4c58', '#323242'],

  // building materials
  stone: ['#eeeaf0', '#c8c4d4', '#a09cb4', '#7a7894', '#575674', '#3a3a56', '#24243c'],
  stoneWarm: ['#f6e8cc', '#dcc6a4', '#b8a084', '#8e7a6a', '#66564e', '#44383c', '#2a2230'],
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
  day: ['#3a7cc8', '#4c90d4', '#62a4dc', '#7cb8e2', '#98cae6', '#b6dae8', '#d4e8e6', '#ece8d8'],
  dusk: ['#2c2c64', '#4a3a78', '#7a4a80', '#b05a76', '#d8746a', '#f09a60', '#f8c068', '#fce08a'],
  night: ['#060a1e', '#0a1028', '#0e1634', '#121e42', '#18284e', '#20345a', '#2a4264', '#34506c'],
} as const;
