// Tiny Synth – řídící logika aplikace: stav, vykreslení mřížky, transport,
// ukládání, import/export a drobné interakce.

import './styles.css';
import {
  BPM_MAX,
  BPM_MIN,
  CLASSIC_COUNT,
  DEFAULT_VOLUME,
  GAME_GENRES,
  PRESETS,
  SCALE,
  STEP_COUNT,
  SWING_MAX,
  TRACKS,
  TRACK_BY_ID,
  clamp,
  countActive,
  findPresetIndex,
  formatNote,
  randomPattern,
  sanitizePattern,
  slugify,
} from './patterns.js';
import {
  createMixGraph,
  isStepHit,
  isTrackAudible,
  renderPatternToWav,
  renderSongToWav,
  scheduleStep,
  stepSeconds,
  swingOffset,
  triggerInstrument,
} from './audio.js';
import { barSeconds, expandSong, planSong } from './arrangement.js';
import { SONGS } from './songs-data.js';
import { registerServiceWorker, setupInstallPrompt } from './pwa.js';

/* ------------------------------------------------------------------ */
/*  Konstanty a DOM                                                    */
/* ------------------------------------------------------------------ */

const STORAGE_DRAFT = 'tiny-synth:draft:v1';
const STORAGE_BANK = 'tiny-synth:bank:v1';
const MAX_BANK_ITEMS = 60;
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD = 0.12;
const ROOT_ROWS = new Set([0, 3, 5, 7]); // C a G v každé oktávě – orientační řádky v piano rollu
const PRESET_NUMBERS = /^Digit([1-7])$/;

const $ = (selector, root = document) => root.querySelector(selector);

const dom = {
  presetTabs: $('#presetTabs'),
  nowName: $('#nowName'),
  railNow: $('.rail-now'),
  stepHeads: $('#stepHeads'),
  trackRows: $('#trackRows'),
  btnPlay: $('#btnPlay'),
  btnStop: $('#btnStop'),
  transportLabel: $('#transportLabel'),
  stepReadout: $('#stepReadout'),
  bpmInput: $('#bpmInput'),
  bpmRange: $('#bpmRange'),
  bpmDown: $('#bpmDown'),
  bpmUp: $('#bpmUp'),
  swingRange: $('#swingRange'),
  swingOut: $('#swingOut'),
  volumeRange: $('#volumeRange'),
  volumeOut: $('#volumeOut'),
  scopeCanvas: $('#scope'),
  scopeLabel: $('#scopeLabel'),
  btnRandom: $('#btnRandom'),
  btnSave: $('#btnSave'),
  btnLoad: $('#btnLoad'),
  btnExportJson: $('#btnExportJson'),
  btnImportJson: $('#btnImportJson'),
  btnWav: $('#btnWav'),
  wavLabel: $('#wavLabel'),
  fileImport: $('#fileImport'),
  bankDialog: $('#bankDialog'),
  bankClose: $('#bankClose'),
  bankStatus: $('#bankStatus'),
  saveForm: $('#saveForm'),
  saveName: $('#saveName'),
  bankList: $('#bankList'),
  bankCount: $('#bankCount'),
  bankEmpty: $('#bankEmpty'),
  nowGenre: $('#nowGenre'),
  btnLibrary: $('#btnLibrary'),
  libraryBadge: $('#libraryBadge'),
  libraryDialog: $('#libraryDialog'),
  libraryClose: $('#libraryClose'),
  librarySearch: $('#librarySearch'),
  libraryRandom: $('#libraryRandom'),
  libraryGenres: $('#libraryGenres'),
  libraryCount: $('#libraryCount'),
  libraryNow: $('#libraryNow'),
  libraryPlay: $('#libraryPlay'),
  libraryList: $('#libraryList'),
  libraryEmpty: $('#libraryEmpty'),
  toast: $('#toast'),
  modeSong: $('#modeSong'),
  modeLoop: $('#modeLoop'),
  sectionBadge: $('#sectionBadge'),
  songPart: $('#songPart'),
  songTime: $('#songTime'),
  songProgress: $('#songProgress'),
  songProgressBar: $('#songProgressBar'),
  wavDialog: $('#wavDialog'),
  wavClose: $('#wavClose'),
  wavLoop: $('#wavLoop'),
  wavSong: $('#wavSong'),
  wavLoopInfo: $('#wavLoopInfo'),
  wavSongInfo: $('#wavSongInfo'),
  wavStatus: $('#wavStatus'),
  btnInstall: $('#btnInstall'),
};

/* ------------------------------------------------------------------ */
/*  Stav                                                               */
/* ------------------------------------------------------------------ */

const state = {
  pattern: null,
  volume: DEFAULT_VOLUME,
  mute: new Set(),
  solo: new Set(),
  activePreset: 0,
  bank: [],
};

// Knihovna herních předvoleb (filtr zůstává jen v paměti, dokud je dialog otevřený).
const library = { genre: 'all', query: '' };
const GENRE_BY_ID = Object.fromEntries(GAME_GENRES.map((genre) => [genre.id, genre]));

// Živé přehrávání
const live = {
  playing: false,
  mode: 'song', // 'song' = celá aranžovaná skladba, 'loop' = 16kroková smyčka
  graph: null,
  timer: null,
  raf: 0,
  nextStepTime: 0,
  nextStep: 0, // pořadové číslo kroku v rámci aktuálního cyklu (0..15, nebo 0..totalSteps-1)
  queue: [],
  uiStep: -1,
  song: null, // { arrangement, bars, totalBars, totalSteps }
  progressWidth: '',
  sectionKey: '',
  timeText: '',
  mediaTick: 0,
};

// Lazy Web Audio: vytvoří se až při první interakci (prohlížeče blokují zvuk před gestem).
let audio = null; // { ctx, previewGraph }

// Vykreslené DOM odkazy
const cellsByStep = Array.from({ length: STEP_COUNT }, () => []);
const stepNums = [];
const rowEls = {};
let playheadStep = null;
let dragPaint = null;
let wavBusy = false;
let toastTimer = 0;

// Plátno osciloskopu
const scopeView = { g: null, w: 0, h: 0, dpr: 1, data: null };

/* ------------------------------------------------------------------ */
/*  Obecné pomocníky                                                   */
/* ------------------------------------------------------------------ */

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function patternSnapshot(pattern = state.pattern) {
  return sanitizePattern(pattern, { nameFallback: pattern.name || 'Vlastní pattern' });
}

function setRangeFill(input, percent) {
  input.style.setProperty('--fill', `${clamp(percent, 0, 100).toFixed(2)}%`);
}

/* ------------------------------------------------------------------ */
/*  Toast a stavový řádek v dialogu                                    */
/* ------------------------------------------------------------------ */

function showToast(message, tone = 'info') {
  dom.toast.textContent = message;
  dom.toast.classList.remove('is-error', 'is-ok');
  if (tone === 'error') dom.toast.classList.add('is-error');
  if (tone === 'ok') dom.toast.classList.add('is-ok');
  dom.toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), tone === 'error' ? 4200 : 2600);
}

function setBankStatus(message, isError = false) {
  dom.bankStatus.textContent = message;
  dom.bankStatus.classList.toggle('is-error', isError);
}

/** Hláška, která respektuje otevřený modální dialog (toast je pod ním). */
function notify(message, tone = 'ok') {
  if (dom.bankDialog.open) {
    setBankStatus(message, tone === 'error');
    return;
  }
  showToast(message, tone);
}

/* ------------------------------------------------------------------ */
/*  Načtení počátečního stavu (draft + banka)                          */
/* ------------------------------------------------------------------ */

function loadBankEntries() {
  const raw = readJson(STORAGE_BANK, []);
  if (!Array.isArray(raw)) return [];
  const items = [];
  const seenIds = new Set();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    try {
      const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.replace(/\s+/g, ' ').trim().slice(0, 40) : 'Uložený pattern';
      const source = entry.pattern && typeof entry.pattern === 'object' ? entry.pattern : entry;
      const clean = sanitizePattern(source, { nameFallback: name });
      clean.name = name;
      let id = typeof entry.id === 'string' && entry.id ? entry.id : makeId();
      while (seenIds.has(id)) id = makeId();
      seenIds.add(id);
      items.push({ id, name, savedAt: typeof entry.savedAt === 'string' ? entry.savedAt : '', pattern: clean });
    } catch {
      // Poškozenou položku v bance přeskočíme, ostatní necháme být.
    }
  }
  return items.slice(0, MAX_BANK_ITEMS);
}

