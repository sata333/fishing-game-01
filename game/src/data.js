// Species table and shop catalogue for Lantern Pier.
// depth: preferred swimming band as a fraction of the water column (0 = surface).
// rarity: 0 common .. 4 legendary. fight: how hard it pulls during the reel-in.
export const SPECIES = [
  { id: 'minnow',   name: 'Pebble Minnow',   rarity: 0, value: 12,  kg: [0.1, 0.4], depth: 0.18, size: 26, fight: 0.5, body: '#b8c9d9', fin: '#7d97ad', belly: '#eef4f8', pattern: 'plain' },
  { id: 'perch',    name: 'Sunny Perch',     rarity: 0, value: 28,  kg: [0.4, 1.1], depth: 0.30, size: 38, fight: 0.8, body: '#e8b64c', fin: '#c47f2a', belly: '#f7e3ae', pattern: 'stripes' },
  { id: 'dace',     name: 'Silver Dace',     rarity: 0, value: 22,  kg: [0.3, 0.8], depth: 0.24, size: 34, fight: 0.7, body: '#cfd8e3', fin: '#8fa5ba', belly: '#ffffff', pattern: 'plain' },
  { id: 'trout',    name: 'Ember Trout',     rarity: 1, value: 65,  kg: [0.8, 2.2], depth: 0.42, size: 48, fight: 1.2, body: '#7fae8e', fin: '#d97b4f', belly: '#f2d8b8', pattern: 'spots' },
  { id: 'carp',     name: 'Mossback Carp',   rarity: 1, value: 58,  kg: [1.2, 3.4], depth: 0.62, size: 56, fight: 1.1, body: '#8a9a5b', fin: '#5f7038', belly: '#d9dfae', pattern: 'scales' },
  { id: 'pike',     name: 'Jade Pike',       rarity: 2, value: 140, kg: [1.5, 4.5], depth: 0.50, size: 68, fight: 1.7, body: '#3e8e6e', fin: '#256b4e', belly: '#cfe8c9', pattern: 'spots' },
  { id: 'catfish',  name: 'Midnight Catfish',rarity: 2, value: 165, kg: [2.0, 6.0], depth: 0.85, size: 72, fight: 1.8, body: '#4a4e69', fin: '#2e3150', belly: '#9a8fb5', pattern: 'whiskers' },
  { id: 'koi',      name: 'Golden Koi',      rarity: 3, value: 420, kg: [1.0, 3.0], depth: 0.36, size: 58, fight: 2.0, body: '#f5a623', fin: '#e07b1f', belly: '#ffe9b8', pattern: 'patches' },
  { id: 'sturgeon', name: 'Old Sturgeon',    rarity: 3, value: 480, kg: [4.0, 11.0],depth: 0.78, size: 88, fight: 2.4, body: '#6b7c8d', fin: '#47586a', belly: '#c3cfda', pattern: 'ridge' },
  { id: 'moonfish', name: 'Moonlit Opah',    rarity: 4, value: 950, kg: [3.0, 8.0], depth: 0.55, size: 80, fight: 2.8, body: '#7b6fd6', fin: '#f2c14e', belly: '#d9d2ff', pattern: 'stars' },
  { id: 'ember',    name: 'Emberfin Leviathan', rarity: 4, value: 1400, kg: [6.0, 15.0], depth: 0.70, size: 104, fight: 3.4, body: '#c94f4f', fin: '#7e2a3a', belly: '#f7c59f', pattern: 'stripes' },
  { id: 'glass',    name: 'Glass Eel',       rarity: 2, value: 190, kg: [0.5, 1.6], depth: 0.68, size: 62, fight: 1.5, body: '#a8e6e0', fin: '#5fb8b0', belly: '#eafffb', pattern: 'plain' },
];

export const RARITY = [
  { label: 'Common',    color: '#b8c9d9' },
  { label: 'Uncommon',  color: '#7fd08c' },
  { label: 'Rare',      color: '#5fb8e6' },
  { label: 'Epic',      color: '#c792ea' },
  { label: 'Legendary', color: '#ffd54e' },
];

// Each track has 4 levels (0 = starting gear). costs[i] buys level i+1.
export const SHOP = [
  { id: 'rod',  name: 'Rod',  icon: '🎣', costs: [120, 300, 650],
    tiers: ['Bamboo Rod', 'Cedar Rod', 'Carbon Rod', 'Lanternwood Rod'],
    blurb: 'Longer casts, faster reeling.' },
  { id: 'line', name: 'Line', icon: '🧵', costs: [100, 260, 560],
    tiers: ['Hemp Line', 'Braided Line', 'Silksteel Line', 'Moonthread Line'],
    blurb: 'Wider safe tension zone.' },
  { id: 'lure', name: 'Lure', icon: '✨', costs: [90, 240, 520],
    tiers: ['Wooden Plug', 'Copper Spoon', 'Prism Jig', 'Firefly Lure'],
    blurb: 'Fish notice it from farther away.' },
  { id: 'bait', name: 'Bait', icon: '🪱', costs: [80, 220, 480],
    tiers: ['Plain Worms', 'Honey Grubs', 'Spiced Roe', 'Starlight Paste'],
    blurb: 'Rarer fish come to investigate.' },
];

export const WEATHERS = [
  { id: 'clear',  label: 'Clear skies', biteBonus: 1.0 },
  { id: 'breeze', label: 'Lake breeze', biteBonus: 1.15 },
  { id: 'rain',   label: 'Soft rain',   biteBonus: 1.35 },
  { id: 'mist',   label: 'Morning mist', biteBonus: 1.2 },
];
