// Aranžování skladeb Tiny Synth.
//
// Z 16krokového patternu skládá několikačástovou skladbu (Intro, A, A′, B, Break, …),
// která při daném BPM trvá vždy aspoň 3 minuty. Jednotlivé takty skladby jsou
// variace základního patternu: jiné bicí, vynechaný bas, arpeggio, přechodový fill…
//
// Stejný kód používá generátor skladeb (scripts/generate-songs.mjs), validace
// (scripts/check-lengths.mjs) i přehrávač v prohlížeči. Všechno je čistě
// deterministické – žádné Math.random.

export const SONG_VERSION = 1;
export const SONG_MIN_SECONDS = 180;
export const STEPS_PER_BAR = 16;
const BEATS_PER_BAR = 4;

export const TRACK_IDS = ['kick', 'snare', 'clap', 'hat', 'ohat', 'bass', 'lead'];
const MELODIC = new Set(['bass', 'lead']);

/* ------------------------------------------------------------------ */
/*  Časování                                                           */
/* ------------------------------------------------------------------ */

/** Délka jednoho 16. kroku v sekundách (stejný vzorec jako v audio.js). */
export function songStepSeconds(bpm) {
  return 60 / (Math.max(1, Number(bpm) || 120) * 4);
}

/** Délka jednoho taktu (16 kroků) v sekundách. */
export function barSeconds(bpm) {
  return STEPS_PER_BAR * songStepSeconds(bpm);
}

/* ------------------------------------------------------------------ */
/*  Pseudonáhodnost (mulberry32) – stejná jako v generate-presets.mjs  */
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

function pickDifferent(rng, list, previous, fallbackList = list) {
  for (let i = 0; i < 10; i += 1) {
    const value = pick(rng, list);
    if (value !== previous) return value;
  }
  return fallbackList.find((value) => value !== previous) ?? fallbackList[0];
}

/* ------------------------------------------------------------------ */
/*  Pomocníci nad stopami                                              */
/* ------------------------------------------------------------------ */

const range = (count) => Array.from({ length: count }, (_, i) => i);

function clampNote(value) {
  return Math.max(0, Math.min(7, value));
}

function drumRow(steps = []) {
  const row = Array(STEPS_PER_BAR).fill(0);
  for (const step of steps) row[step] = 1;
  return row;
}

function melodyRow(hits = []) {
  const row = Array(STEPS_PER_BAR).fill(-1);
  for (const [step, note] of hits) row[step] = clampNote(note);
  return row;
}

function cloneTracks(pattern) {
  const out = {};
  for (const id of TRACK_IDS) {
    const source = Array.isArray(pattern?.tracks?.[id]) ? pattern.tracks[id] : [];
    const row = Array(STEPS_PER_BAR).fill(MELODIC.has(id) ? -1 : 0);
    for (let i = 0; i < STEPS_PER_BAR; i += 1) {
      const value = Number(source[i]);
      if (MELODIC.has(id)) row[i] = Number.isFinite(value) && value >= 0 ? clampNote(Math.floor(value)) : -1;
      else row[i] = value === 1 ? 1 : 0;
    }
    out[id] = row;
  }
  return out;
}

/** Je v trackách aspoň jeden tón / úder? */
export function hasAnyHit(tracks) {
  for (const id of TRACK_IDS) {
    const row = tracks[id];
    if (!row) continue;
    if (MELODIC.has(id) ? row.some((v) => v >= 0) : row.some((v) => v === 1)) return true;
  }
  return false;
}

/** Hraje v každé době (každé čtvrťové době = 4 kroky) aspoň jeden nástroj? */
export function beatsCovered(tracks) {
  for (let beat = 0; beat < BEATS_PER_BAR; beat += 1) {
    let hit = false;
    for (let step = beat * 4; step < beat * 4 + 4 && !hit; step += 1) {
      for (const id of TRACK_IDS) {
        const value = tracks[id]?.[step];
        if (MELODIC.has(id) ? value >= 0 : value === 1) {
          hit = true;
          break;
        }
      }
    }
    if (!hit) return false;
  }
  return true;
}