function initState() {
  state.bank = loadBankEntries();

  let pattern = null;
  let activePreset = 0;
  let volume = DEFAULT_VOLUME;
  let mute = [];
  let solo = [];

  const draft = readJson(STORAGE_DRAFT, null);
  if (draft && typeof draft === 'object' && draft.pattern) {
    try {
      pattern = sanitizePattern(draft.pattern, { nameFallback: 'Vlastní pattern' });
      const presetIndex = findPresetIndex(pattern);
      // -1 znamená ruční pattern – v UI ho musí zastupovat null, ne -1 (to by ukázalo „PŘEDVOLBA 00“).
      activePreset = presetIndex >= 0 ? presetIndex : null;
      if (activePreset !== null) pattern.name = PRESETS[activePreset].name;

      const draftVolume = Number(draft.volume);
      volume = Number.isFinite(draftVolume) ? clamp(draftVolume, 0, 1) : DEFAULT_VOLUME;
      if (Array.isArray(draft.mute)) mute = draft.mute.filter((id) => Boolean(TRACK_BY_ID[id]));
      if (Array.isArray(draft.solo)) solo = draft.solo.filter((id) => Boolean(TRACK_BY_ID[id]));
    } catch {
      pattern = null;
    }
  }

  if (!pattern) {
    pattern = sanitizePattern(PRESETS[0], { nameFallback: PRESETS[0].name });
    activePreset = 0;
  }

  state.pattern = pattern;
  state.volume = volume;
  state.activePreset = activePreset;
  state.mute = new Set(mute);
  state.solo = new Set(solo);
}

function saveDraft() {
  const ok = writeJson(STORAGE_DRAFT, {
    pattern: patternSnapshot(),
    volume: state.volume,
    mute: [...state.mute],
    solo: [...state.solo],
  });
  if (!ok) {
    showToast('Prohlížeč teď nechce ukládat data. Zkontroluj privátní režim nebo volné místo v úložišti.', 'error');
  }
}

/* ------------------------------------------------------------------ */
/*  Skladba: plán, průběh, čas a Media Session                         */
/* ------------------------------------------------------------------ */

function currentSongPlan() {
  // Předvolba má plán uložený v songs-data.js; upravený / náhodný pattern si ho spočítá stejně deterministicky.
  if (state.activePreset !== null && SONGS[state.activePreset]) return SONGS[state.activePreset];
  return planSong(state.pattern, `custom:${state.pattern.name || 'pattern'}`);
}

function buildLiveSong() {
  const arrangement = currentSongPlan();
  const expanded = expandSong(state.pattern, arrangement);
  live.song = { arrangement, ...expanded };
  // Po změně BPM může mít skladba jiný počet taktů – držíme pozici uvnitř nové skladby.
  if (live.nextStep >= expanded.totalSteps) live.nextStep %= expanded.totalSteps;
  if (live.uiStep >= expanded.totalSteps) live.uiStep = -1;
}

function refreshLiveSong() {
  if (live.song) buildLiveSong();
}

function songDurationForDisplay() {
  const arrangement = currentSongPlan();
  const bars = arrangement.sections.reduce((sum, section) => sum + section.bars.length * section.repeat, 0);
  return { bars, seconds: bars * barSeconds(state.pattern.bpm) };
}

function formatTime(seconds) {
  const safe = Math.max(0, Math.floor(seconds + 0.0001));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function updateModeUI() {
  const inSong = live.mode === 'song';
  dom.modeSong.classList.toggle('is-active', inSong);
  dom.modeSong.setAttribute('aria-pressed', String(inSong));
  dom.modeLoop.classList.toggle('is-active', !inSong);
  dom.modeLoop.setAttribute('aria-pressed', String(!inSong));
  if (!live.playing) {
    if (inSong) {
      const { bars, seconds } = songDurationForDisplay();
      dom.sectionBadge.textContent = '♪';
      dom.songPart.textContent = `Skladba · ${bars} taktů`;
      dom.songTime.textContent = `0:00 / ${formatTime(seconds)}`;
    } else {
      dom.sectionBadge.textContent = 'S';
      dom.songPart.textContent = 'Smyčka · 16 kroků';
      dom.songTime.textContent = `0:00 / ${formatTime(STEP_COUNT * stepSeconds(state.pattern.bpm))}`;
    }
    dom.songProgressBar.style.width = '0%';
    dom.songProgress.setAttribute('aria-valuenow', '0');
    live.progressWidth = '';
    live.sectionKey = '';
    live.timeText = '';
  }
  updateMediaSession();
}

function setPlayMode(mode) {
  if (mode !== 'song' && mode !== 'loop') return;
  if (live.mode === mode) return;
  live.mode = mode;
  if (live.playing && audio) {
    const ctx = audio.ctx;
    live.queue = [];
    live.nextStep = 0;
    live.uiStep = -1;
    live.nextStepTime = ctx.currentTime + 0.06;
    if (mode === 'song') buildLiveSong();
    setPlayhead(null);
    scheduler();
  }
  updateModeUI();
}

const MEDIA_ARTWORK = [
  { src: new URL('./icons/icon-192.png', document.baseURI).href, sizes: '192x192', type: 'image/png' },
  { src: new URL('./icons/icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' },
];

function mediaSessionSafe(fn) {
  try {
    fn();
  } catch {
    // Starší prohlížeč danou funkci Media Session nemá – přeskočíme ji.
  }
}

function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  mediaSessionSafe(() => ms.setActionHandler('play', () => startPlayback()));
  mediaSessionSafe(() => ms.setActionHandler('pause', () => stopPlayback()));
  mediaSessionSafe(() => ms.setActionHandler('stop', () => stopPlayback()));
  updateMediaSession();
}

function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  const title = state.activePreset !== null ? PRESETS[state.activePreset].name : state.pattern.name || 'Vlastní pattern';
  const album = live.mode === 'song' ? 'Skladba · 3+ minuty' : 'Smyčka · 16 kroků';
  mediaSessionSafe(() => {
    if (typeof MediaMetadata === 'function') {
      ms.metadata = new MediaMetadata({ title, artist: 'Tiny Synth', album, artwork: MEDIA_ARTWORK });
    }
    ms.playbackState = live.playing ? 'playing' : 'paused';
  });
}

function updateMediaSessionPosition(elapsed, total) {
  if (!live.playing || !(total > 0)) return;
  const ms = navigator.mediaSession;
  if (!ms || typeof ms.setPositionState !== 'function') return;
  const now = performance.now();
  if (now - live.mediaTick < 900) return;
  live.mediaTick = now;
  const position = clamp(elapsed, 0, Math.max(0, total - 0.01));
  mediaSessionSafe(() => ms.setPositionState({ duration: total, playbackRate: 1, position }));
}

/* ------------------------------------------------------------------ */
/*  Zvuk – lazy inicializace a náhled                                  */
/* ------------------------------------------------------------------ */

function handleAudioError(error) {
  console.error('Tiny Synth audio chyba:', error);
  showToast('Zvuk se nepodařilo spustit. Klepni ještě jednou a zkontroluj, že prohlížeč neblokuje zvuk.', 'error');
}

function ensureAudio() {
  if (!audio) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) throw new Error('Web Audio API není v tomto prohlížeči dostupné.');
    const ctx = new Ctor({ latencyHint: 'interactive' });
    const previewGraph = createMixGraph(ctx, { bpm: state.pattern.bpm, volume: state.volume });
    audio = { ctx, previewGraph };
  }
  if (audio.ctx.state === 'suspended') {
    audio.ctx.resume().catch(() => {
      // Prohlížeč může resume odmítnout, dokud nepřijde další gesto. Zvuk se pak ozve po něm.
    });
  }
  return audio;
}

function previewInstrument(trackId, noteIndex = -1) {
  try {
    const a = ensureAudio();
    const def = TRACK_BY_ID[trackId];
    if (!def) return;
    const stepDur = stepSeconds(state.pattern.bpm);
    const when = a.ctx.currentTime + 0.004;
    // Náhled basy a leadu drží tón o něco déle, aby byla slyšet výška.
    const gate = def.melody ? Math.max(0.16, Math.min(stepDur * 1.1, 0.3)) : null;
    triggerInstrument(a.ctx, trackId, a.previewGraph.outs[trackId], when, stepDur, noteIndex, gate);
  } catch (error) {
    handleAudioError(error);
  }
}

function applyVolumeToAudio() {
  if (!audio) return;
  audio.previewGraph.setVolume(state.volume);
  if (live.graph) live.graph.setVolume(state.volume);
}

/* ------------------------------------------------------------------ */
/*  Předvolby a přepínání patternů                                     */
/* ------------------------------------------------------------------ */

