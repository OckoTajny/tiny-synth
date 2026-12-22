// Deterministický generátor plánů skladeb pro Tiny Synth.
// Spuštění: `npm run songs` (po `npm run presets`).
//
// Vezme všech 200 herních předvoleb + 7 klasických položek, pro každou naplánuje
// několikačástovou skladbu dlouhou aspoň 3 minuty (viz src/arrangement.js),
// zapíše plány do src/songs-data.js a přehled délek do SONGS-LENGTHS.md.
// Výstup je vždy stejný – žádné Math.random.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRESETS, CLASSIC_COUNT } from '../src/patterns.js';
import {
  SONG_MIN_SECONDS,
  beatsCovered,
  expandSong,
  hasAnyHit,
  planSong,
  songBarCount,
  songDurationSeconds,
} from '../src/arrangement.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DATA = join(ROOT, 'src', 'songs-data.js');
const OUT_REPORT = join(ROOT, 'SONGS-LENGTHS.md');

function formatTime(seconds) {
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

const songs = [];
const rows = [];
let minSeconds = Infinity;
let minName = '';
let maxSeconds = 0;
let maxName = '';

for (let index = 0; index < PRESETS.length; index += 1) {
  const preset = PRESETS[index];
  const isClassic = index < CLASSIC_COUNT;
  const arrangement = planSong(preset, `${isClassic ? 'classic' : 'game'}:${preset.name}`);
  const bars = songBarCount(arrangement);
  const seconds = songDurationSeconds(preset, arrangement);
  const genreLabel = isClassic ? 'Klasická' : preset.genreLabel;

  if (seconds < SONG_MIN_SECONDS) {
    throw new Error(`${preset.name}: skladba je kratší než ${SONG_MIN_SECONDS} s (${seconds.toFixed(2)} s).`);
  }

  // Kontrola, že skladba opravdu hraje celou dobu (prázdný pattern je ticho záměrně).
  const expanded = expandSong(preset, arrangement);
  const musical = hasAnyHit(expanded.bars[0].tracks) || expanded.bars.some((bar) => hasAnyHit(bar.tracks));
  if (musical) {
    expanded.bars.forEach((bar, barIndex) => {
      if (!hasAnyHit(bar.tracks)) throw new Error(`${preset.name}: takt ${barIndex + 1} je prázdný.`);
      if (!beatsCovered(bar.tracks)) throw new Error(`${preset.name}: takt ${barIndex + 1} (${bar.op}) nemá zvuk v každé době.`);
    });
  }

  if (!isClassic) {
    if (seconds < minSeconds) {
      minSeconds = seconds;
      minName = preset.name;
    }
    if (seconds > maxSeconds) {
      maxSeconds = seconds;
      maxName = preset.name;
    }
  }

  songs.push({ name: preset.name, bpm: preset.bpm, sections: arrangement.sections });
  rows.push({ index: index + 1, name: preset.name, genreLabel, bpm: preset.bpm, bars, seconds, silent: !musical });
}

// Kontroly proti duplicitám.
if (new Set(songs.map((song) => song.name.toLowerCase())).size !== songs.length) {
  throw new Error('Sklady nemají unikátní názvy.');
}
if (new Set(songs.map((song) => JSON.stringify(song.sections))).size !== songs.length) {
  throw new Error('Dva patterny mají stejný plán skladby.');
}

/* ------------------------------------------------------------------ */
/*  Zápis src/songs-data.js                                            */
/* ------------------------------------------------------------------ */

const lines = [];
lines.push('// Vygenerováno skriptem scripts/generate-songs.mjs (`npm run songs`).');
lines.push('// Needitovat ručně – plány skladeb se počítají z předvoleb v src/presets-game.js');
lines.push('// a ze šablon v src/arrangement.js. Pole SONGS je seřazené stejně jako PRESETS');
lines.push('// (nejdřív klasické položky, pak 200 herních předvoleb).');
lines.push('');
lines.push('export const SONGS = [');
for (const song of songs) {
  lines.push('  {');
  lines.push(`    name: ${JSON.stringify(song.name)},`);
  lines.push(`    bpm: ${song.bpm},`);
  lines.push('    sections: [');
  for (const section of song.sections) {
    lines.push(
      `      { id: '${section.id}', label: ${JSON.stringify(section.label)}, repeat: ${section.repeat}, bars: [${section.bars.map((op) => `'${op}'`).join(', ')}] },`,
    );
  }
  lines.push('    ],');
  lines.push('  },');
}
lines.push('];');
lines.push('');
writeFileSync(OUT_DATA, lines.join('\n'), 'utf8');

/* ------------------------------------------------------------------ */
/*  Zápis SONGS-LENGTHS.md                                             */
/* ------------------------------------------------------------------ */

const gameRows = rows.filter((row) => row.index > CLASSIC_COUNT);
const report = [];
report.push('# Přehled délek skladeb Tiny Synth');
report.push('');
report.push('Vygenerováno skriptem `scripts/generate-songs.mjs` (`npm run songs`). Kontrolu délek a pokrytí taktů dělá `npm run check:songs` (`scripts/check-lengths.mjs`).');
report.push('');
report.push(`- Celkem skladeb: **${rows.length}** (7 klasických položek + 200 herních předvoleb).`);
report.push(`- Minimální délka: **${formatTime(SONG_MIN_SECONDS)}** (${SONG_MIN_SECONDS} s) při BPM dané předvolby.`);
report.push(`- Herní předvolby: nejkratší **${minName}** ${formatTime(minSeconds)} (${minSeconds.toFixed(1)} s), nejdelší **${maxName}** ${formatTime(maxSeconds)} (${maxSeconds.toFixed(1)} s).`);
report.push(`- Průměrná délka herních předvoleb: **${formatTime(gameRows.reduce((sum, row) => sum + row.seconds, 0) / gameRows.length)}**.`);
report.push('- Skladba hraje od prvního do posledního taktu – v každé době (čtvrtce) každého taktu zní aspoň jeden nástroj. `Prázdný list` je ticho záměrně.');
report.push('');
report.push('| # | Název | Žánr | BPM | Taktů | Délka |');
report.push('| ---: | --- | --- | ---: | ---: | ---: |');
for (const row of rows) {
  report.push(
    `| ${row.index} | ${row.name} | ${row.genreLabel} | ${row.bpm} | ${row.bars} | ${formatTime(row.seconds)}${row.silent ? ' (ticho)' : ''} |`,
  );
}
report.push('');
writeFileSync(OUT_REPORT, report.join('\n'), 'utf8');

console.log(`Zapsáno ${songs.length} plánů skladeb do src/songs-data.js`);
console.log(`Herní předvolby: nejkratší ${minName} ${minSeconds.toFixed(1)} s, nejdelší ${maxName} ${maxSeconds.toFixed(1)} s`);
console.log(`Přehled délek: SONGS-LENGTHS.md (${rows.length} řádků)`);
