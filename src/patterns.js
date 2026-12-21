// Datový model Tiny Synth: stopy, předvolby, náhodný generátor a validace patternů.

import { GAME_PRESETS } from './presets-game.js';

export { GAME_GENRES } from './presets-game.js';

export const STEP_COUNT = 16;
export const BPM_MIN = 60;
export const BPM_MAX = 200;
export const SWING_MAX = 70;
export const FORMAT = 'tiny-synth-pattern';
export const VERSION = 1;
export const DEFAULT_VOLUME = 0.72;

export const TRACKS = [
  { id: 'kick', name: 'Kick', sub: 'KOPÁK · 01', color: '#FF5A5E', melody: false },
  { id: 'snare', name: 'Snare', sub: 'VIRBL · 02', color: '#FF9F43', melody: false },
  { id: 'clap', name: 'Clap', sub: 'TLESK · 03', color: '#FF6FAE', melody: false },
  { id: 'hat', name: 'Hi-hat', sub: 'ČINEL · 04', color: '#4FE0C0', melody: false },
  { id: 'ohat', name: 'Open hat', sub: 'OPEN HAT · 05', color: '#A8E063', melody: false },
  { id: 'bass', name: 'Bass', sub: 'BASOVÁ LINKA', color: '#FFD166', melody: true, section: 'melody' },
  { id: 'lead', name: 'Lead', sub: 'MELODIE', color: '#74B9FF', melody: true, section: 'melody' },
];

export const TRACK_BY_ID = Object.fromEntries(TRACKS.map((track) => [track.id, track]));

// Celý projekt jede v C moll pentatonice – bas i lead jsou proto vždy spolu v souladu.
export const SCALE = {
  bass: ['C2', 'Eb2', 'F2', 'G2', 'Bb2', 'C3', 'Eb3', 'G3'],
  lead: ['C4', 'Eb4', 'F4', 'G4', 'Bb4', 'C5', 'Eb5', 'G5'],
};

export const SCALE_LABEL = { bass: 'C2–G3', lead: 'C4–G5' };