function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function renderPresetTabs() {
  dom.presetTabs.replaceChildren();
  PRESETS.slice(0, CLASSIC_COUNT).forEach((preset, index) => {
    const btn = el('button', 'preset-tab');
    btn.type = 'button';
    btn.dataset.preset = String(index);
    btn.title = `${preset.name} – ${preset.tag}`;
    btn.setAttribute('aria-label', `Pattern ${index + 1}: ${preset.name} (${preset.tag})`);
    btn.append(el('span', 'preset-num', String(index + 1).padStart(2, '0')), el('span', 'preset-name', preset.name));
    dom.presetTabs.append(btn);
  });
}

function updatePresetUI({ scroll = false } = {}) {
  const buttons = dom.presetTabs.querySelectorAll('.preset-tab');
  buttons.forEach((btn) => {
    const isActive = Number(btn.dataset.preset) === state.activePreset;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
    if (isActive && scroll) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      btn.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' });
    }
  });

  const active = state.activePreset !== null ? PRESETS[state.activePreset] : null;
  dom.nowName.textContent = active
    ? `${String(state.activePreset + 1).padStart(2, '0')} · ${active.name}`
    : state.pattern.name || 'Vlastní pattern';
  dom.railNow.title = active ? `${active.name} – ${active.tag}` : state.pattern.name;
  const genre = active?.genre ? GENRE_BY_ID[active.genre] : null;
  if (genre) {
    dom.nowGenre.hidden = false;
    dom.nowGenre.textContent = active.genreLabel;
    dom.nowGenre.style.setProperty('--g', genre.color);
  } else {
    dom.nowGenre.hidden = true;
    dom.nowGenre.textContent = '';
  }
  document.title = `${active ? active.name : state.pattern.name} · Tiny Synth`;
  if (dom.libraryDialog.open) updateLibraryActive();
}

/** Po ruční úpravě už pattern není předvolba. */
function markCustom() {
  if (state.activePreset === null) return;
  state.activePreset = null;
  state.pattern.name = 'Vlastní pattern';
  updatePresetUI();
}

function applyPattern(pattern, { activePreset = null, scrollTabs = false } = {}) {
  state.pattern = sanitizePattern(pattern, { nameFallback: pattern.name || 'Vlastní pattern' });
  state.activePreset = activePreset;
  dragPaint = null;
  renderTracks();
  syncTransportInputs();
  updatePresetUI({ scroll: scrollTabs });
  if (live.playing && live.mode === 'song') refreshLiveSong();
  if (live.playing && live.uiStep >= 0) {
    const step = live.uiStep % STEP_COUNT;
    setPlayhead(step);
    if (live.mode === 'song' && live.song) {
      const bar = live.song.bars[Math.floor(live.uiStep / STEP_COUNT) % live.song.bars.length];
      flashRows(step, bar?.tracks);
    } else {
      flashRows(step);
    }
  }
  saveDraft();
  updateModeUI();
}

function loadPreset(index, { announce = false } = {}) {
  const preset = PRESETS[index];
  if (!preset) return;
  const clean = sanitizePattern(preset, { nameFallback: preset.name });
  applyPattern(clean, { activePreset: index, scrollTabs: true });
  if (announce) {
    showToast(`Pattern ${String(index + 1).padStart(2, '0')} · ${clean.name}`, 'ok');
  }
}

function generateRandom() {
  const next = randomPattern({ bpm: state.pattern.bpm, swing: state.pattern.swing });
  applyPattern(next, { activePreset: null });
  showToast('Náhodný pattern je na světě. Mezerník ho spustí.', 'ok');
}

/* ------------------------------------------------------------------ */
/*  Knihovna herních předvoleb (200 patternů podle žánru)              */
/* ------------------------------------------------------------------ */

function renderGenreChips() {
  dom.libraryGenres.replaceChildren();
  const chips = [
    { id: 'all', label: 'Vše', count: PRESETS.length },
    { id: 'classic', label: 'Klasické', count: CLASSIC_COUNT },
    ...GAME_GENRES.map((genre) => ({ id: genre.id, label: genre.label, count: genre.count, color: genre.color })),
  ];
  for (const chip of chips) {
    const btn = el('button', 'lib-chip', `${chip.label} ${chip.count}`);
    btn.type = 'button';
    btn.dataset.genre = chip.id;
    btn.setAttribute('aria-pressed', String(library.genre === chip.id));
    btn.classList.toggle('is-active', library.genre === chip.id);
    if (chip.color) btn.style.setProperty('--g', chip.color);
    dom.libraryGenres.append(btn);
  }
}

function filteredPresetIndexes() {
  const query = normalizeText(library.query.trim());
  const out = [];
  for (let index = 0; index < PRESETS.length; index += 1) {
    const preset = PRESETS[index];
    const isClassic = index < CLASSIC_COUNT;
    if (library.genre === 'classic' && !isClassic) continue;
    if (library.genre !== 'all' && library.genre !== 'classic' && (isClassic || preset.genre !== library.genre)) continue;
    if (query && !normalizeText(preset.name).includes(query)) continue;
    out.push(index);
  }
  return out;
}

function syncLibraryPlayButton() {
  const playing = live.playing;
  dom.libraryPlay.textContent = playing ? '■ Stop' : '▶ Přehrát';
  dom.libraryPlay.setAttribute('aria-pressed', String(playing));
}

function updateLibraryActive() {
  const active = state.activePreset;
  dom.libraryList.querySelectorAll('.lib-item').forEach((item) => {
    const isActive = Number(item.dataset.preset) === active;
    item.classList.toggle('is-active', isActive);
    if (isActive) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  });
  if (active !== null) {
    const preset = PRESETS[active];
    dom.libraryNow.textContent = `Vybráno: ${String(active + 1).padStart(3, '0')} · ${preset.name}`;
    dom.libraryNow.title = `${preset.name} – ${preset.tag}`;
  } else {
    dom.libraryNow.textContent = `Vlastní: ${state.pattern.name || 'Vlastní pattern'}`;
    dom.libraryNow.title = state.pattern.name || '';
  }
  syncLibraryPlayButton();
}

function renderLibrary({ keepScroll = false } = {}) {
  const indexes = filteredPresetIndexes();
  const scrollTop = dom.libraryList.scrollTop;
  const fragment = document.createDocumentFragment();
  for (const index of indexes) {
    const preset = PRESETS[index];
    const genre = preset.genre ? GENRE_BY_ID[preset.genre] : null;
    const item = el('button', 'lib-item');
    item.type = 'button';
    item.dataset.preset = String(index);
    item.title = `${preset.name} – ${preset.tag}`;
    item.style.setProperty('--g', genre ? genre.color : 'var(--muted)');

    const main = el('span', 'lib-main');
    main.append(el('span', 'lib-name', preset.name), el('span', 'lib-tag', preset.tag));
    const side = el('span', 'lib-side');
    side.append(
      el('span', 'lib-genre', genre ? genre.label : 'Klasická'),
      el('span', 'lib-meta', `${preset.bpm} BPM · swing ${preset.swing} %`),
    );
    item.append(el('span', 'lib-num', String(index + 1).padStart(3, '0')), main, side);
    fragment.append(item);
  }
  dom.libraryList.replaceChildren(fragment);
  dom.libraryList.hidden = indexes.length === 0;
  dom.libraryEmpty.hidden = indexes.length > 0;
  dom.libraryCount.textContent =
    indexes.length === PRESETS.length ? `${PRESETS.length} patternů` : `${indexes.length} z ${PRESETS.length} patternů`;
  if (keepScroll) dom.libraryList.scrollTop = scrollTop;
  updateLibraryActive();
}

function openLibrary() {
  if (dom.libraryDialog.open) return;
  renderGenreChips();
  dom.librarySearch.value = library.query;
  renderLibrary();
  if (typeof dom.libraryDialog.showModal === 'function') dom.libraryDialog.showModal();
  else dom.libraryDialog.setAttribute('open', '');
  const activeItem = dom.libraryList.querySelector('.lib-item.is-active');
  if (activeItem) activeItem.scrollIntoView({ block: 'center' });
  window.setTimeout(() => {
    const target = activeItem || dom.libraryList.querySelector('.lib-item') || dom.librarySearch;
    target.focus({ preventScroll: true });
  }, 30);
}

function closeLibrary() {
  if (typeof dom.libraryDialog.close === 'function') dom.libraryDialog.close();
  else dom.libraryDialog.removeAttribute('open');
}

function resetLibrarySearch() {
  if (!library.query && !dom.librarySearch.value) return;
  library.query = '';
  dom.librarySearch.value = '';
}

function selectFromLibrary(index) {
  const preset = PRESETS[index];
  if (!preset) return;
  loadPreset(index, { announce: false });
  if (!live.playing) startPlayback();
  updateLibraryActive();
  const activeItem = dom.libraryList.querySelector('.lib-item.is-active');
  if (activeItem) activeItem.scrollIntoView({ block: 'nearest' });
}

