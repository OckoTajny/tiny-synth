// Deterministický generátor 200 herních předvoleb pro Tiny Synth.
// Spuštění: `npm run presets` → přepíše src/presets-game.js.
// Každý žánr má vlastní ručně napsané bubnové šablony, basové linky a melodické
// kontury; pseudonáhodný generátor jen vybírá kombinace, takže výsledek je vždy
// stabilní a hudebně ukotvený v C moll pentatonice.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'presets-game.js');
const EXPECTED_TOTAL = 200;
const CLASSIC_NAMES = [
  'Neon Alley',
  'Pixelfunk',
  'Midnight Drive',
  'Lo-fi Sníh',
  'Acid Basement',
  'Starfall',
  'Prázdný list',
];

/* ------------------------------------------------------------------ */
/*  Pseudonáhodnost (mulberry32)                                       */
/* ------------------------------------------------------------------ */

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function shuffled(list, rng) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/* ------------------------------------------------------------------ */
/*  Žánry                                                              */
/* ------------------------------------------------------------------ */

const GENRE_DEFS = [
  {
    id: 'dungeon',
    label: 'Dungeon',
    color: '#9b7bff',
    count: 18,
    bpm: [78, 104],
    swing: [0, 14],
    adj: ['Crimson', 'Hollow', 'Ancient', 'Silent', 'Broken', 'Iron'],
    nouns: ['Crypt', 'Catacomb', 'Dungeon', 'Ossuary'],
    tags: ['temná kobka', 'krápníky a ozvěna', 'pochod do hloubky', 'zapomenutá kryta', 'stíny pod hradem', 'loď duchů'],
    drums: [
      { kick: 'x.......x.......', snare: '........x.......', clap: '................', hat: '..x...x...x...x.', ohat: '................' },
      { kick: 'x.......x.....x.', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
      { kick: 'x.....x.x.......', snare: '........x.......', clap: '................', hat: '....x.......x...', ohat: '................' },
      { kick: 'x.......x...x...', snare: '........x.......', clap: '............x...', hat: 'x...x...x...x...', ohat: '................' },
      { kick: 'x...x...x.......', snare: '........x...x...', clap: '................', hat: '..x...x...x...x.', ohat: '........x.......' },
      { kick: 'x.........x.....', snare: '....x.......x...', clap: '....x...........', hat: 'x.x.x.x.x.x.x.x.', ohat: '................' },
    ],
    bassRhythms: ['x.......x.......', 'x...x.......x...', 'x.......x...x...', 'x...x...x.......', 'x.x.....x.......', 'x.......x.....x.'],
    bassContours: [[0, 3, 0, 1], [0, 0, 3, 2], [0, 1, 0, 3], [0, 4, 3, 1], [0, 3, 5, 3], [0, 2, 1, 0]],
    leadRhythms: ['x.....x...x.....', 'x.....x.......x.', 'x...x.......x...', 'x.......x...x...', 'x.....x...x.....', '..x.....x...x...'],
    leadContours: [[3, 2, 1, 0], [4, 3, 2, 0], [5, 4, 2, 1], [2, 4, 3, 2], [5, 3, 2, 3], [4, 5, 4, 2]],
  },
  {
    id: 'town',
    label: 'Město & obchod',
    color: '#ffd166',
    count: 18,
    bpm: [100, 126],
    swing: [8, 28],
    adj: ['Sunny', 'Copper', 'Little', 'Golden', 'Busy', 'Mossy'],
    nouns: ['Market', 'Tavern', 'Bazaar', 'Workshop'],
    tags: ['trh na náměstí', 'veselý krámek', 'hospoda u cesty', 'ráno ve městě', 'obchodník s mincemi', 'řemeslnická čtvrť'],
    drums: [
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x.....x.x.....x.', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
      { kick: 'x...x..x..x...x.', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
      { kick: 'x...x...x.x...x.', snare: '....x.......x..x', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x..x..x.x...x...', snare: '....x.......x...', clap: '........x.......', hat: 'x.xxx.xxx.xxx.xx', ohat: '................' },
    ],
    bassRhythms: ['x...x.x.x...x.x.', 'x.x.x.x.x.x.x.x.', 'x..x..x.x...x.x.', 'x...x...x.x.x.x.', 'x.x...x.x.x...x.'],
    bassContours: [
      [0, 4, 5, 4, 0, 3, 4, 3],
      [0, 3, 5, 3, 1, 4, 5, 4],
      [0, 0, 4, 5, 3, 3, 4, 5],
      [0, 5, 4, 3, 4, 5, 3, 2],
      [0, 2, 3, 4, 5, 4, 3, 0],
      [0, 5, 0, 4, 0, 5, 4, 3],
    ],
    leadRhythms: ['x.x...x.x.x...x.', 'x...x...x.x...x.', 'x.x.x.x...x...x.', 'x...x.x...x.x...', '..x.x...x.x...x.', 'x.x...x...x.x.x.'],
    leadContours: [
      [5, 4, 5, 6, 7, 6, 5, 4],
      [4, 5, 6, 5, 4, 3, 4, 5],
      [7, 6, 5, 4, 5, 6, 7, 5],
      [5, 7, 6, 5, 4, 5, 4, 3],
      [3, 4, 5, 6, 5, 4, 5, 7],
      [4, 6, 5, 4, 3, 4, 6, 5],
    ],
  },
  {
    id: 'battle',
    label: 'Battle',
    color: '#ff5a5e',
    count: 18,
    bpm: [140, 176],
    swing: [0, 10],
    adj: ['Steel', 'Blazing', 'Fierce', 'Rapid', 'Thunder', 'Red'],
    nouns: ['Charge', 'Clash', 'Assault', 'Skirmish'],
    tags: ['rychlý střet', 'útok na hradby', 'bitva v poli', 'meče a štíty', 'bojová vřava', 'pochod do boje'],
    drums: [
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '................', hat: 'xxxxxxxxxxxxxxxx', ohat: '..x...x...x...x.' },
      { kick: 'x.x.x...x.x.x...', snare: '....x.......x...', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '.......x.......x' },
      { kick: 'x...x...x...x.x.', snare: '....x...x...x...', clap: '................', hat: 'x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.' },
      { kick: 'x...x..xx...x...', snare: '....x.......x.x.', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '................' },
      { kick: 'x...x...x...x...', snare: '....x.x.....x.x.', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '......x.......x.' },
      { kick: 'x..xx...x..xx...', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.' },
    ],
    bassRhythms: ['xxxxxxxxxxxxxxxx', 'x.xxx.xxx.xxx.xx', 'x.x.x.x.x.x.x.x.', 'x.xxx...x.xxx...', 'x.x.xxx.x.x.xxx.'],
    bassContours: [
      [0, 5, 0, 5, 0, 5, 3, 5, 0, 5, 0, 5, 4, 5, 3, 5],
      [0, 0, 5, 0, 3, 0, 5, 4, 0, 0, 5, 0, 3, 4, 5, 3],
      [0, 3, 0, 4, 0, 3, 0, 5, 0, 3, 0, 4, 0, 5, 4, 3],
      [0, 5, 4, 5, 0, 5, 3, 5, 0, 5, 4, 5, 0, 3, 4, 5],
      [0, 0, 3, 3, 4, 4, 5, 5, 0, 0, 3, 3, 4, 5, 4, 3],
      [0, 4, 0, 5, 0, 4, 0, 3, 0, 4, 0, 5, 0, 3, 4, 5],
    ],
    leadRhythms: ['x.x.x.x.x.x.x.x.', 'x.x.x.x.x.x.x.xx', 'xx.xx.x.xx.xx.x.', 'x..x.x..x..x.x..', 'x.xxx.x.x.xxx.x.'],
    leadContours: [
      [5, 7, 6, 7, 5, 7, 6, 5, 5, 7, 6, 7, 4, 5, 6, 7],
      [7, 6, 5, 6, 7, 6, 5, 4, 7, 6, 5, 6, 7, 5, 4, 5],
      [5, 4, 5, 6, 7, 5, 4, 5, 5, 4, 5, 6, 7, 6, 7, 5],
      [4, 5, 4, 5, 6, 5, 6, 7, 4, 5, 4, 5, 6, 7, 5, 4],
      [5, 5, 4, 5, 6, 5, 4, 3, 5, 5, 4, 5, 6, 7, 6, 5],
    ],
  },
  {
    id: 'boss',
    label: 'Boss fight',
    color: '#ff3b6b',
    count: 18,
    bpm: [150, 190],
    swing: [0, 8],
    adj: ['Dread', 'Titan', 'Abyss', 'Crowned', 'Molten', 'Final'],
    nouns: ['Colossus', 'Warden', 'Behemoth', 'Overlord'],
    tags: ['souboj s bossem', 'poslední fáze', 'temné křídlo', 'řev nestvůry', 'zoufalý boj', 'konec cesty'],
    drums: [
      { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '..x...x...x...x.' },
      { kick: 'x.x.x.x.x.x.x.x.', snare: '....x..x....x.x.', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '................' },
      { kick: 'x...x.x.x...x.x.', snare: '....x.......x...', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '......x.......x.' },
      { kick: 'x..x..x.x..x.xx.', snare: '....x..x....x..x', clap: '........x.......', hat: 'x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.' },
      { kick: 'x.x..x.xx.x..x.x', snare: '....x.......x...', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '.......x.......x' },
      { kick: 'x...x...x...x...', snare: '..x.x...x.x.x.x.', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '..x...x...x...x.' },
    ],
    bassRhythms: ['xxxxxxxxxxxxxxxx', 'x.xxx.xxx.xxx.xx', 'x.x.xxx.x.x.xxx.', 'x.xx.xx.x.xx.xx.', 'xxx.xxx.xxx.xxx.'],
    bassContours: [
      [0, 1, 0, 3, 0, 1, 0, 4, 0, 1, 0, 3, 0, 4, 3, 2],
      [0, 0, 1, 0, 3, 0, 1, 0, 0, 0, 1, 0, 4, 3, 1, 0],
      [0, 3, 1, 3, 0, 4, 3, 1, 0, 3, 1, 3, 0, 4, 5, 4],
      [0, 5, 1, 5, 0, 3, 1, 3, 0, 5, 1, 5, 0, 4, 3, 1],
      [0, 1, 3, 1, 0, 1, 4, 1, 0, 1, 3, 1, 0, 3, 1, 0],
      [0, 0, 3, 1, 0, 0, 4, 1, 0, 0, 3, 1, 0, 4, 3, 0],
    ],
    leadRhythms: ['x.x.x.x.x.x.x.x.', 'x.xx.x.x.xx.x.x.', 'x...x.x.x...x.xx', 'xx.x.xx.x.xx.x.x', 'x.x..x.x.x..x.x.'],
    leadContours: [
      [7, 6, 7, 5, 7, 6, 7, 4, 7, 6, 7, 5, 6, 5, 4, 5],
      [5, 7, 5, 7, 4, 7, 5, 7, 5, 7, 5, 7, 6, 5, 7, 6],
      [7, 5, 6, 5, 4, 5, 6, 7, 7, 5, 6, 5, 4, 3, 4, 5],
      [5, 6, 5, 4, 5, 6, 5, 7, 5, 6, 5, 4, 5, 7, 6, 5],
      [7, 7, 6, 5, 4, 5, 6, 5, 7, 7, 6, 5, 4, 5, 7, 6],
    ],
  },
  {
    id: 'menu',
    label: 'Menu & title',
    color: '#74b9ff',
    count: 16,
    bpm: [84, 112],
    swing: [4, 20],
    adj: ['Quiet', 'Starlit', 'Warm', 'First', 'Gentle', 'Paper'],
    nouns: ['Title', 'Boot Screen', 'Pause Menu', 'Intro'],
    tags: ['titulní obrazovka', 'klidné menu', 'start hry', 'pauza', 'úvodní obrazovka', 'čekání na hráče'],
    drums: [
      { kick: 'x.......x.......', snare: '........x.......', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '................' },
      { kick: 'x.......x.......', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
      { kick: 'x.......x...x...', snare: '........x.......', clap: '................', hat: 'x...x...x...x...', ohat: '................' },
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x.......x.......', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '................' },
      { kick: 'x.....x.x.......', snare: '........x.......', clap: '........x.......', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
    ],
    bassRhythms: ['x.......x.......', 'x.......x...x...', 'x.....x.x.......', 'x...x.......x...', 'x.......x.x.....'],
    bassContours: [[0, 3, 0, 4], [0, 1, 0, 3], [0, 5, 4, 3], [0, 0, 3, 5], [0, 4, 3, 1]],
    leadRhythms: ['x...x...x...x...', 'x.x...x.x.x.....', 'x.....x...x...x.', 'x.......x...x...', 'x.x.x...x.x.x...'],
    leadContours: [
      [5, 6, 7, 5],
      [4, 5, 7, 6],
      [7, 5, 4, 5, 6, 5, 4, 3],
      [3, 4, 5, 7, 6, 5, 4, 5],
      [5, 7, 6, 5, 4, 5, 3, 4],
    ],
  },
  {
    id: 'overworld',
    label: 'Overworld & les',
    color: '#a8e063',
    count: 20,
    bpm: [108, 132],
    swing: [6, 24],
    adj: ['Green', 'Winding', 'Dawn', 'Mossy', 'Wild', 'Hidden'],
    nouns: ['Trail', 'Meadow', 'Forest', 'Crossroads'],
    tags: ['cesta lesem', 'zelená pláň', 'putování krajinou', 'lesní mýtina', 'křižovatka cest', 'jarní výprava'],
    drums: [
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '......x.......x.' },
      { kick: 'x.....x.x...x...', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x...x..xx...x...', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', ohat: '................' },
      { kick: 'x...x...x.x...x.', snare: '....x.......x.x.', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x.x...x.x...x.x.', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '................' },
    ],
    bassRhythms: ['x...x.x.x...x.x.', 'x.x.x.x.x.x.x.x.', 'x.....x.x...x.x.', 'x...x...x.x.x...', 'x..x..x.x..x..x.'],
    bassContours: [
      [0, 4, 5, 3, 4, 5, 3, 2],
      [0, 3, 4, 5, 3, 4, 2, 0],
      [0, 5, 4, 3, 2, 1, 0, 3],
      [0, 0, 4, 3, 5, 4, 3, 0],
      [0, 2, 3, 4, 5, 3, 4, 3],
    ],
    leadRhythms: ['x...x.x...x.x...', 'x.x...x.x...x.x.', 'x...x...x.x.x...', '..x.x...x.x...x.', 'x.x.x...x...x.x.'],
    leadContours: [
      [5, 6, 5, 4, 5, 7, 6, 5],
      [4, 5, 6, 7, 6, 5, 4, 5],
      [7, 6, 5, 4, 3, 4, 5, 6],
      [5, 7, 6, 7, 5, 4, 3, 5],
      [3, 5, 4, 6, 5, 4, 5, 7],
    ],
  },
  {
    id: 'ice',
    label: 'Ice level',
    color: '#8fe3ff',
    count: 16,
    bpm: [96, 122],
    swing: [0, 14],
    adj: ['Frozen', 'Glacier', 'Silver', 'Crystal', 'Pale', 'Frost'],
    nouns: ['Cavern', 'Slide', 'Tundra', 'Spire'],
    tags: ['ledová jeskyně', 'kluzká plocha', 'mráz a krystalky', 'ledová věž', 'sněžná pláň', 'zamrzlé jezero'],
    drums: [
      { kick: 'x.......x.......', snare: '....x.......x...', clap: '................', hat: '..x...x...x...x.', ohat: '................' },
      { kick: 'x.......x...x...', snare: '............x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
      { kick: 'x.....x.x.......', snare: '........x.......', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x.......x.....x.', snare: '....x.......x...', clap: '................', hat: 'x...x...x...x...', ohat: '..............x.' },
      { kick: 'x...x...x.......', snare: '........x.......', clap: '........x.......', hat: 'x.x.x.x.x.x.x.x.', ohat: '................' },
    ],
    bassRhythms: ['x.......x.......', 'x.......x...x...', 'x...x.......x...', 'x.....x.x.......', 'x...x...x...x...'],
    bassContours: [[0, 3, 4, 3], [0, 0, 4, 5], [0, 5, 4, 3], [0, 3, 0, 4], [0, 1, 4, 3]],
    leadRhythms: ['x.x.x.x.x.x.x.x.', 'x.x.x.x...x.x.x.', 'x...x.x.x...x.x.', 'x.x.x...x.x.x...', '..x.x.x...x.x.x.'],
    leadContours: [
      [7, 5, 6, 5, 7, 5, 6, 4, 7, 5, 6, 5, 4, 5, 7, 6],
      [7, 6, 5, 4, 5, 6, 7, 5, 7, 6, 5, 4, 3, 4, 5, 6],
      [5, 7, 6, 7, 5, 7, 6, 5, 4, 5, 7, 6, 5, 7, 6, 5],
      [4, 5, 6, 7, 5, 6, 7, 5, 4, 5, 6, 7, 6, 5, 4, 5],
      [7, 4, 5, 7, 6, 4, 5, 7, 7, 4, 5, 7, 5, 6, 7, 6],
    ],
  },
  {
    id: 'desert',
    label: 'Poušť',
    color: '#ffa94d',
    count: 16,
    bpm: [92, 118],
    swing: [18, 38],
    adj: ['Dusty', 'Scorched', 'Golden', 'Endless', 'Amber', 'Dry'],
    nouns: ['Dunes', 'Caravan', 'Oasis', 'Bazaar'],
    tags: ['písečné duny', 'karavana v poušti', 'oáza pod sluncem', 'žhnoucí písek', 'pouštní trh', 'vůně koření'],
    drums: [
      { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '................' },
      { kick: 'x..x..x.x..x..x.', snare: '............x...', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', ohat: '......x.......x.' },
      { kick: 'x...x..x..x.x...', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x..x..x.x..x..x.', snare: '....x.......x.x.', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '......x.......x.' },
      { kick: 'x...x.x.x...x.x.', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', ohat: '................' },
      { kick: 'x..x..x.x..x..x.', snare: '........x.......', clap: '........x.......', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
    ],
    bassRhythms: ['x..x..x.x..x..x.', 'x..x..x...x.x...', 'x.x...x.x.x...x.', 'x..x..x...x..x..', 'x...x.x.x...x.x.'],
    bassContours: [
      [0, 1, 3, 1, 0, 4, 3, 1],
      [0, 3, 1, 0, 4, 3, 1, 0],
      [0, 1, 3, 4, 3, 1, 0, 1],
      [0, 0, 1, 3, 4, 3, 1, 0],
      [0, 4, 1, 3, 0, 4, 1, 3],
    ],
    leadRhythms: ['x..x.x..x..x.x..', 'x.x..x..x.x..x..', 'x..x..x.x..x..x.', '..x.x..x..x.x..x', 'x..x.x..x.x..x..'],
    leadContours: [
      [5, 4, 3, 5, 4, 3, 4, 5],
      [4, 3, 4, 5, 4, 3, 1, 3],
      [7, 5, 4, 5, 7, 5, 4, 3],
      [5, 6, 5, 4, 3, 4, 5, 4],
      [3, 4, 3, 5, 4, 3, 4, 5],
    ],
  },
  {
    id: 'victory',
    label: 'Victory jingle',
    color: '#ffe066',
    count: 14,
    bpm: [130, 160],
    swing: [0, 10],
    adj: ['Grand', 'Bright', 'Royal', 'Golden', 'Hero', 'Shining'],
    nouns: ['Fanfare', 'Triumph', 'Anthem', 'March'],
    tags: ['vítězná fanfára', 'level splněn', 'sláva hrdinovi', 'zlatá trofej', 'potlesk', 'konec dobré etapy'],
    drums: [
      { kick: 'x...x...x...x...', snare: '....x...x...x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x...x...x...x...', snare: '....x.x.x...x.x.', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '................' },
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.' },
      { kick: 'x...x...x...x.x.', snare: '....x...x.x.x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '......x.......x.' },
      { kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x...', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '................' },
      { kick: 'x...x...x...x...', snare: '....x.x.....x.x.', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
    ],
    bassRhythms: ['x.x.x.x.x.x.x.x.', 'x...x...x.x.x.x.', 'x.x.x.x.x...x.x.', 'x.x...x.x.x...x.', 'x.x.x...x.x.x...'],
    bassContours: [
      [0, 5, 0, 5, 0, 5, 3, 5],
      [0, 3, 4, 5, 3, 4, 5, 3],
      [0, 0, 5, 4, 3, 3, 5, 5],
      [0, 5, 4, 5, 3, 5, 4, 5],
      [0, 4, 5, 5, 0, 4, 5, 5],
    ],
    leadRhythms: ['x.x.x.x.x.x.x.x.', 'x.x.x.x.x.x.x...', 'x.xx.xx.x.x.x.x.', 'x.x.x.x.x.......', 'x.x.x.x.x.x.x.xx'],
    leadContours: [
      [3, 4, 5, 7, 6, 5, 4, 7, 3, 4, 5, 7, 5, 6, 7, 7],
      [0, 2, 4, 5, 7, 5, 4, 5, 6, 7, 6, 7, 5, 4, 5, 7],
      [5, 6, 7, 5, 4, 5, 6, 7, 5, 6, 7, 5, 6, 7, 7, 7],
      [4, 5, 7, 6, 5, 4, 5, 7, 4, 5, 7, 6, 5, 6, 7, 7],
      [7, 5, 6, 7, 5, 4, 5, 7, 7, 5, 6, 7, 6, 5, 7, 7],
    ],
  },
  {
    id: 'gameover',
    label: 'Game over',
    color: '#b08ea2',
    count: 12,
    bpm: [66, 92],
    swing: [10, 30],
    adj: ['Last', 'Fading', 'Lonely', 'Final', 'Broken', 'Dim'],
    nouns: ['Candle', 'Farewell', 'Game Over', 'Requiem'],
    tags: ['konec hry', 'poslední svíce', 'loučení', 'temný závěr', 'smutná tečka', 'odpočívej v pokoji'],
    drums: [
      { kick: 'x.......x.......', snare: '........x.......', clap: '................', hat: 'x...x...x...x...', ohat: '................' },
      { kick: 'x.......x.......', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
      { kick: 'x.......x.......', snare: '............x...', clap: '............x...', hat: 'x...x...x...x...', ohat: '................' },
      { kick: 'x.......x...x...', snare: '........x.......', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '................' },
      { kick: 'x.......x.......', snare: '....x.......x...', clap: '................', hat: '....x.......x...', ohat: '................' },
      { kick: 'x.....x.x.......', snare: '........x.......', clap: '........x.......', hat: 'x...x...x...x...', ohat: '................' },
    ],
    bassRhythms: ['x.......x.......', 'x.......x...x...', 'x...x.......x...', 'x.....x...x.....', 'x...x...x.......'],
    bassContours: [[7, 5, 4, 3], [5, 4, 3, 1], [4, 3, 2, 0], [5, 3, 1, 0], [3, 2, 1, 0], [7, 6, 5, 4, 3, 0]],
    leadRhythms: ['x.....x.....x...', 'x...x.......x...', 'x.....x...x.....', 'x...x...x.......', 'x.......x...x...'],
    leadContours: [[7, 6, 5, 4, 3, 0], [7, 5, 4, 3, 2, 0], [5, 4, 3, 2, 1, 0], [7, 6, 5, 4, 3, 2, 1, 0], [7, 5, 4, 2, 1, 0]],
  },
  {
    id: 'puzzle',
    label: 'Puzzle',
    color: '#4fe0c0',
    count: 16,
    bpm: [100, 124],
    swing: [4, 22],
    adj: ['Clever', 'Tricky', 'Tiny', 'Clockwork', 'Hidden', 'Curious'],
    nouns: ['Riddle', 'Block', 'Key', 'Labyrinth'],
    tags: ['hlavolam', 'tikající hodiny', 'skládačka', 'hledání klíče', 'logická hra', 'bludiště'],
    drums: [
      { kick: 'x.......x.......', snare: '..x...x...x...x.', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '................' },
      { kick: 'x.......x...x...', snare: '..x...x...x...x.', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x.......x.......', snare: '....x...x...x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
      { kick: 'x.....x.x.......', snare: '..x...x...x...x.', clap: '................', hat: 'x.xxx.xxx.xxx.xx', ohat: '................' },
      { kick: 'x...x...x...x...', snare: '........x.......', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
    ],
    bassRhythms: ['x...x...x...x...', 'x.......x...x...', 'x...x.x.x...x.x.', 'x.x...x.x.x...x.', 'x...x...x.x.x...'],
    bassContours: [[0, 3, 4, 3], [0, 4, 5, 4], [0, 3, 5, 4], [0, 0, 4, 3], [0, 5, 3, 4]],
    leadRhythms: ['x.x.x.x...x.x.x.', 'x.x.x...x.x.x...', 'x.x.x.x.x.x.x.x.', 'x...x.x.x...x.x.', 'x.x...x.x.x.x...'],
    leadContours: [
      [5, 4, 5, 6, 5, 4, 7, 6],
      [7, 6, 5, 4, 7, 6, 5, 4],
      [4, 5, 6, 5, 4, 5, 7, 5],
      [5, 7, 6, 5, 4, 5, 6, 5],
      [6, 5, 4, 3, 4, 5, 4, 6],
    ],
  },
  {
    id: 'space',
    label: 'Space',
    color: '#c792ea',
    count: 18,
    bpm: [80, 112],
    swing: [0, 12],
    adj: ['Nebula', 'Orbit', 'Solar', 'Distant', 'Lunar', 'Cosmic'],
    nouns: ['Drift', 'Station', 'Voyage', 'Beacon'],
    tags: ['vesmírný drift', 'stanice na orbitě', 'hvězdná pouť', 'ticho vesmíru', 'měsíční maják', 'daleká galaxie'],
    drums: [
      { kick: 'x.......x.......', snare: '........x.......', clap: '................', hat: '..x...x...x...x.', ohat: '................' },
      { kick: 'x.......x...x...', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' },
      { kick: 'x.......x.....x.', snare: '............x...', clap: '............x...', hat: 'x...x...x...x...', ohat: '........x.......' },
      { kick: 'x...x...x...x...', snare: '....x.......x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      { kick: 'x.....x.x.......', snare: '........x.......', clap: '................', hat: '..x...x...x...x.', ohat: '..............x.' },
      { kick: 'x.......x.x.....', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', ohat: '......x.........' },
    ],
    bassRhythms: ['x.......x.......', 'x.......x...x...', 'x.....x...x.....', 'x...x.......x...', 'x.......x.x.....'],
    bassContours: [[0, 4, 3, 5], [0, 5, 4, 3], [0, 3, 4, 5], [0, 0, 5, 4], [0, 4, 5, 3]],
    leadRhythms: ['x.x.x.x.x.x.x.x.', 'x.x.x.x...x.x...', 'x...x.x.x...x.x.', 'x.x...x.x.x...x.', 'x.x.x...x...x.x.'],
    leadContours: [
      [7, 5, 6, 4, 7, 5, 6, 5, 7, 5, 6, 4, 5, 6, 7, 5],
      [4, 5, 7, 6, 5, 4, 7, 5, 4, 5, 7, 6, 5, 7, 6, 5],
      [7, 6, 7, 5, 4, 5, 7, 6, 7, 6, 7, 5, 4, 5, 6, 5],
      [5, 7, 4, 6, 5, 7, 4, 6, 5, 7, 4, 6, 5, 4, 3, 5],
      [7, 4, 5, 6, 7, 4, 5, 6, 7, 4, 5, 6, 5, 7, 6, 5],
    ],
  },
];

/* ------------------------------------------------------------------ */
/*  Převod šablon na datový model                                      */
/* ------------------------------------------------------------------ */

function cleanRow(source, label) {
  const clean = String(source).replace(/\s+/g, '');
  if (clean.length !== 16) throw new Error(`${label}: řádek musí mít 16 kroků, má ${clean.length}: "${source}"`);
  return clean;
}

function buildDrums(template, label) {
  const tracks = {};
  for (const key of ['kick', 'snare', 'clap', 'hat', 'ohat']) {
    const row = cleanRow(template[key], `${label}/${key}`);
    if (/[^x.]/.test(row)) throw new Error(`${label}/${key}: neplatný znak v "${row}"`);
    tracks[key] = [...row].map((ch) => (ch === 'x' ? 1 : 0));
  }
  // Open hat má přednost – v jednom kroku nechceme dva činely přes sebe.
  for (let i = 0; i < 16; i += 1) if (tracks.ohat[i]) tracks.hat[i] = 0;
  return tracks;
}

function buildMelody(rhythm, contour, kind, label) {
  const clean = cleanRow(rhythm, `${label}/${kind}`);
  if (/[^x.]/.test(clean)) throw new Error(`${label}/${kind}: neplatný znak v "${clean}"`);
  if (!contour.length) throw new Error(`${label}/${kind}: prázdná kontura`);
  for (const note of contour) {
    if (!Number.isInteger(note) || note < 0 || note > 7) throw new Error(`${label}/${kind}: nota mimo rozsah (${note})`);
  }
  let hit = 0;
  return [...clean].map((ch) => {
    if (ch !== 'x') return -1;
    const value = contour[hit % contour.length];
    hit += 1;
    return value;
  });
}

/* ------------------------------------------------------------------ */
/*  Generování                                                         */
/* ------------------------------------------------------------------ */

const usedNames = new Set(CLASSIC_NAMES.map((name) => name.toLowerCase()));
const usedContent = new Set();
const presets = [];
const genreMeta = [];

for (const def of GENRE_DEFS) {
  // 1. Názvy: všechny kombinace přídavné jméno + podstatné jméno, zamíchané deterministicky.
  const nameRng = mulberry32(hashString(`names:${def.id}`));
  const combos = [];
  for (const adj of def.adj) for (const noun of def.nouns) combos.push(`${adj} ${noun}`);
  const namePool = shuffled(combos, nameRng).filter((name) => name.length <= 40 && !usedNames.has(name.toLowerCase()));
  if (namePool.length < def.count) throw new Error(`Žánr ${def.id}: málo unikátních názvů (${namePool.length} < ${def.count}).`);

  // 2. Patterny: deterministický výběr šablon, duplicity se přeskočí a zkusí znovu.
  const rng = mulberry32(hashString(`patterns:${def.id}`));
  let made = 0;
  let attempts = 0;
  while (made < def.count) {
    attempts += 1;
    if (attempts > 20000) throw new Error(`Žánr ${def.id}: nedaří se najít unikátní pattern.`);

    const name = namePool[made];
    const drums = buildDrums(pick(rng, def.drums), `${name}/drums`);
    const bass = buildMelody(pick(rng, def.bassRhythms), pick(rng, def.bassContours), 'bass', name);
    const lead = buildMelody(pick(rng, def.leadRhythms), pick(rng, def.leadContours), 'lead', name);
    const bpm = randInt(rng, def.bpm[0], def.bpm[1]);
    const swing = randInt(rng, def.swing[0], def.swing[1]);
    const tag = pick(rng, def.tags);

    const tracks = { ...drums, bass, lead };
    const contentKey = JSON.stringify(tracks);
    if (usedContent.has(contentKey)) continue;

    // Kontrola hudební smysluplnosti.
    const count = (row) => row.filter((v) => v === 1).length;
    const notes = (row) => row.filter((v) => v >= 0).length;
    if (count(drums.kick) < 2) throw new Error(`${name}: příliš málo kicků.`);
    if (notes(bass) < 2) throw new Error(`${name}: bas má méně než 2 tóny.`);
    if (notes(lead) < 3) throw new Error(`${name}: lead má méně než 3 tóny.`);
    if (bpm < 60 || bpm > 200) throw new Error(`${name}: BPM mimo rozsah (${bpm}).`);
    if (swing < 0 || swing > 70) throw new Error(`${name}: swing mimo rozsah (${swing}).`);

    usedContent.add(contentKey);
    usedNames.add(name.toLowerCase());
    presets.push({
      format: 'tiny-synth-pattern',
      version: 1,
      name,
      tag,
      genre: def.id,
      genreLabel: def.label,
      bpm,
      swing,
      tracks,
    });
    made += 1;
  }

  genreMeta.push({ id: def.id, label: def.label, color: def.color, count: def.count });
}

/* ------------------------------------------------------------------ */
/*  Finální validace                                                   */
/* ------------------------------------------------------------------ */

if (presets.length !== EXPECTED_TOTAL) throw new Error(`Očekáváno ${EXPECTED_TOTAL} předvoleb, vygenerováno ${presets.length}.`);
if (usedNames.size !== presets.length + CLASSIC_NAMES.length) throw new Error('Názvy nejsou unikátní.');
if (new Set(presets.map((p) => JSON.stringify(p.tracks))).size !== presets.length) throw new Error('Patterny nejsou unikátní.');

/* ------------------------------------------------------------------ */
/*  Zápis modulu                                                       */
/* ------------------------------------------------------------------ */

const rowLiteral = (row) => `[${row.join(', ')}]`;

const lines = [];
lines.push('// Vygenerováno skriptem scripts/generate-presets.mjs (`npm run presets`).');
lines.push('// Needitovat ručně – změny šablon a žánrů dělej ve skriptu a spusť ho znovu.');
lines.push('// 200 herních předvoleb v C moll pentatonice: bicí + bas + lead, stejný formát jako CLASSIC_PRESETS.');
lines.push('');
lines.push('export const GAME_GENRES = [');
for (const meta of genreMeta) {
  lines.push(`  { id: '${meta.id}', label: ${JSON.stringify(meta.label)}, color: '${meta.color}', count: ${meta.count} },`);
}
lines.push('];');
lines.push('');
lines.push('export const GAME_PRESETS = [');
for (const preset of presets) {
  lines.push('  {');
  lines.push("    format: 'tiny-synth-pattern',");
  lines.push(`    version: 1,`);
  lines.push(`    name: ${JSON.stringify(preset.name)},`);
  lines.push(`    tag: ${JSON.stringify(preset.tag)},`);
  lines.push(`    genre: '${preset.genre}',`);
  lines.push(`    genreLabel: ${JSON.stringify(preset.genreLabel)},`);
  lines.push(`    bpm: ${preset.bpm},`);
  lines.push(`    swing: ${preset.swing},`);
  lines.push('    tracks: {');
  for (const key of ['kick', 'snare', 'clap', 'hat', 'ohat', 'bass', 'lead']) {
    lines.push(`      ${key}: ${rowLiteral(preset.tracks[key])},`);
  }
  lines.push('    },');
  lines.push('  },');
}
lines.push('];');
lines.push('');

writeFileSync(OUT, `${lines.join('\n')}`, 'utf8');

console.log(`Zapsáno ${presets.length} herních předvoleb do src/presets-game.js`);
for (const meta of genreMeta) console.log(`  ${meta.label.padEnd(18)} ${String(meta.count).padStart(3)}`);
console.log(`Celkem unikátních názvů včetně klasických: ${usedNames.size}`);