const NOTE_OFFSETS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Převede název noty (např. "Eb2") na frekvenci v Hz. */
export function noteToFreq(note) {
  const match = /^([A-G])([b#]?)(-?\d)$/.exec(note);
  if (!match) throw new Error(`Neplatná nota: ${note}`);
  const semitone = NOTE_OFFSETS[match[1]] + (match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0);
  const midi = 12 * (Number(match[3]) + 1) + semitone;
  return 440 * 2 ** ((midi - 69) / 12);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function formatNote(note, withOctave = true) {
  return withOctave ? note : note.replace(/-?\d$/, '');
}

export function emptyTrack(def) {
  return def.melody ? Array(STEP_COUNT).fill(-1) : Array(STEP_COUNT).fill(0);
}

export function clonePattern(pattern) {
  const tracks = {};
  for (const def of TRACKS) {
    tracks[def.id] = [...(pattern.tracks?.[def.id] ?? emptyTrack(def))];
  }
  return {
    format: FORMAT,
    version: VERSION,
    name: pattern.name,
    bpm: pattern.bpm,
    swing: pattern.swing,
    tracks,
  };
}

export function countActive(pattern) {
  return TRACKS.reduce((sum, def) => {
    const row = pattern.tracks[def.id] ?? [];
    if (def.melody) return sum + row.filter((v) => v >= 0).length;
    return sum + row.filter((v) => v === 1).length;
  }, 0);
}

// Krátké pomocníky pro zápis patternů: "x..." = buben, "0 . 3 -" = nota / pauza.
const d = (source) => {
  const clean = source.replace(/\s+/g, '');
  if (clean.length !== STEP_COUNT) throw new Error(`Bubnový pattern musí mít 16 kroků: "${source}"`);
  return [...clean].map((ch) => (ch === 'x' || ch === 'X' ? 1 : 0));
};

const m = (source) => {
  const values = source.trim().split(/\s+/).map((token) => (token === '.' || token === '-' ? -1 : Number(token)));
  if (values.length !== STEP_COUNT) throw new Error(`Melodický pattern musí mít 16 kroků: "${source}"`);
  if (values.some((v) => !Number.isInteger(v) || v < -1 || v > 7)) throw new Error(`Neplatná nota v patternu: "${source}"`);
  return values;
};

const pattern = (name, tag, bpm, swing, rows) => ({
  format: FORMAT,
  version: VERSION,
  name,
  tag,
  bpm,
  swing,
  tracks: Object.fromEntries(TRACKS.map((def) => [def.id, def.melody ? m(rows[def.id]) : d(rows[def.id])])),
});

const CLASSIC_PRESETS = [
  pattern('Neon Alley', 'deep house · 4/4', 124, 10, {
    kick: 'x... x... x... x...',
    snare: '.... x... .... x...',
    clap: '.... x... .... x...',
    hat: 'xx.x xx.x xx.x xx.x',
    ohat: '..x. ..x. ..x. ..x.',
    bass: '0 . 0 5 . 4 . 3 0 . 0 5 . 6 5 3',
    lead: '. . 5 . . . . 6 . . 5 . . 7 . 4',
  }),
  pattern('Pixelfunk', 'electro funk · break', 106, 26, {
    kick: 'x..x ..x. x.x. .x..',
    snare: '.... x... .... x..x',
    clap: '.... x... .... x...',
    hat: 'xx.x x..x xx.x xx.x',
    ohat: '..x. ..x. ..x. ..x.',
    bass: '0 . 0 5 . 4 3 . 0 . 0 5 6 5 3 4',
    lead: '7 . . 5 . . 6 . . 4 . . 7 . 5 .',
  }),
  pattern('Midnight Drive', 'synthwave · noc', 96, 8, {
    kick: 'x... ..x. x... ...x',
    snare: '.... x... .... x...',
    clap: '.... x... .... x...',
    hat: 'x.xx x..x x.xx x..x',
    ohat: '......x.......x.',
    bass: '0 . 0 . 0 . 4 . 0 . 0 . 3 . 2 .',
    lead: '5 . 6 . 7 . . 6 . 5 . . 6 . 4 .',
  }),
  pattern('Lo-fi Sníh', 'boom bap · swing', 82, 44, {
    kick: 'x... ..xx ..x. ....',
    snare: '.... x... .... x..x',
    clap: '.... .... .... x...',
    hat: 'x.x. x.xx x.x. x..x',
    ohat: '..............x.',
    bass: '0 . . . 4 . 0 . . . 3 . 4 . . .',
    lead: '. . . . . . 6 . . . . 5 . . 4 .',
  }),
  pattern('Acid Basement', 'acid techno · 303', 138, 4, {
    kick: 'x... x... x... x...',
    snare: '.... .... .... x...',
    clap: '.... x... .... x...',
    hat: 'xx.x xx.x xx.x xx.x',
    ohat: '..x. ..x. ..x. ..x.',
    bass: '0 0 5 0 1 0 5 3 0 0 5 0 2 1 0 4',
    lead: '. . . 7 . . 6 . . . . 7 . . 5 .',
  }),
  pattern('Starfall', 'hravý breakbeat', 112, 18, {
    kick: 'x... ..x. x.x. ...x',
    snare: '.... x... .... x...',
    clap: '.... x... .... x...',
    hat: 'xx.x xx.x xx.x xx.x',
    ohat: '..x. .... ..x. ....',
    bass: '0 . . 4 . . 3 . 0 . . 5 . 4 . 3',
    lead: '5 . 7 6 . 2 3 . 5 . 6 5 4 . 3 .',
  }),
  pattern('Prázdný list', 'čistý začátek', 120, 0, {
    kick: '.... .... .... ....',
    snare: '.... .... .... ....',
    clap: '.... .... .... ....',
    hat: '.... .... .... ....',
    ohat: '.... .... .... ....',
    bass: '. . . . . . . . . . . . . . . .',
    lead: '. . . . . . . . . . . . . . . .',
  }),
];

// Prvních 7 předvoleb (6 klasických + Prázdný list) drží čísla 1–7 a klávesy Digit1–Digit7.
// Za nimi následuje 200 herních předvoleb vygenerovaných skriptem scripts/generate-presets.mjs.
export const CLASSIC_COUNT = CLASSIC_PRESETS.length;
export const GAME_PRESET_COUNT = GAME_PRESETS.length;
export const PRESETS = [...CLASSIC_PRESETS, ...GAME_PRESETS];

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function chance(probability) {
  return Math.random() < probability;
}

function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Náhodný, ale hudebně rozumný pattern. Všechny noty jsou v C moll pentatonice,
 * kick a bas jdou spolu a lead má jen pár tónů, takže to nezní jako chaos.
 */
export function randomPattern({ bpm = 120, swing = 0 } = {}) {
  const tracks = Object.fromEntries(TRACKS.map((def) => [def.id, emptyTrack(def)]));
  const { kick, snare, clap, hat, ohat, bass, lead } = tracks;
  const addKick = (step) => { kick[step] = 1; };

  // 1. Kick – čtyřka, rozlámaný nebo dva a čtyři.
  const kickStyle = pick(['four', 'four', 'broken', 'broken', 'twoStep']);
  addKick(0);
  addKick(8);
  if (kickStyle === 'four') {
    addKick(4);
    addKick(12);
    if (chance(0.24)) addKick(pick([7, 10, 14, 15]));
  } else if (kickStyle === 'broken') {
    shuffled([2, 3, 5, 6, 7, 10, 11, 13, 14, 15]).slice(0, chance(0.5) ? 3 : 2).forEach(addKick);
    if (chance(0.4)) addKick(12);
  } else {
    addKick(3);
    addKick(10);
    if (chance(0.55)) addKick(6);
    if (chance(0.35)) addKick(14);
  }

  // 2. Snare a clap na dvojku a čtyřku, občas s ghost notou.
  snare[4] = 1;
  snare[12] = 1;
  if (chance(0.3)) snare[pick([7, 9, 11, 15])] = 1;
  const clapRoll = Math.random();
  if (clapRoll < 0.46) {
    clap[4] = 1;
    clap[12] = 1;
  } else if (clapRoll < 0.62) {
    clap[12] = 1;
  } else if (clapRoll < 0.76) {
    clap[pick([4, 7, 10, 12])] = 1;
  }

  // 3. Hats – čtyři charaktery, open hat se s closed hat nikdy nepřekrývá.
  const hatStyle = pick(['offbeat', 'eighths', 'busy', 'shuffle']);
  if (hatStyle === 'offbeat') {
    for (let s = 0; s < STEP_COUNT; s += 1) if (s % 4 !== 2) hat[s] = 1;
    [2, 6, 10, 14].forEach((s) => { ohat[s] = 1; });
  } else if (hatStyle === 'eighths') {
    for (let s = 0; s < STEP_COUNT; s += 2) if (chance(0.88)) hat[s] = 1;
    pick([[2, 6, 10, 14], [6, 14], [2, 10], [6], [14]]).forEach((s) => { ohat[s] = 1; hat[s] = 0; });
    [3, 7, 11, 15].forEach((s) => { if (hat[s] === 0 && chance(0.32)) hat[s] = 1; });
  } else if (hatStyle === 'busy') {
    for (let s = 0; s < STEP_COUNT; s += 1) hat[s] = chance(0.7) ? 1 : 0;
    [2, 6, 10, 14].forEach((s) => {
      if (chance(0.55)) { ohat[s] = 1; hat[s] = 0; }
    });
  } else {
    [0, 2, 4, 6, 8, 10, 12, 14].forEach((s) => { hat[s] = 1; });
    [1, 3, 5, 7, 9, 11, 13, 15].forEach((s) => { if (chance(0.26)) hat[s] = 1; });
    [6, 14].forEach((s) => { ohat[s] = 1; hat[s] = 0; });
  }

  // 4. Bass – kopíruje kick, jednoznačně ukotvený v C, občas skočí na kvintu nebo oktávu.
  bass[0] = 0;
  for (let s = 1; s < STEP_COUNT; s += 1) {
    if (kick[s]) {
      if (chance(0.72)) bass[s] = chance(0.68) ? 0 : pick([3, 4, 5]);
    } else if (chance(s % 4 === 2 ? 0.36 : 0.1)) {
      bass[s] = pick([0, 3, 4, 5, 2, 6]);
    }
  }
  if (!bass.some((v) => v > 0 && v !== -1)) {
    const anchor = !kick[6] ? 6 : 14;
    bass[anchor] = pick([3, 4, 5]);
  }
  // Pojistka: bas má vždy aspoň 4 tóny, i kdyby náhoda dalařídké kroky.
  const bassCount = () => bass.reduce((total, value) => total + (value >= 0 ? 1 : 0), 0);
  for (const step of shuffled([2, 3, 5, 6, 7, 10, 11, 12, 13, 14, 15])) {
    if (bassCount() >= 4) break;
    if (bass[step] === -1) bass[step] = pick([0, 0, 3, 4, 5, 2, 6]);
  }

  // Bas nechceme úplně hustý jako acidová linka, maximálně 12 tónů.
  const bassSteps = shuffled(bass.map((v, i) => (v >= 0 ? i : -1)).filter((i) => i > 0));
  while (bassSteps.length > 11) bass[bassSteps.pop()] = -1;

  // 5. Lead – malá melodická fráze z vysokých tónů pentatoniky.
  const leadPool = shuffled([0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]);
  const leadCount = pick([3, 4, 4, 5, 6]);
  const leadSteps = leadPool.slice(0, leadCount).sort((a, b) => a - b);
  const leadNotes = [2, 3, 4, 5, 5, 6, 7, 7];
  let lastNote = -1;
  for (const s of leadSteps) {
    let note = pick(leadNotes);
    if (note === lastNote) note = pick(leadNotes);
    lead[s] = note;
    lastNote = note;
  }
  // Pokud náhoda dala lead i na step 0, bude to znít jako úvodní tón – to je v pořádku.

  return {
    format: FORMAT,
    version: VERSION,
    name: 'Náhodný pattern',
    bpm: clamp(Math.round(bpm), BPM_MIN, BPM_MAX),
    swing: clamp(Math.round(swing), 0, SWING_MAX),
    tracks,
  };
}

/** Ověří a uklidí cizí data (JSON import, localStorage) do bezpečného patternu. */
export function sanitizePattern(raw, { nameFallback = 'Vlastní pattern' } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Soubor neobsahuje platný pattern.');
  }
  const source = raw.tracks;
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new Error('V patternu chybí seznam stop.');
  }

  const tracks = {};
  let found = 0;
  for (const def of TRACKS) {
    const row = source[def.id];
    if (!Array.isArray(row)) {
      tracks[def.id] = emptyTrack(def);
      continue;
    }
    found += 1;
    if (def.melody) {
      const maxNote = SCALE[def.id].length - 1;
      tracks[def.id] = Array.from({ length: STEP_COUNT }, (_, i) => {
        const rawValue = row[i];
        // null, prázdný řetězec ani boolean nebereme jako notu (Number(null) by jinak bylo 0 = C).
        if (rawValue === null || rawValue === '' || typeof rawValue === 'boolean') return -1;
        const value = Number(rawValue);
        return Number.isFinite(value) && value >= 0 ? Math.min(maxNote, Math.floor(value)) : -1;
      });
    } else {
      tracks[def.id] = Array.from({ length: STEP_COUNT }, (_, i) => {
        const value = row[i];
        return value === true || value === 1 || value === '1' ? 1 : 0;
      });
    }
  }
  if (found === 0) {
    throw new Error('V patternu nejsou žádné známé stopy (kick, snare, clap, hat, ohat, bass, lead).');
  }

  const bpmNumber = Number(raw.bpm);
  const swingNumber = Number(raw.swing);
  const rawName = typeof raw.name === 'string' ? raw.name.replace(/\s+/g, ' ').trim() : '';

  return {
    format: FORMAT,
    version: VERSION,
    name: (rawName || nameFallback).slice(0, 40),
    bpm: Number.isFinite(bpmNumber) ? clamp(Math.round(bpmNumber), BPM_MIN, BPM_MAX) : 120,
    swing: Number.isFinite(swingNumber) ? clamp(Math.round(swingNumber), 0, SWING_MAX) : 0,
    tracks,
  };
}

export function patternsEqual(a, b) {
  if (!a || !b) return false;
  if (a.bpm !== b.bpm || a.swing !== b.swing) return false;
  return TRACKS.every((def) => {
    const rowA = a.tracks?.[def.id];
    const rowB = b.tracks?.[def.id];
    if (!Array.isArray(rowA) || !Array.isArray(rowB)) return false;
    return rowA.length === STEP_COUNT && rowB.length === STEP_COUNT && rowA.every((v, i) => v === rowB[i]);
  });
}

export function findPresetIndex(pattern) {
  return PRESETS.findIndex((preset) => patternsEqual(pattern, preset));
}

export function slugify(text) {
  const base = String(text || 'pattern')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'pattern';
}