function randomFromLibrary() {
  const indexes = filteredPresetIndexes();
  if (!indexes.length) {
    dom.libraryNow.textContent = 'V tomto filtru není žádná předvolba.';
    return;
  }
  let pool = indexes;
  if (pool.length > 1 && state.activePreset !== null) pool = pool.filter((index) => index !== state.activePreset);
  selectFromLibrary(pool[Math.floor(Math.random() * pool.length)]);
}

/* ------------------------------------------------------------------ */
/*  Vykreslení mřížky                                                 */
/* ------------------------------------------------------------------ */

function renderStepHeads() {
  dom.stepHeads.replaceChildren();
  for (let beat = 0; beat < 4; beat += 1) {
    const group = el('div', 'beat-head');
    for (let i = 0; i < 4; i += 1) {
      const step = beat * 4 + i;
      const num = el('span', `step-num${i === 0 ? ' is-downbeat' : ''}`, String(step + 1).padStart(2, '0'));
      num.dataset.step = String(step);
      stepNums[step] = num;
      group.append(num);
    }
    dom.stepHeads.append(group);
  }
}

function cellValue(def, step, noteIdx) {
  const value = state.pattern.tracks[def.id][step];
  return def.melody ? value === noteIdx : value === 1;
}

function updateCellDOM(def, cell, step, noteIdx = null) {
  const on = cellValue(def, step, noteIdx);
  cell.classList.toggle('is-on', on);
  cell.setAttribute('aria-pressed', String(on));
  if (def.melody) {
    const note = formatNote(SCALE[def.id][noteIdx]);
    cell.setAttribute('aria-label', `${def.name}, krok ${step + 1}, nota ${note}${on ? ', zapnuto' : ''}`);
  } else {
    cell.setAttribute('aria-label', `${def.name}, krok ${step + 1}${on ? ', zapnuto' : ''}`);
  }
}

function createCell(def, step, noteIdx = null) {
  const cell = el('button', `cell ${def.melody ? 'note' : 'pad'}${def.melody && ROOT_ROWS.has(noteIdx) ? ' is-root' : ''}`);
  cell.type = 'button';
  cell.dataset.cell = '';
  cell.dataset.track = def.id;
  cell.dataset.step = String(step);
  cell.style.setProperty('--c', def.color);
  if (def.melody) {
    cell.dataset.note = String(noteIdx);
    cell.append(el('span', 'note-name', formatNote(SCALE[def.id][noteIdx])));
  }
  updateCellDOM(def, cell, step, noteIdx);
  cellsByStep[step].push(cell);
  return cell;
}

function createTrackLabel(def) {
  const label = el('div', 'track-label');
  const meta = el('div', 'track-meta');
  const nameRow = el('div', 'track-name-row');
  nameRow.append(el('span', 'track-led'), el('span', 'track-name', def.name));
  meta.append(nameRow, el('span', 'track-sub', def.sub));

  const actions = el('div', 'track-actions');
  const muteBtn = el('button', 'mini-toggle', 'M');
  muteBtn.type = 'button';
  muteBtn.dataset.action = 'mute';
  muteBtn.dataset.track = def.id;
  muteBtn.title = `Ztlumit: ${def.name}`;
  muteBtn.setAttribute('aria-label', `Ztlumit stopu ${def.name}`);
  muteBtn.setAttribute('aria-pressed', 'false');

  const soloBtn = el('button', 'mini-toggle', 'S');
  soloBtn.type = 'button';
  soloBtn.dataset.action = 'solo';
  soloBtn.dataset.track = def.id;
  soloBtn.title = `Sólo: ${def.name}`;
  soloBtn.setAttribute('aria-label', `Sólo pro stopu ${def.name}`);
  soloBtn.setAttribute('aria-pressed', 'false');

  actions.append(muteBtn, soloBtn);
  label.append(el('span', 'track-bar'), meta, actions);
  return label;
}

function createNoteLabels(def) {
  const wrap = el('div', 'note-labels');
  wrap.setAttribute('aria-hidden', 'true');
  if (!def.melody) return wrap;
  // Nahoře nejvyšší tón, dole nejnižší – stejně jako v běžném piano rollu.
  for (let noteIdx = 7; noteIdx >= 0; noteIdx -= 1) {
    wrap.append(el('span', `note-label${ROOT_ROWS.has(noteIdx) ? ' is-root' : ''}`, formatNote(SCALE[def.id][noteIdx])));
  }
  return wrap;
}

function createBeats(def) {
  const beats = el('div', 'beats');
  for (let beat = 0; beat < 4; beat += 1) {
    const group = el('div', `beat${def.melody ? ' melody-beat' : ''}`);
    group.dataset.beat = String(beat);
    if (def.melody) {
      // Grid-auto-flow: column → nejdřív všech 8 not prvního kroku, pak druhý krok…
      for (let col = 0; col < 4; col += 1) {
        const step = beat * 4 + col;
        for (let noteIdx = 7; noteIdx >= 0; noteIdx -= 1) {
          group.append(createCell(def, step, noteIdx));
        }
      }
    } else {
      for (let col = 0; col < 4; col += 1) {
        group.append(createCell(def, beat * 4 + col));
      }
    }
    beats.append(group);
  }
  return beats;
}

function renderTracks() {
  // Nové buňky → zrušit starý playhead a cachované odkazy.
  setPlayhead(null);
  dom.trackRows.replaceChildren();
  for (const bucket of cellsByStep) bucket.length = 0;
  for (const key of Object.keys(rowEls)) delete rowEls[key];

  let melodyRuleAdded = false;
  for (const def of TRACKS) {
    if (def.section === 'melody' && !melodyRuleAdded) {
      const rule = el('div', 'section-rule');
      rule.setAttribute('role', 'presentation');
      rule.append(el('span', '', 'MELODIE · C MOLL PENTATONIKA'));
      dom.trackRows.append(rule);
      melodyRuleAdded = true;
    }

    const row = el('div', `track-row${def.melody ? ' is-melody' : ''}`);
    row.dataset.track = def.id;
    row.style.setProperty('--c', def.color);
    row.append(createTrackLabel(def), createNoteLabels(def), createBeats(def));
    rowEls[def.id] = row;
    dom.trackRows.append(row);
  }

  applySilentStates();
}

function applySilentStates() {
  const audition = { mute: state.mute, solo: state.solo };
  for (const def of TRACKS) {
    const row = rowEls[def.id];
    if (!row) continue;
    const audible = isTrackAudible(def.id, audition);
    row.classList.toggle('is-silent', !audible);
    if (!audible) row.classList.remove('is-firing');
  }
  dom.trackRows.querySelectorAll('.mini-toggle').forEach((btn) => {
    const set = btn.dataset.action === 'mute' ? state.mute : state.solo;
    btn.setAttribute('aria-pressed', String(set.has(btn.dataset.track)));
  });
}

/* ------------------------------------------------------------------ */
/*  Playhead a blikání stop                                            */
/* ------------------------------------------------------------------ */

function setPlayhead(step) {
  if (playheadStep !== null) {
    for (const cell of cellsByStep[playheadStep]) cell.classList.remove('is-playhead');
    stepNums[playheadStep]?.classList.remove('is-playhead');
  }
  playheadStep = step;
  if (step === null || step === undefined) {
    for (const row of Object.values(rowEls)) row.classList.remove('is-firing');
    return;
  }
  for (const cell of cellsByStep[step]) cell.classList.add('is-playhead');
  stepNums[step]?.classList.add('is-playhead');
}

function flashRows(step, tracks = state.pattern.tracks) {
  const audition = { mute: state.mute, solo: state.solo };
  for (const def of TRACKS) {
    const row = rowEls[def.id];
    if (!row) continue;
    const firing = isTrackAudible(def.id, audition) && isStepHit({ tracks }, def.id, step);
    row.classList.toggle('is-firing', firing);
  }
}

/* ------------------------------------------------------------------ */
/*  Editace kroků (klik, tažení, klávesnice)                           */
/* ------------------------------------------------------------------ */

function afterPatternEdit() {
  markCustom();
  if (live.playing && live.mode === 'song') refreshLiveSong();
  saveDraft();
}

function setDrumCell(trackId, step, value, { preview = true } = {}) {
  const def = TRACK_BY_ID[trackId];
  const row = state.pattern.tracks[trackId];
  if (!def || !row || row[step] === value) return false;
  row[step] = value;
  const cell = cellsByStep[step].find((node) => node.dataset.track === trackId);
  if (cell) updateCellDOM(def, cell, step);
  if (preview && value === 1) previewInstrument(trackId);
  afterPatternEdit();
  return true;
}