/** Pojistka: když variace nechá nějakou dobu prázdnou, doklepne ji zavřeným činelem. */
function fillEmptyBeats(tracks) {
  if (!hasAnyHit(tracks)) return tracks;
  for (let beat = 0; beat < BEATS_PER_BAR; beat += 1) {
    let hit = false;
    for (let step = beat * 4; step < beat * 4 + 4 && !hit; step += 1) {
      for (const id of TRACK_IDS) {
        const value = tracks[id][step];
        if (MELODIC.has(id) ? value >= 0 : value === 1) {
          hit = true;
          break;
        }
      }
    }
    if (!hit) {
      tracks.hat[beat * 4 + 2] = 1;
      tracks.ohat[beat * 4 + 2] = 0;
    }
  }
  return tracks;
}

function transpose(row, delta) {
  return row.map((value) => (value >= 0 ? clampNote(value + delta) : -1));
}

function firstBass(tracks) {
  return tracks.bass.find((value) => value >= 0) ?? 0;
}

/* ------------------------------------------------------------------ */
/*  Variace jednoho taktu                                              */
/* ------------------------------------------------------------------ */

// Arpeggio v C moll pentatonice (indexy 0–7 = C, Eb, F, G, Bb, C, Eb, G).
const ARP16_NOTES = [0, 2, 4, 5, 7, 5, 4, 2, 0, 2, 4, 7, 5, 4, 2, 0];
const ARP8_STEPS = [0, 2, 4, 6, 8, 10, 12, 14];
const ARP8_NOTES = [0, 4, 2, 5, 7, 5, 4, 2];
const PULSE_BASS = [0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 2, 0, 0, 3, 2, 0];

function makeArp(steps, notes) {
  const row = Array(STEPS_PER_BAR).fill(-1);
  steps.forEach((step, i) => {
    row[step] = notes[i % notes.length];
  });
  return row;
}

/**
 * Seznam variací taktu. Každá variace je hudebně ukotvená: drží tóninu,
 * rytmus a roli stop, jen mění energii, obsazení nebo melodický obrys.
 */
export const BAR_OPS = [
  'base', // základní pattern
  'soft', // klidné bicí (kopák na 1 a 3, osminové činely), řídký bas
  'break', // odlehčený break: kopák, offbeat open hat, dlouhý bas, tichá melodie
  'arpbreak', // break s osminovým arpeggiem
  'arp', // plná energie s šestnáctinovým arpeggiem a čtyřkou na kopáku
  'arp8', // poloviční arpeggio s virblem na 2 a 4
  'groove', // bicí + bas bez melodie
  'drums', // jen bicí (intro)
  'pulse', // čtyřka na kopáku, šestnáctinový bas, bez melodie
  'leadup', // melodie o dva stupně výš
  'leaddown', // melodie o dva stupně níž
  'bassup', // bas o dva stupně výš
  'lift', // přidá tleskot, open hat a šestnáctinové činely
  'drive', // plný drive: čtyřka, tleskot, šestnáctinové činely, hustší bas
  'fill', // přechodový takt s virblovým během na konci
  'outro', // zklidnění: kopák na 1 a 3, čtvrtinové činely, dlouhý bas
];

/**
 * Vytvoří jeden takt skladby: zkopíruje základní pattern a použije na něj
 * zvolenou variaci. Prázdný pattern (Prázdný list) zůstane prázdný.
 */
