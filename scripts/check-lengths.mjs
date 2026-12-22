// Automatická kontrola délek a průběhu všech skladeb Tiny Synth.
// Spuštění: `npm run check:songs`. Při chybě skončí nenulovým kódem.
//
// Kontroluje pro všech 200 herních předvoleb i 7 klasických položek:
//  - v src/songs-data.js existuje plán skladby a sedí na předvolbu,
//  - délka při BPM předvolby je aspoň 180 s (3:00),
//  - každý takt je vyplněný a v každé době (čtvrtce) zní aspoň jeden nástroj,
//  - poslední část je Outro a názvy skladeb jsou unikátní.

import { PRESETS, CLASSIC_COUNT } from '../src/patterns.js';
import { SONGS } from '../src/songs-data.js';
import {
  SONG_MIN_SECONDS,
  beatsCovered,
  expandSong,
  hasAnyHit,
  songBarCount,
  songDurationSeconds,
} from '../src/arrangement.js';

const errors = [];
const fail = (message) => errors.push(message);

function formatTime(seconds) {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

if (!Array.isArray(SONGS)) fail('songs-data.js neexportuje pole SONGS.');
if (SONGS.length !== PRESETS.length) fail(`Počet skladeb (${SONGS.length}) nesedí na počet předvoleb (${PRESETS.length}).`);

const seenNames = new Map();
const stats = { checked: 0, minSeconds: Infinity, minName: '', maxSeconds: 0, maxName: '', gameMin: Infinity, gameMinName: '' };

for (let index = 0; index < PRESETS.length; index += 1) {
  const preset = PRESETS[index];
  const song = SONGS[index];
  const isClassic = index < CLASSIC_COUNT;
  const label = `${String(index + 1).padStart(3, '0')} ${preset.name}`;

  if (!song) {
    fail(`${label}: chybí plán skladby.`);
    continue;
  }
  if (song.name !== preset.name) fail(`${label}: plán skladby patří k „${song.name}“ (nesedí pořadí).`);
  if (seenNames.has(song.name.toLowerCase())) fail(`${label}: duplicitní název skladby.`);
  seenNames.set(song.name.toLowerCase(), index);

  if (!Array.isArray(song.sections) || song.sections.length < 6) {
    fail(`${label}: skladba nemá dost částí.`);
    continue;
  }
  if (song.sections[song.sections.length - 1].id !== 'outro') fail(`${label}: skladba nekončí částí Outro.`);

  for (const section of song.sections) {
    if (!Number.isInteger(section.repeat) || section.repeat < 1) fail(`${label}/${section.id}: neplatný počet opakování.`);
    if (!Array.isArray(section.bars) || section.bars.length === 0) fail(`${label}/${section.id}: část nemá žádné takty.`);
  }

  const bars = songBarCount(song);
  const seconds = songDurationSeconds(preset, song);
  if (!(seconds >= SONG_MIN_SECONDS)) {
    fail(`${label}: skladba má ${seconds.toFixed(2)} s při ${preset.bpm} BPM – musí mít aspoň ${SONG_MIN_SECONDS} s.`);
  }
  if (bars !== Math.round(seconds / (240 / preset.bpm))) fail(`${label}: nesedí počet taktů (${bars}) a délka (${seconds.toFixed(2)} s).`);

  const { bars: expanded, totalSteps } = expandSong(preset, song);
  if (totalSteps !== bars * 16) fail(`${label}: rozvinutá skladba nemá ${bars * 16} kroků.`);

  const musical = expanded.some((bar) => hasAnyHit(bar.tracks));
  if (musical) {
    expanded.forEach((bar, barIndex) => {
      if (!hasAnyHit(bar.tracks)) fail(`${label}: takt ${barIndex + 1} je prázdný.`);
      else if (!beatsCovered(bar.tracks)) fail(`${label}: takt ${barIndex + 1} (${bar.op}) nemá zvuk v každé době.`);
    });
  } else if (preset.name !== 'Prázdný list') {
    fail(`${label}: skladba je celá tichá.`);
  }

  stats.checked += 1;
  if (seconds < stats.minSeconds) {
    stats.minSeconds = seconds;
    stats.minName = preset.name;
  }
  if (seconds > stats.maxSeconds) {
    stats.maxSeconds = seconds;
    stats.maxName = preset.name;
  }
  if (!isClassic && seconds < stats.gameMin) {
    stats.gameMin = seconds;
    stats.gameMinName = preset.name;
  }
}

if (errors.length) {
  console.error(`Kontrola skladeb NEPROŠLA (${errors.length} chyb):`);
  for (const error of errors.slice(0, 40)) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`Kontrola skladeb prošla: ${stats.checked} skladeb (${CLASSIC_COUNT} klasických + ${PRESETS.length - CLASSIC_COUNT} herních).`);
console.log(`Všechny skladby mají při svém BPM aspoň ${formatTime(SONG_MIN_SECONDS)} (${SONG_MIN_SECONDS} s) a hrají v každé době.`);
console.log(`Nejdelší: ${stats.maxName} ${formatTime(stats.maxSeconds)} · nejkratší herní: ${stats.gameMinName} ${formatTime(stats.gameMin)} · nejkratší celkově: ${stats.minName} ${formatTime(stats.minSeconds)}`);