function setMelodyCell(trackId, step, noteIdx, { preview = true } = {}) {
  const def = TRACK_BY_ID[trackId];
  const row = state.pattern.tracks[trackId];
  if (!def || !row || row[step] === noteIdx) return false;
  row[step] = noteIdx;
  for (const cell of cellsByStep[step]) {
    if (cell.dataset.track === trackId) updateCellDOM(def, cell, step, Number(cell.dataset.note));
  }
  if (preview && noteIdx >= 0) previewInstrument(trackId, noteIdx);
  afterPatternEdit();
  return true;
}

function handleCellToggle(cell) {
  const trackId = cell.dataset.track;
  const def = TRACK_BY_ID[trackId];
  if (!def) return;
  const step = Number(cell.dataset.step);
  if (def.melody) {
    const noteIdx = Number(cell.dataset.note);
    const current = state.pattern.tracks[trackId][step];
    const value = current === noteIdx ? -1 : noteIdx;
    setMelodyCell(trackId, step, value, { preview: value >= 0 });
  } else {
    const value = state.pattern.tracks[trackId][step] === 1 ? 0 : 1;
    setDrumCell(trackId, step, value, { preview: value === 1 });
  }
}

function onCellPointerDown(event) {
  const cell = event.target.closest?.('.cell');
  if (!cell) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (event.isPrimary === false) return;

  event.preventDefault();
  cell.focus({ preventScroll: true });

  const trackId = cell.dataset.track;
  const def = TRACK_BY_ID[trackId];
  if (!def) return;
  const step = Number(cell.dataset.step);

  if (def.melody) {
    const noteIdx = Number(cell.dataset.note);
    const current = state.pattern.tracks[trackId][step];
    const value = current === noteIdx ? -1 : noteIdx;
    // Začátek na zapnuté buňce = mazání, začátek na prázdné = kreslení stejné noty napříč kroky.
    dragPaint = { trackId, melody: true, erase: value === -1, pointerId: event.pointerId };
    setMelodyCell(trackId, step, value, { preview: value >= 0 });
  } else {
    const current = state.pattern.tracks[trackId][step] === 1;
    const value = current ? 0 : 1;
    dragPaint = { trackId, melody: false, value, pointerId: event.pointerId };
    setDrumCell(trackId, step, value, { preview: value === 1 });
  }

  try {
    cell.setPointerCapture(event.pointerId);
  } catch {
    // Starší prohlížeče bez pointer capture – tažení funguje jen uvnitř mřížky.
  }
}

function onPointerMove(event) {
  if (!dragPaint || event.pointerId !== dragPaint.pointerId) return;
  const target = document.elementFromPoint(event.clientX, event.clientY);
  const cell = target?.closest?.('.cell');
  if (!cell || cell.dataset.track !== dragPaint.trackId) return;
  const step = Number(cell.dataset.step);
  if (dragPaint.melody) {
    const value = dragPaint.erase ? -1 : Number(cell.dataset.note);
    setMelodyCell(dragPaint.trackId, step, value, { preview: value >= 0 });
  } else {
    setDrumCell(dragPaint.trackId, step, dragPaint.value, { preview: dragPaint.value === 1 });
  }
}

function onPointerEnd(event) {
  if (dragPaint && event.pointerId === dragPaint.pointerId) dragPaint = null;
}

function onTrackRowsClick(event) {
  const toggle = event.target.closest?.('.mini-toggle');
  if (toggle) {
    const trackId = toggle.dataset.track;
    if (!TRACK_BY_ID[trackId]) return;
    const set = toggle.dataset.action === 'mute' ? state.mute : state.solo;
    if (set.has(trackId)) set.delete(trackId);
    else set.add(trackId);
    applySilentStates();
    saveDraft();
    return;
  }

  // Klávesnice (Enter / mezerník na zaostřené buňce) posílá click s detail === 0.
  // Myš a dotyk už vyřešil pointerdown, jejich click ignorujeme.
  const cell = event.target.closest?.('.cell');
  if (cell && event.detail === 0) {
    event.preventDefault();
    handleCellToggle(cell);
  }
}

/* ------------------------------------------------------------------ */
/*  Transport: BPM, swing, hlasitost                                   */
/* ------------------------------------------------------------------ */