export function applyBarOp(pattern, op) {
  let tracks = cloneTracks(pattern);
  if (!hasAnyHit(tracks)) return tracks;

  const base = tracks;
  const root = firstBass(base);
  let { kick, snare, clap, hat, ohat, bass, lead } = base;

  switch (op) {
    case 'soft':
      kick = drumRow([0, 8]);
      snare = drumRow();
      clap = drumRow();
      hat = drumRow([0, 2, 4, 6, 8, 10, 12, 14]);
      ohat = drumRow();
      bass = melodyRow([[0, root], [8, root]]);
      lead = base.lead.slice();
      break;

    case 'break':
      kick = drumRow([0, 8]);
      snare = drumRow();
      clap = drumRow();
      hat = drumRow();
      ohat = drumRow([2, 6, 10, 14]);
      bass = melodyRow([[0, root], [8, root]]);
      lead = transpose(base.lead, -1);
      break;

    case 'arpbreak':
      kick = drumRow([0, 8]);
      snare = drumRow();
      clap = drumRow();
      hat = drumRow();
      ohat = drumRow([2, 6, 10, 14]);
      bass = melodyRow([[0, root], [8, root]]);
      lead = makeArp(ARP8_STEPS, ARP8_NOTES);
      break;

    case 'arp':
      kick = drumRow([0, 4, 8, 12]);
      snare = drumRow([4, 12]);
      clap = drumRow();
      hat = drumRow([0, 2, 4, 6, 8, 10, 12, 14]);
      ohat = drumRow();
      bass = melodyRow([
        [0, root],
        [4, Math.min(7, root + 2)],
        [8, root],
        [12, Math.min(7, root + 3)],
      ]);
      lead = makeArp(range(STEPS_PER_BAR), ARP16_NOTES);
      break;

    case 'arp8':
      kick = drumRow([0, 8]);
      snare = drumRow([4, 12]);
      clap = drumRow();
      hat = drumRow();
      ohat = drumRow([2, 6, 10, 14]);
      bass = melodyRow([[0, root], [8, root]]);
      lead = makeArp(ARP8_STEPS, ARP8_NOTES);
      break;

    case 'groove':
      kick = base.kick.slice();
      snare = base.snare.slice();
      clap = drumRow();
      hat = base.hat.slice();
      ohat = drumRow();
      bass = base.bass.slice();
      lead = melodyRow();
      break;

    case 'drums':
      bass = melodyRow();
      lead = melodyRow();
      break;

    case 'pulse':
      kick = drumRow([0, 4, 8, 12]);
      snare = drumRow([4, 12]);
      clap = drumRow();
      hat = drumRow(range(STEPS_PER_BAR));
      ohat = drumRow();
      bass = melodyRow(PULSE_BASS.map((offset, step) => [step, Math.min(7, root + offset)]));
      lead = melodyRow();
      break;

    case 'leadup':
      lead = transpose(base.lead, 2);
      break;

    case 'leaddown':
      lead = transpose(base.lead, -2);
      break;

    case 'bassup':
      bass = transpose(base.bass, 2);
      break;

    case 'lift':
      clap = drumRow([4, 12]);
      ohat = drumRow([2, 6, 10, 14]);
      hat = drumRow(range(STEPS_PER_BAR).filter((step) => ![2, 6, 10, 14].includes(step)));
      lead = transpose(base.lead, 1);
      break;

    case 'drive': {
      kick = drumRow([0, 4, 8, 12]);
      snare = drumRow([4, 12]);
      clap = drumRow([4, 12]);
      ohat = drumRow([6, 14]);
      hat = drumRow(range(STEPS_PER_BAR).filter((step) => step !== 6 && step !== 14));
      bass = base.bass.slice();
      if (bass.filter((value) => value >= 0).length < 8) {
        for (const step of [0, 4, 8, 12]) {
          if (bass[step] < 0) bass[step] = root;
        }
        for (const step of [6, 14]) {
          if (bass[step] < 0) bass[step] = Math.min(7, root + 2);
        }
      }
      lead = base.lead.slice();
      break;
    }

    case 'fill': {
      // Přechod: virblový běh na poslední době, kopák na 12 ustoupí.
      snare = base.snare.slice();
      for (const step of [12, 13, 14, 15]) snare[step] = 1;
      kick = base.kick.slice();
      kick[12] = 0;
      bass = base.bass.slice();
      lead = base.lead.slice();
      break;
    }

    case 'outro':
      kick = drumRow([0, 8]);
      snare = drumRow();
      clap = drumRow();
      hat = drumRow([0, 4, 8, 12]);
      ohat = drumRow();
      bass = melodyRow([[0, root], [8, root]]);
      lead = transpose(base.lead, -1);
      break;

    case 'base':
    default:
      break;
  }

  tracks = fillEmptyBeats({ kick, snare, clap, hat, ohat, bass, lead });
  return tracks;
}

/* ------------------------------------------------------------------ */
/*  Plán skladby                                                       */
/* ------------------------------------------------------------------ */