function syncTransportInputs() {
  const bpm = state.pattern.bpm;
  const swing = state.pattern.swing;
  dom.bpmInput.value = String(bpm);
  dom.bpmRange.value = String(bpm);
  setRangeFill(dom.bpmRange, ((bpm - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100);
  dom.swingRange.value = String(swing);
  dom.swingOut.value = `${swing} %`;
  setRangeFill(dom.swingRange, (swing / SWING_MAX) * 100);
}

function syncVolumeUI() {
  const percent = Math.round(state.volume * 100);
  dom.volumeRange.value = String(percent);
  dom.volumeOut.value = `${percent} %`;
  setRangeFill(dom.volumeRange, percent);
}

function updateBpmUI({ skipInput = false } = {}) {
  const bpm = state.pattern.bpm;
  if (!skipInput) dom.bpmInput.value = String(bpm);
  dom.bpmRange.value = String(bpm);
  setRangeFill(dom.bpmRange, ((bpm - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100);
}

function setBpm(value, { fromInput = false } = {}) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return;
  const bpm = clamp(Math.round(numeric), BPM_MIN, BPM_MAX);
  const changed = bpm !== state.pattern.bpm;
  if (changed) {
    state.pattern.bpm = bpm;
    markCustom();
    if (audio) {
      audio.previewGraph.delay.delayTime.setTargetAtTime(clamp(stepSeconds(bpm) * 3, 0.05, 1.9), audio.ctx.currentTime, 0.02);
    }
    saveDraft();
    // Jiné BPM = nový plán skladby (aby pořád trvala aspoň 3 minuty) a nová délka.
    if (live.playing && live.mode === 'song') refreshLiveSong();
    updateModeUI();
  }
  updateBpmUI({ skipInput: fromInput });
}

function nudgeBpm(delta) {
  setBpm(state.pattern.bpm + delta);
}

function onBpmInput() {
  const raw = dom.bpmInput.value.trim();
  if (raw === '') return;
  const numeric = Number(raw);
  if (Number.isFinite(numeric) && numeric >= BPM_MIN && numeric <= BPM_MAX) {
    setBpm(numeric, { fromInput: true });
  }
}

function commitBpmInput() {
  const raw = dom.bpmInput.value.trim();
  const numeric = Number(raw);
  const bpm = raw !== '' && Number.isFinite(numeric) ? clamp(Math.round(numeric), BPM_MIN, BPM_MAX) : state.pattern.bpm;
  dom.bpmInput.value = String(bpm);
  setBpm(bpm);
}

function onSwingInput() {
  const swing = clamp(Math.round(Number(dom.swingRange.value)), 0, SWING_MAX);
  if (swing !== state.pattern.swing) {
    state.pattern.swing = swing;
    dom.swingOut.value = `${swing} %`;
    markCustom();
    saveDraft();
  }
  dom.swingRange.value = String(swing);
  setRangeFill(dom.swingRange, (swing / SWING_MAX) * 100);
}

function onVolumeInput() {
  const percent = clamp(Math.round(Number(dom.volumeRange.value)), 0, 100);
  state.volume = percent / 100;
  dom.volumeOut.value = `${percent} %`;
  setRangeFill(dom.volumeRange, percent);
  applyVolumeToAudio();
  saveDraft();
}

/* ------------------------------------------------------------------ */
/*  Živé přehrávání                                                    */
/* ------------------------------------------------------------------ */

function setTransportUI() {
  const playing = live.playing;
  dom.btnPlay.classList.toggle('is-playing', playing);
  dom.btnPlay.disabled = playing;
  dom.btnPlay.setAttribute('aria-pressed', String(playing));
  dom.btnPlay.setAttribute('aria-label', playing ? 'Přehrává se' : 'Přehrát pattern');
  dom.btnStop.disabled = !playing;
  dom.transportLabel.textContent = playing ? 'HRAJE' : 'PŘIPRAVENO';
  dom.transportLabel.classList.toggle('is-live', playing);
  dom.scopeLabel.textContent = playing ? 'LIVE' : 'KLID';
  if (!playing) dom.stepReadout.textContent = '--';
  syncLibraryPlayButton();
  updateMediaSession();
}

function scheduler() {
  if (!live.playing || !live.graph || !audio) return;
  const ctx = audio.ctx;
  const stepDur = stepSeconds(state.pattern.bpm);
  const inSong = live.mode === 'song' && live.song;
  const cycleSteps = inSong ? live.song.totalSteps : STEP_COUNT;

  // Po návratu z jiné záložky (kdy prohlížeč přibrzdil časovače) přeskočíme zmeškané kroky,
  // aby se neozvala sprška několika not najednou. Plánuje se vždy dopředu podle Web Audio času,
  // takže se rytmus nerozjede a přechod na další kolo skladby je plynulý.
  if (live.nextStepTime < ctx.currentTime - 0.06) {
    const behind = ctx.currentTime - live.nextStepTime;
    const skip = Math.ceil(behind / stepDur);
    live.nextStep = (live.nextStep + skip) % cycleSteps;
    live.nextStepTime += skip * stepDur;
  }

  const audition = { mute: state.mute, solo: state.solo };
  while (live.nextStepTime < ctx.currentTime + SCHEDULE_AHEAD) {
    const g = live.nextStep;
    const step = g % STEP_COUNT;
    const when = live.nextStepTime + swingOffset(step, stepDur, state.pattern.swing);
    if (inSong) {
      const bar = live.song.bars[Math.floor(g / STEP_COUNT) % live.song.totalBars];
      scheduleStep(ctx, live.graph, { tracks: bar.tracks }, step, when, stepDur, audition);
    } else {
      scheduleStep(ctx, live.graph, state.pattern, step, when, stepDur, audition);
    }
    live.queue.push({ g, step, when });
    live.nextStep = (g + 1) % cycleSteps;
    live.nextStepTime += stepDur;
  }
}

function updatePlayheadUI() {
  if (!audio) return;
  const ctx = audio.ctx;
  const stepDur = stepSeconds(state.pattern.bpm);
  // Malý vizuální předstih, aby zvýraznění kroku nepředbíhalo zvuk.
  const latency = Math.min(0.035, Math.max(0, ctx.outputLatency || ctx.baseLatency || 0));
  const now = ctx.currentTime + latency;

  while (live.queue.length > 1 && live.queue[1].when <= now) live.queue.shift();
  const head = live.queue[0];
  if (!head || head.when > now) return;

  if (head.g !== live.uiStep) {
    live.uiStep = head.g;
    setPlayhead(head.step);
    dom.stepReadout.textContent = String(head.step + 1).padStart(2, '0');
    if (live.mode === 'song' && live.song) {
      const bar = live.song.bars[Math.floor(head.g / STEP_COUNT) % live.song.totalBars];
      flashRows(head.step, bar?.tracks);
    } else {
      flashRows(head.step);
    }
  }
  updateSongProgress(head, now, stepDur);
}

/** Ukazatel průběhu: čas, část skladby (Intro / A / B / Break…) a pruh postupu. */
function updateSongProgress(head, now, stepDur) {
  const inSong = live.mode === 'song' && Boolean(live.song);
  const cycleSteps = inSong ? live.song.totalSteps : STEP_COUNT;
  const total = cycleSteps * stepDur;
  const frac = clamp((now - head.when) / stepDur, 0, 1);
  const elapsed = clamp((head.g + frac) * stepDur, 0, total);
  const percent = total > 0 ? clamp((elapsed / total) * 100, 0, 100) : 0;

  const timeText = `${formatTime(elapsed)} / ${formatTime(total)}`;
  if (timeText !== live.timeText) {
    live.timeText = timeText;
    dom.songTime.textContent = timeText;
  }
  const width = `${percent.toFixed(1)}%`;
  if (width !== live.progressWidth) {
    live.progressWidth = width;
    dom.songProgressBar.style.width = width;
    dom.songProgress.setAttribute('aria-valuenow', String(Math.round(percent)));
  }

  let badge = 'S';
  let part = 'Smyčka · 16 kroků';
  if (inSong) {
    const barIndex = Math.min(live.song.totalBars - 1, Math.floor(head.g / STEP_COUNT));
    const bar = live.song.bars[barIndex];
    badge = bar?.sectionLabel ?? '–';
    part = `Část ${bar?.sectionLabel ?? '–'} · takt ${barIndex + 1}/${live.song.totalBars}`;
  }
  const sectionKey = `${badge}|${part}`;
  if (sectionKey !== live.sectionKey) {
    live.sectionKey = sectionKey;
    dom.sectionBadge.textContent = badge;
    dom.songPart.textContent = part;
  }
  updateMediaSessionPosition(elapsed, total);
}

function frame() {
  if (!live.playing) return;
  updatePlayheadUI();
  drawScopeLive();
  live.raf = window.requestAnimationFrame(frame);
}

function startPlayback() {
  if (live.playing) return;

  let a;
  const graph = (() => {
    try {
      a = ensureAudio();
      return createMixGraph(a.ctx, { bpm: state.pattern.bpm, volume: state.volume, withAnalyser: true });
    } catch (error) {
      handleAudioError(error);
      return null;
    }
  })();
  if (!graph) return;
  if (live.mode === 'song') buildLiveSong();

  const ctx = a.ctx;
  live.graph = graph;
  live.playing = true;
  live.queue = [];
  live.nextStep = 0;
  live.uiStep = -1;
  live.nextStepTime = ctx.currentTime + 0.08;
  live.progressWidth = '';
  live.sectionKey = '';
  live.timeText = '';
  live.mediaTick = 0;

  setTransportUI();
  resizeScope();
  scheduler();
  live.timer = window.setInterval(scheduler, LOOKAHEAD_MS);
  live.raf = window.requestAnimationFrame(frame);

  if (ctx.state === 'suspended') {
    ctx.resume().catch((error) => {
      handleAudioError(error);
      stopPlayback();
    });
  }
}

function stopPlayback() {
  if (!live.playing) return;
  live.playing = false;
  window.clearInterval(live.timer);
  live.timer = null;
  if (live.raf) {
    window.cancelAnimationFrame(live.raf);
    live.raf = 0;
  }

  const graph = live.graph;
  live.graph = null;
  live.song = null;
  live.queue = [];
  live.nextStep = 0;
  live.uiStep = -1;
  live.mediaTick = 0;

  if (graph && audio) {
    const now = audio.ctx.currentTime;
    try {
      graph.gate.gain.cancelScheduledValues(now);
      graph.gate.gain.setValueAtTime(1, now);
      graph.gate.gain.linearRampToValueAtTime(0, now + 0.028);
    } catch {
      // Když se obálka nepodaří, graf se stejně za chvíli odpojí.
    }
    window.setTimeout(() => {
      try {
        graph.dispose();
      } catch {
        // Už je odpojený.
      }
    }, 100);
  }

  setPlayhead(null);
  setTransportUI();
  drawScopeIdle();
  updateModeUI();
}

function togglePlayback() {
  if (live.playing) stopPlayback();
  else startPlayback();
}

/* ------------------------------------------------------------------ */
/*  Osciloskop                                                         */
/* ------------------------------------------------------------------ */

function resizeScope() {
  const canvas = dom.scopeCanvas;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (scopeView.w === w && scopeView.h === h && scopeView.dpr === dpr && scopeView.g) return;
  scopeView.w = w;
  scopeView.h = h;
  scopeView.dpr = dpr;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  scopeView.g = canvas.getContext('2d');
  scopeView.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (live.playing) drawScopeLive();
  else drawScopeIdle();
}

function drawScopeGrid(g, w, h) {
  g.fillStyle = 'rgba(251, 243, 236, 0.08)';
  for (const ratio of [0.25, 0.5, 0.75]) {
    const x = Math.round(w * ratio);
    for (let y = 3; y < h - 3; y += 6) g.fillRect(x, y, 1, 2);
  }
  const mid = Math.round(h / 2);
  for (let x = 4; x < w - 4; x += 8) g.fillRect(x, mid, 2, 1);
}

function drawScopeIdle() {
  const g = scopeView.g;
  if (!g) return;
  const { w, h } = scopeView;
  g.clearRect(0, 0, w, h);
  drawScopeGrid(g, w, h);
  // Rovná linka „klidu“ – přerušovaná, v barvě uhlí.
  g.fillStyle = 'rgba(251, 243, 236, 0.24)';
  const mid = Math.round(h / 2);
  for (let x = Math.round(w / 2) % 6; x < w; x += 6) {
    if (x > 3 && x < w - 6) g.fillRect(x, mid - 1, 3, 2);
  }
}

function drawScopeLive() {
  const g = scopeView.g;
  const graph = live.graph;
  if (!g || !graph?.analyser) return;
  const analyser = graph.analyser;
  if (!scopeView.data || scopeView.data.length !== analyser.fftSize) {
    scopeView.data = new Uint8Array(analyser.fftSize);
  }
  analyser.getByteTimeDomainData(scopeView.data);

  const { w, h, data } = scopeView;
  g.clearRect(0, 0, w, h);
  drawScopeGrid(g, w, h);

  const mid = Math.round(h / 2);
  const scale = (h / 2 - 5) * 1.7;
  const stride = 3;
  g.fillStyle = '#FF6A6E';
  for (let x = 0; x < w; x += stride) {
    const index = Math.min(data.length - 1, Math.floor((x / Math.max(1, w - 1)) * (data.length - 1)));
    const value = Math.max(-1, Math.min(1, ((data[index] - 128) / 128) * 1.7));
    let y = mid + value * scale;
    y = Math.round(y / 2) * 2;
    y = Math.max(3, Math.min(h - 5, y));
    g.fillRect(x, y - 1, stride, 3);
  }
}

/* ------------------------------------------------------------------ */
/*  Stahování a export/import                                          */
/* ------------------------------------------------------------------ */

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1800);
}

function handleExportJson() {
  const snapshot = patternSnapshot();
  const text = `${JSON.stringify(snapshot, null, 2)}\n`;
  downloadBlob(new Blob([text], { type: 'application/json' }), `tiny-synth-${slugify(snapshot.name)}.json`);
  showToast('JSON patternu je stažený.', 'ok');
}

async function handleImportFile(file) {
  if (!file) return;
  if (file.size > 1024 * 1024) {
    showToast('Soubor je na pattern moc velký (maximum je 1 MB).', 'error');
    return;
  }
  try {
    const text = await file.text();
    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new Error('soubor není platný JSON.');
    }
    const fallbackName = file.name.replace(/\.json$/i, '').trim().slice(0, 40) || 'Importovaný pattern';
    const clean = sanitizePattern(raw, { nameFallback: fallbackName });
    const presetIndex = findPresetIndex(clean);
    if (presetIndex >= 0) clean.name = PRESETS[presetIndex].name;
    applyPattern(clean, { activePreset: presetIndex >= 0 ? presetIndex : null, scrollTabs: presetIndex >= 0 });
    showToast(`Importováno: ${clean.name}`, 'ok');
  } catch (error) {
    console.error('Import JSON selhal:', error);
    showToast(`Import selhal: ${error.message || 'neplatný soubor.'}`, 'error');
  }
}

function openWavDialog() {
  if (wavBusy) return;
  const { bars, seconds } = songDurationForDisplay();
  dom.wavLoopInfo.textContent = `16 kroků + dozvuk · ${formatTime(STEP_COUNT * stepSeconds(state.pattern.bpm) + 2.6)}`;
  dom.wavSongInfo.textContent = `${bars} taktů · ${formatTime(seconds)} · celá aranžovaná skladba`;
  dom.wavStatus.textContent = '';
  dom.wavStatus.classList.remove('is-error');
  if (typeof dom.wavDialog.showModal === 'function') dom.wavDialog.showModal();
  else dom.wavDialog.setAttribute('open', '');
}

function closeWavDialog() {
  if (typeof dom.wavDialog.close === 'function') dom.wavDialog.close();
  else dom.wavDialog.removeAttribute('open');
}

async function handleWavExport(mode = 'loop') {
  if (wavBusy) return;
  wavBusy = true;
  const originalLabel = dom.wavLabel.textContent;
  dom.btnWav.disabled = true;
  dom.btnWav.classList.add('is-busy');
  dom.btnWav.setAttribute('aria-busy', 'true');
  dom.wavLabel.textContent = 'Render…';
  dom.wavLoop.disabled = true;
  dom.wavSong.disabled = true;
  dom.wavDialog.classList.add('is-busy');
  dom.wavStatus.classList.remove('is-error');
  dom.wavStatus.textContent =
    mode === 'song' ? 'Renderuji celou skladbu… může to trvat pár sekund.' : 'Renderuji krátkou smyčku…';

  try {
    // Opsaný stav – uživatel může během renderu dál klikat a měnit pattern.
    const snapshot = patternSnapshot();
    const audition = { mute: new Set(state.mute), solo: new Set(state.solo) };
    const volume = state.volume;
    // Necháme prohlížeč překreslit hlášku „Renderuji…“, než začne výpočet.
    await new Promise((resolve) => window.setTimeout(resolve, 40));
    const khz = (sampleRate) => (sampleRate / 1000).toFixed(1).replace('.', ',');

    if (mode === 'song') {
      const arrangement = currentSongPlan();
      const { blob, duration, sampleRate } = await renderSongToWav(snapshot, arrangement, audition, volume);
      downloadBlob(blob, `tiny-synth-${slugify(snapshot.name)}-skladba-${snapshot.bpm}bpm.wav`);
      closeWavDialog();
      showToast(`WAV celé skladby je stažený · ${formatTime(duration)} · ${khz(sampleRate)} kHz stereo`, 'ok');
    } else {
      const { blob, duration, sampleRate } = await renderPatternToWav(snapshot, audition, volume);
      downloadBlob(blob, `tiny-synth-${slugify(snapshot.name)}-${snapshot.bpm}bpm.wav`);
      closeWavDialog();
      const seconds = duration.toFixed(1).replace('.', ',');
      showToast(`WAV smyčky je stažený · ${seconds} s · ${khz(sampleRate)} kHz stereo`, 'ok');
    }
  } catch (error) {
    console.error('Render WAV selhal:', error);
    const message = `WAV se nepodařilo vyrenderovat: ${error.message || 'zkus to prosím znovu.'}`;
    dom.wavStatus.textContent = message;
    dom.wavStatus.classList.add('is-error');
    showToast(message, 'error');
  } finally {
    wavBusy = false;
    dom.btnWav.disabled = false;
    dom.btnWav.classList.remove('is-busy');
    dom.btnWav.removeAttribute('aria-busy');
    dom.wavLabel.textContent = originalLabel;
    dom.wavLoop.disabled = false;
    dom.wavSong.disabled = false;
    dom.wavDialog.classList.remove('is-busy');
  }
}

/* ------------------------------------------------------------------ */
/*  Lokální banka (localStorage)                                       */
/* ------------------------------------------------------------------ */

function persistBank(backup = null) {
  if (writeJson(STORAGE_BANK, state.bank)) return true;
  if (backup) state.bank = backup;
  return false;
}

function renderBankList() {
  dom.bankList.replaceChildren();
  dom.bankCount.textContent = String(state.bank.length);
  dom.bankEmpty.hidden = state.bank.length > 0;

  for (const entry of state.bank) {
    const item = el('li', 'bank-item');
    item.dataset.id = entry.id;

    const main = el('div', 'bank-item-main');
    main.append(el('strong', 'bank-item-name', entry.name));
    const p = entry.pattern;
    main.append(
      el('span', 'bank-item-meta', `BPM ${p.bpm} · swing ${p.swing} % · ${countActive(p)} aktivních kroků`),
    );

    const actions = el('div', 'bank-item-actions');
    const loadBtn = el('button', 'btn btn-small bank-load', 'Načíst');
    loadBtn.type = 'button';
    loadBtn.dataset.bankLoad = entry.id;
    loadBtn.setAttribute('aria-label', `Načíst pattern ${entry.name}`);
    const deleteBtn = el('button', 'btn btn-small btn-danger', 'Smazat');
    deleteBtn.type = 'button';
    deleteBtn.dataset.bankDelete = entry.id;
    deleteBtn.setAttribute('aria-label', `Smazat pattern ${entry.name}`);
    actions.append(loadBtn, deleteBtn);

    item.append(main, actions);
    dom.bankList.append(item);
  }
}

function openBank(mode = 'save') {
  if (dom.bankDialog.open) return;
  setBankStatus('');
  renderBankList();

  if (typeof dom.bankDialog.showModal === 'function') dom.bankDialog.showModal();
  else dom.bankDialog.setAttribute('open', '');

  dom.saveName.value = state.pattern.name || '';
  window.setTimeout(() => {
    if (mode === 'load') {
      const firstLoad = dom.bankList.querySelector('[data-bank-load]');
      if (firstLoad) {
        firstLoad.focus();
        return;
      }
      dom.saveName.focus();
    }
    dom.saveName.focus();
    dom.saveName.select();
  }, 30);
}

function closeBank() {
  if (typeof dom.bankDialog.close === 'function') dom.bankDialog.close();
  else dom.bankDialog.removeAttribute('open');
}