// Pořadí částí skladby, jejich délka v taktech a zásoba variací.
const PHASES = [
  {
    id: 'intro',
    label: 'Intro',
    len: 2,
    first: ['soft', 'arpbreak', 'groove', 'break'],
    pool: ['soft', 'arpbreak', 'drums', 'break', 'groove'],
  },
  {
    id: 'a',
    label: 'A',
    len: 8,
    first: ['base'],
    pool: ['base', 'base', 'leadup', 'leaddown', 'bassup', 'groove', 'fill'],
  },
  {
    id: 'a2',
    label: 'A′',
    len: 8,
    first: ['base'],
    pool: ['base', 'base', 'leadup', 'bassup', 'lift', 'leaddown', 'fill'],
  },
  {
    id: 'b',
    label: 'B',
    len: 8,
    first: ['arp', 'arp8', 'pulse'],
    pool: ['arp', 'arp8', 'pulse', 'groove', 'lift', 'base', 'leadup'],
  },
  {
    id: 'break',
    label: 'Break',
    len: 4,
    first: ['break', 'arpbreak'],
    pool: ['break', 'arpbreak', 'soft', 'arp8'],
    last: ['fill'],
  },
  {
    id: 'a3',
    label: 'A″',
    len: 8,
    first: ['base'],
    pool: ['base', 'lift', 'leadup', 'bassup', 'drive', 'fill', 'base'],
  },
  {
    id: 'b2',
    label: 'B′',
    len: 8,
    first: ['arp', 'pulse'],
    pool: ['arp', 'arp8', 'pulse', 'drive', 'lift', 'bassup', 'leadup', 'fill'],
  },
  {
    id: 'outro',
    label: 'Outro',
    len: 2,
    first: ['soft', 'outro', 'break', 'arpbreak'],
    pool: ['soft', 'outro', 'break', 'arpbreak'],
    last: ['outro', 'soft', 'break'],
  },
];

// Které části se prodlužují (přidáním celého jejich cyklu), aby skladba vydržela 3+ minuty.
const REPEAT_ORDER = ['a', 'a2', 'b', 'a3', 'b2'];

/**
 * Naplánuje skladbu pro pattern. Stejný pattern + stejný klíč = vždy stejná skladba.
 * Počet opakování částí se dopočítá tak, aby délka při BPM patternu byla aspoň 180 s.
 */
export function planSong(pattern, seedKey = pattern?.name || 'pattern') {
  const bpm = Math.max(1, Number(pattern?.bpm) || 120);
  const rng = mulberry32(hashString(`${seedKey}|${bpm}|${JSON.stringify(pattern?.tracks ?? {})}`));

  const sections = PHASES.map((phase) => {
    const bars = [];
    let previous = null;
    for (let i = 0; i < phase.len; i += 1) {
      let op;
      if (i === 0 && phase.first) op = pick(rng, phase.first);
      else if (i === phase.len - 1 && phase.last) op = pickDifferent(rng, phase.last, previous, phase.pool);
      else op = pickDifferent(rng, phase.pool, previous);
      if (op === previous) op = phase.pool.find((candidate) => candidate !== previous) ?? op;
      bars.push(op);
      previous = op;
    }
    return { id: phase.id, label: phase.label, repeat: 1, bars };
  });

  const targetBars = Math.ceil((SONG_MIN_SECONDS + 0.05) / barSeconds(bpm));
  let totalBars = sections.reduce((sum, section) => sum + section.bars.length, 0);
  for (let i = 0; totalBars < targetBars; i += 1) {
    const section = sections.find((item) => item.id === REPEAT_ORDER[i % REPEAT_ORDER.length]);
    section.repeat += 1;
    totalBars += section.bars.length;
  }

  return { version: SONG_VERSION, name: pattern?.name ?? '', bpm, sections };
}

/** Počet taktů skladby podle plánu. */
export function songBarCount(arrangement) {
  return arrangement.sections.reduce((sum, section) => sum + section.bars.length * section.repeat, 0);
}

/** Délka skladby v sekundách při daném BPM. */
export function songDurationSeconds(pattern, arrangement) {
  return songBarCount(arrangement) * barSeconds(pattern.bpm);
}

/**
 * Rozvine plán na konkrétní takty (každý s hotovými trackami a názvem části).
 * Vrací { bars, totalBars, totalSteps }.
 */
export function expandSong(pattern, arrangement) {
  const bars = [];
  for (const section of arrangement.sections) {
    for (let repeat = 0; repeat < section.repeat; repeat += 1) {
      for (const op of section.bars) {
        bars.push({
          sectionId: section.id,
          sectionLabel: section.label,
          op,
          tracks: applyBarOp(pattern, op),
        });
      }
    }
  }
  return { bars, totalBars: bars.length, totalSteps: bars.length * STEPS_PER_BAR };
}