function onSaveFormSubmit(event) {
  event.preventDefault();
  const name = dom.saveName.value.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!name) {
    setBankStatus('Zadej prosím název patternu.', true);
    dom.saveName.focus();
    return;
  }

  const snapshot = patternSnapshot();
  snapshot.name = name;
  const existingIndex = state.bank.findIndex((item) => item.name.toLowerCase() === name.toLowerCase());
  const backup = [...state.bank];
  const entry = {
    id: existingIndex >= 0 ? state.bank[existingIndex].id : makeId(),
    name,
    savedAt: new Date().toISOString(),
    pattern: snapshot,
  };

  const nextBank = [...state.bank];
  if (existingIndex >= 0) nextBank.splice(existingIndex, 1);
  nextBank.unshift(entry);
  if (nextBank.length > MAX_BANK_ITEMS) nextBank.length = MAX_BANK_ITEMS;
  state.bank = nextBank;

  if (!persistBank(backup)) {
    setBankStatus('Uložení se nepovedlo. Prohlížeč nepovolil localStorage (privátní režim nebo plné úložiště).', true);
    return;
  }

  renderBankList();
  setBankStatus(existingIndex >= 0 ? `Přepsáno v bance: „${name}“` : `Uloženo do banky: „${name}“`);
}

function loadBankEntry(entry) {
  const clean = sanitizePattern(entry.pattern, { nameFallback: entry.name });
  const presetIndex = findPresetIndex(clean);
  if (presetIndex >= 0) {
    clean.name = PRESETS[presetIndex].name;
    applyPattern(clean, { activePreset: presetIndex, scrollTabs: true });
  } else {
    clean.name = entry.name;
    applyPattern(clean, { activePreset: null });
  }
  closeBank();
  showToast(`Načteno z banky: ${clean.name}`, 'ok');
}

function onBankListClick(event) {
  const loadBtn = event.target.closest?.('[data-bank-load]');
  if (loadBtn) {
    const entry = state.bank.find((item) => item.id === loadBtn.dataset.bankLoad);
    if (entry) loadBankEntry(entry);
    return;
  }

  const deleteBtn = event.target.closest?.('[data-bank-delete]');
  if (deleteBtn) {
    const index = state.bank.findIndex((item) => item.id === deleteBtn.dataset.bankDelete);
    if (index < 0) return;
    const backup = [...state.bank];
    const [removed] = state.bank.splice(index, 1);
    if (!persistBank(backup)) {
      setBankStatus('Smazání se nepovedlo. Prohlížeč nepovolil localStorage.', true);
      return;
    }
    renderBankList();
    setBankStatus(`Smazáno z banky: „${removed.name}“`);
  }
}

/* ------------------------------------------------------------------ */
/*  Klávesové zkratky                                                  */
/* ------------------------------------------------------------------ */

function isTypingTarget(target) {
  if (!(target instanceof Element)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target.getAttribute('type') || 'text').toLowerCase();
    return !['range', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(type);
  }
  return false;
}

function onKeyDown(event) {
  // V otevřeném dialogu má přednost formulář a nativní Escape.
  if (dom.bankDialog.open) return;
  if (dom.wavDialog.open) return;
  if (dom.libraryDialog.open) {
    if (event.code === 'Space' || event.key === ' ') {
      const target = event.target;
      // Na tlačítkách a v poli hledání necháme nativní chování (klik / mezera v textu).
      if (isTypingTarget(target) || (target instanceof Element && target.closest('button, a'))) return;
      event.preventDefault();
      if (!event.repeat) togglePlayback();
    }
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (isTypingTarget(event.target)) return;

  if (event.code === 'Space' || event.key === ' ') {
    event.preventDefault();
    if (!event.repeat) togglePlayback();
    return;
  }

  const match = PRESET_NUMBERS.exec(event.code);
  if (match) {
    event.preventDefault();
    if (!event.repeat) loadPreset(Number(match[1]) - 1, { announce: true });
  }
}

/* ------------------------------------------------------------------ */
/*  Události                                                           */
/* ------------------------------------------------------------------ */

function bindEvents() {
  // Hlavní akce
  dom.btnPlay.addEventListener('click', () => {
    if (!live.playing) startPlayback();
  });
  dom.btnStop.addEventListener('click', stopPlayback);
  dom.btnRandom.addEventListener('click', generateRandom);
  dom.btnSave.addEventListener('click', () => openBank('save'));
  dom.btnLoad.addEventListener('click', () => openBank('load'));
  dom.btnExportJson.addEventListener('click', handleExportJson);
  dom.btnImportJson.addEventListener('click', () => {
    dom.fileImport.value = '';
    dom.fileImport.click();
  });
  dom.fileImport.addEventListener('change', () => {
    const file = dom.fileImport.files?.[0];
    handleImportFile(file).finally(() => {
      dom.fileImport.value = '';
    });
  });
  dom.btnWav.addEventListener('click', openWavDialog);

  // Dialog exportu WAV: krátká smyčka vs. celá skladba
  dom.wavClose.addEventListener('click', closeWavDialog);
  dom.wavDialog.addEventListener('click', (event) => {
    if (event.target === dom.wavDialog) closeWavDialog();
  });
  dom.wavLoop.addEventListener('click', () => handleWavExport('loop'));
  dom.wavSong.addEventListener('click', () => handleWavExport('song'));

  // Režim přehrávání: celá skladba / 16kroková smyčka
  dom.modeSong.addEventListener('click', () => setPlayMode('song'));
  dom.modeLoop.addEventListener('click', () => setPlayMode('loop'));

  // Předvolby
  dom.presetTabs.addEventListener('click', (event) => {
    const btn = event.target.closest?.('.preset-tab');
    if (!btn) return;
    loadPreset(Number(btn.dataset.preset), { announce: true });
  });

  // Knihovna herních předvoleb
  dom.btnLibrary.addEventListener('click', openLibrary);
  dom.libraryClose.addEventListener('click', closeLibrary);
  dom.libraryDialog.addEventListener('click', (event) => {
    if (event.target === dom.libraryDialog) closeLibrary();
  });
  dom.libraryDialog.addEventListener('close', resetLibrarySearch);
  dom.libraryList.addEventListener('click', (event) => {
    const item = event.target.closest?.('.lib-item');
    if (!item) return;
    selectFromLibrary(Number(item.dataset.preset));
  });
  dom.librarySearch.addEventListener('input', () => {
    library.query = dom.librarySearch.value;
    renderLibrary({ keepScroll: false });
  });
  dom.librarySearch.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const first = filteredPresetIndexes()[0];
    if (first !== undefined) selectFromLibrary(first);
  });
  dom.libraryGenres.addEventListener('click', (event) => {
    const chip = event.target.closest?.('.lib-chip');
    if (!chip) return;
    library.genre = chip.dataset.genre;
    dom.libraryGenres.querySelectorAll('.lib-chip').forEach((btn) => {
      const on = btn.dataset.genre === library.genre;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    renderLibrary();
  });
  dom.libraryRandom.addEventListener('click', randomFromLibrary);
  dom.libraryPlay.addEventListener('click', togglePlayback);

  // Transport
  dom.bpmDown.addEventListener('click', () => nudgeBpm(-1));
  dom.bpmUp.addEventListener('click', () => nudgeBpm(1));
  dom.bpmRange.addEventListener('input', () => setBpm(Number(dom.bpmRange.value)));
  dom.bpmInput.addEventListener('input', onBpmInput);
  dom.bpmInput.addEventListener('change', commitBpmInput);
  dom.bpmInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      dom.bpmInput.blur();
    }
  });
  dom.swingRange.addEventListener('input', onSwingInput);
  dom.volumeRange.addEventListener('input', onVolumeInput);

  // Mřížka – myš, dotyk, tažení i klávesnice
  dom.trackRows.addEventListener('pointerdown', onCellPointerDown);
  dom.trackRows.addEventListener('click', onTrackRowsClick);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);
  window.addEventListener('blur', () => {
    dragPaint = null;
  });

  // Banka
  dom.saveForm.addEventListener('submit', onSaveFormSubmit);
  dom.bankList.addEventListener('click', onBankListClick);
  dom.bankClose.addEventListener('click', closeBank);
  dom.bankDialog.addEventListener('click', (event) => {
    if (event.target === dom.bankDialog) closeBank();
  });
  dom.bankDialog.addEventListener('close', () => setBankStatus(''));

  // Klávesy, změna velikosti, osciloskop
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', resizeScope);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resizeScope).observe(dom.scopeCanvas);
  }
}

/* ------------------------------------------------------------------ */
/*  Start                                                              */
/* ------------------------------------------------------------------ */

function init() {
  initState();
  renderPresetTabs();
  dom.libraryBadge.textContent = String(PRESETS.length - CLASSIC_COUNT);
  renderGenreChips();
  renderStepHeads();
  renderTracks();
  syncTransportInputs();
  syncVolumeUI();
  updatePresetUI();
  bindEvents();
  setupMediaSession();
  updateModeUI();
  setTransportUI();
  registerServiceWorker();
  setupInstallPrompt(dom.btnInstall);
  resizeScope();
  drawScopeIdle();
}

init();
