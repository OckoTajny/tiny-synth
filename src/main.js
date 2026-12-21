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
  scheduleStep,
  stepSeconds,
  swingOffset,
  triggerInstrument,
} from './audio.js';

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
  graph: null,
  timer: null,
  raf: 0,
  nextStepTime: 0,
  nextStep: 0,
  queue: [],
  uiStep: -1,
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
  if (live.playing && live.uiStep >= 0) {
    setPlayhead(live.uiStep);
    flashRows(live.uiStep);
  }
  saveDraft();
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

function flashRows(step) {
  const audition = { mute: state.mute, solo: state.solo };
  for (const def of TRACKS) {
    const row = rowEls[def.id];
    if (!row) continue;
    const firing = isTrackAudible(def.id, audition) && isStepHit(state.pattern, def.id, step);
    row.classList.toggle('is-firing', firing);
  }
}

/* ------------------------------------------------------------------ */
/*  Editace kroků (klik, tažení, klávesnice)                           */
/* ------------------------------------------------------------------ */

function afterPatternEdit() {
  markCustom();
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
}

function scheduler() {
  if (!live.playing || !live.graph || !audio) return;
  const ctx = audio.ctx;
  const stepDur = stepSeconds(state.pattern.bpm);

  // Po návratu z jiné záložky (kdy prohlížeč přibrzdil časovače) přeskočíme zmeškané kroky,
  // aby se neozvala sprška několika not najednou.
  if (live.nextStepTime < ctx.currentTime - 0.06) {
    const behind = ctx.currentTime - live.nextStepTime;
    const skip = Math.ceil(behind / stepDur);
    live.nextStep = (live.nextStep + skip) % STEP_COUNT;
    live.nextStepTime += skip * stepDur;
  }

  const audition = { mute: state.mute, solo: state.solo };
  while (live.nextStepTime < ctx.currentTime + SCHEDULE_AHEAD) {
    const step = live.nextStep;
    const when = live.nextStepTime + swingOffset(step, stepDur, state.pattern.swing);
    scheduleStep(ctx, live.graph, state.pattern, step, when, stepDur, audition);
    live.queue.push({ step, when });
    live.nextStep = (step + 1) % STEP_COUNT;
    live.nextStepTime += stepDur;
  }
}

function updatePlayheadUI() {
  if (!audio) return;
  const ctx = audio.ctx;
  // Malý vizuální předstih, aby zvýraznění kroku nepředbíhalo zvuk.
  const latency = Math.min(0.035, Math.max(0, ctx.outputLatency || ctx.baseLatency || 0));
  const now = ctx.currentTime + latency;

  while (live.queue.length > 1 && live.queue[1].when <= now) live.queue.shift();
  const head = live.queue[0];
  if (head && head.when <= now && head.step !== live.uiStep) {
    live.uiStep = head.step;
    setPlayhead(head.step);
    dom.stepReadout.textContent = String(head.step + 1).padStart(2, '0');
    flashRows(head.step);
  }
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

  const ctx = a.ctx;
  live.graph = graph;
  live.playing = true;
  live.queue = [];
  live.nextStep = 0;
  live.uiStep = -1;
  live.nextStepTime = ctx.currentTime + 0.08;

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
  live.queue = [];
  live.nextStep = 0;
  live.uiStep = -1;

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
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width * dpr);
  const h = Math.round(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  scopeView.w = rect.width;
  scopeView.h = rect.height;
  scopeView.dpr = dpr;
  scopeView.g = canvas.getContext('2d');
}

function drawScopeIdle() {
  resizeScope();
  const g = scopeView.g;
  if (!g) return;
  const { w, h, dpr } = scopeView;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(57, 255, 136, 0.4)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(0, h / 2);
  g.lineTo(w, h / 2);
  g.stroke();
}

const scopeColor = { r: 57, g: 255, b: 136 };

function drawScopeLive() {
  resizeScope();
  const g = scopeView.g;
  const graph = live.graph;
  if (!g || !graph) return;
  const analyser = graph.analyser;
  const { w, h, dpr } = scopeView;

  if (!scopeView.data || scopeView.data.length !== analyser.fftSize) {
    scopeView.data = new Uint8Array(analyser.fftSize);
  }
  const data = scopeView.data;
  analyser.getByteTimeDomainData(data);

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  // vodorovné linky mřížky
  g.strokeStyle = 'rgba(57, 255, 136, 0.08)';
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 1; i < 4; i += 1) {
    const y = Math.round((h / 4) * i) + 0.5;
    g.moveTo(0, y);
    g.lineTo(w, y);
  }
  g.stroke();

  // Detekce ticha – když je signál plochý, kreslíme tlumenou linku.
  let peak = 0;
  for (let i = 0; i < data.length; i += 1) {
    const dev = Math.abs(data[i] - 128);
    if (dev > peak) peak = dev;
  }

  g.lineWidth = 1.7;
  g.lineJoin = 'round';
  if (peak < 2) {
    g.strokeStyle = 'rgba(57, 255, 136, 0.35)';
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w, h / 2);
    g.stroke();
    return;
  }

  g.strokeStyle = `rgba(${scopeColor.r}, ${scopeColor.g}, ${scopeColor.b}, 0.95)`;
  g.shadowColor = 'rgba(57, 255, 136, 0.75)';
  g.shadowBlur = 7;
  g.beginPath();
  const step = data.length / w;
  for (let x = 0; x < w; x += 1) {
    const idx = Math.min(data.length - 1, Math.floor(x * step));
    const v = (data[idx] - 128) / 128; // -1..1
    const y = h / 2 + v * (h / 2 - 3);
    if (x === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.shadowBlur = 0;
}

/* ------------------------------------------------------------------ */
/*  Stahování souborů, JSON export/import, WAV                         */
/* ------------------------------------------------------------------ */

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function exportFileName(extension) {
  const slug = slugify(state.pattern.name || 'tiny-synth');
  return `tiny-synth-${slug}.${extension}`;
}

function handleExportJson() {
  try {
    const snapshot = patternSnapshot();
    const blob = new Blob([`${JSON.stringify(snapshot, null, 2)}\n`], { type: 'application/json' });
    downloadBlob(blob, exportFileName('json'));
    showToast('Pattern je stáhnutý jako JSON.', 'ok');
  } catch {
    showToast('Export JSON se nepovedl.', 'error');
  }
}

function handleImportFile(file) {
  if (!file) return;
  if (file.size > 1024 * 1024) {
    showToast('Soubor je moc velký (limit je 1 MB).', 'error');
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => showToast('Soubor se nepodařilo přečíst.', 'error');
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ''));
      const clean = sanitizePattern(parsed, { nameFallback: file.name.replace(/\.json$/i, '') || 'Importovaný pattern' });
      const presetIndex = findPresetIndex(clean);
      const name = typeof parsed?.name === 'string' && parsed.name.trim() ? clean.name : 'Importovaný pattern';
      clean.name = name;
      applyPattern(clean, { activePreset: presetIndex >= 0 ? presetIndex : null, scrollTabs: true });
      if (presetIndex >= 0) clean.name = PRESETS[presetIndex].name;
      updatePresetUI();
      showToast(presetIndex >= 0 ? `Načteno: ${PRESETS[presetIndex].name}` : 'Importovaný pattern je načtený.', 'ok');
    } catch {
      showToast('Tohle není platný JSON pattern z Tiny Synth.', 'error');
    }
  };
  reader.readAsText(file);
}

async function handleWavExport() {
  if (wavBusy) return;
  wavBusy = true;
  const original = dom.wavLabel.textContent;
  dom.wavLabel.textContent = 'RENDERUJI…';
  dom.btnWav.disabled = true;
  try {
    const blob = await renderPatternToWav(patternSnapshot(), { onProgress: (p) => {
      dom.wavLabel.textContent = `RENDERUJI ${Math.round(p * 100)} %`;
    } });
    downloadBlob(blob, exportFileName('wav'));
    showToast(`WAV je stáhnutý (${(blob.size / 1024 / 1024).toFixed(2)} MB, 20 s).`, 'ok');
  } catch (error) {
    console.error('Tiny Synth WAV chyba:', error);
    showToast('WAV se nepodařilo vyrenderovat.', 'error');
  } finally {
    wavBusy = false;
    dom.btnWav.disabled = false;
    dom.wavLabel.textContent = original;
  }
}

/* ------------------------------------------------------------------ */
/*  Lokální banka (localStorage)                                       */
/* ------------------------------------------------------------------ */

function persistBank() {
  return writeJson(STORAGE_BANK, state.bank);
}

function formatSavedAt(iso) {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function updateBankHint() {
  dom.bankCount.textContent = `${state.bank.length} / ${MAX_BANK_ITEMS}`;
  dom.bankEmpty.hidden = state.bank.length > 0;
}

function renderBank() {
  dom.bankList.replaceChildren();
  for (const entry of state.bank) {
    const li = el('li', 'bank-item');
    li.dataset.id = entry.id;

    const info = el('div', 'bank-info');
    const name = el('span', 'bank-name', entry.name);
    name.title = entry.name;
    const meta = el('span', 'bank-meta', `${countActive(entry.pattern)} aktivních kroků · ${entry.pattern.bpm} BPM`);
    const saved = formatSavedAt(entry.savedAt);
    info.append(name, meta);
    if (saved) info.append(el('span', 'bank-meta', `Uloženo: ${saved}`));

    const actions = el('div', 'bank-actions');
    const loadBtn = el('button', 'bank-btn is-primary', 'Načíst');
    loadBtn.type = 'button';
    loadBtn.dataset.action = 'load';
    loadBtn.dataset.id = entry.id;
    loadBtn.setAttribute('aria-label', `Načíst ${entry.name}`);
    const renameBtn = el('button', 'bank-btn', 'Přejmenovat');
    renameBtn.type = 'button';
    renameBtn.dataset.action = 'rename';
    renameBtn.dataset.id = entry.id;
    renameBtn.setAttribute('aria-label', `Přejmenovat ${entry.name}`);
    const delBtn = el('button', 'bank-btn is-danger', 'Smazat');
    delBtn.type = 'button';
    delBtn.dataset.action = 'delete';
    delBtn.dataset.id = entry.id;
    delBtn.setAttribute('aria-label', `Smazat ${entry.name}`);
    actions.append(loadBtn, renameBtn, delBtn);

    li.append(info, actions);
    dom.bankList.append(li);
  }
  updateBankHint();
}

function openBank() {
  if (dom.bankDialog.open) return;
  setBankStatus('');
  dom.saveName.value = '';
  renderBank();
  if (typeof dom.bankDialog.showModal === 'function') dom.bankDialog.showModal();
  else dom.bankDialog.setAttribute('open', '');
  window.setTimeout(() => dom.saveName.focus(), 30);
}

function closeBank() {
  if (typeof dom.bankDialog.close === 'function') dom.bankDialog.close();
  else dom.bankDialog.removeAttribute('open');
}

function normalizeBankName(raw, fallback) {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return { text, fallback };
}

function uniqueBankName(base) {
  const taken = new Set(state.bank.map((entry) => entry.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  let n = 2;
  while (taken.has(`${base} (${n})`.toLowerCase())) n += 1;
  return `${base} (${n})`;
}

function handleSaveSubmit(event) {
  event.preventDefault();
  if (state.bank.length >= MAX_BANK_ITEMS) {
    setBankStatus(`Banka je plná (${MAX_BANK_ITEMS} položek). Nejdřív něco smaž.`, true);
    return;
  }
  const raw = dom.saveName.value;
  const base = raw.replace(/\s+/g, ' ').trim().slice(0, 40) || state.pattern.name || 'Vlastní pattern';
  // Pattern uložíme jako kopii, aby pozdější úpravy v gridu banku neměnily.
  const snapshot = patternSnapshot();
  snapshot.name = base;
  const entry = {
    id: makeId(),
    name: uniqueBankName(base),
    savedAt: new Date().toISOString(),
    pattern: snapshot,
  };
  const previous = state.bank;
  state.bank = [entry, ...state.bank].slice(0, MAX_BANK_ITEMS);
  if (!persistBank()) {
    state.bank = previous;
    setBankStatus('Nepodařilo se uložit do úložiště prohlížeče. Zkontroluj privátní režim nebo volné místo.', true);
    return;
  }
  dom.saveName.value = '';
  renderBank();
  setBankStatus(`Uloženo: ${entry.name}`);
}

function handleBankClick(event) {
  const btn = event.target.closest?.('button[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  const index = state.bank.findIndex((entry) => entry.id === id);
  if (index < 0) return;
  const entry = state.bank[index];

  if (btn.dataset.action === 'load') {
    const clean = sanitizePattern(entry.pattern, { nameFallback: entry.name });
    clean.name = entry.name;
    const presetIndex = findPresetIndex(clean);
    applyPattern(clean, { activePreset: presetIndex >= 0 ? presetIndex : null });
    closeBank();
    if (presetIndex >= 0) {
      showToast(`Načteno: ${entry.name} (předvolba ${String(presetIndex + 1).padStart(2, '0')})`, 'ok');
    } else {
      showToast(`Načteno: ${entry.name}`, 'ok');
    }
    return;
  }

  if (btn.dataset.action === 'rename') {
    const next = window.prompt('Nový název patternu:', entry.name);
    if (next === null) return;
    const text = next.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!text) {
      setBankStatus('Název nesmí být prázdný.', true);
      return;
    }
    const previous = state.bank;
    state.bank = state.bank.map((item) => (item.id === id ? { ...item, name: uniqueBankName(text), pattern: { ...item.pattern, name: uniqueBankName(text) } } : item));
    if (!persistBank()) {
      state.bank = previous;
      setBankStatus('Přejmenování se nepodařilo uložit.', true);
      return;
    }
    renderBank();
    setBankStatus(`Přejmenováno na: ${state.bank[index].name}`);
    return;
  }

  if (btn.dataset.action === 'delete') {
    if (!window.confirm(`Smazat „${entry.name}“ z banky?`)) return;
    const previous = state.bank;
    state.bank = state.bank.filter((item) => item.id !== id);
    if (!persistBank()) {
      state.bank = previous;
      setBankStatus('Smazání se nepodařilo uložit.', true);
      return;
    }
    renderBank();
    setBankStatus(`Smazáno: ${entry.name}`);
  }
}

/* ------------------------------------------------------------------ */
/*  Klávesové zkratky                                                  */
/* ------------------------------------------------------------------ */

function isTypingTarget(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function onKeyDown(event) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;

  const typing = isTypingTarget(event.target);
  const inDialog = Boolean(dom.bankDialog.open || dom.libraryDialog.open);

  if (event.code === 'Escape') {
    if (dom.libraryDialog.open) {
      event.preventDefault();
      resetLibrarySearch();
      closeLibrary();
      return;
    }
    if (dom.bankDialog.open) {
      event.preventDefault();
      closeBank();
      return;
    }
    if (dragPaint) {
      dragPaint = null;
      return;
    }
  }

  // V dialogu knihovny funguje mezerník na zaostřené předvolbě a šipky pro pohyb v seznamu.
  if (dom.libraryDialog.open) return;

  if (event.code === 'Space') {
    if (typing) return;
    const target = event.target;
    // Mezerník na zaostřené buňce mřížky přepíná krok, jinde spouští/zastavuje přehrávání.
    if (target instanceof HTMLElement && target.classList.contains('cell')) return;
    if (target instanceof HTMLElement && target.tagName === 'BUTTON') return;
    event.preventDefault();
    togglePlayback();
    return;
  }

  if (typing || inDialog) return;

  if (event.key === '?' || event.code === 'Slash') {
    event.preventDefault();
    openLibrary();
    return;
  }

  const presetMatch = PRESET_NUMBERS.exec(event.code);
  if (presetMatch) {
    const index = Number(presetMatch[1]) - 1;
    if (index < CLASSIC_COUNT) {
      event.preventDefault();
      loadPreset(index, { announce: true });
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Události a inicializace                                            */
/* ------------------------------------------------------------------ */

function bindEvents() {
  // Předvolby
  dom.presetTabs.addEventListener('click', (event) => {
    const btn = event.target.closest?.('.preset-tab');
    if (!btn) return;
    loadPreset(Number(btn.dataset.preset));
  });

  // Mřížka
  dom.trackRows.addEventListener('pointerdown', onCellPointerDown);
  dom.trackRows.addEventListener('click', onTrackRowsClick);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);
  // Kolečko myši při tažení nesmí odstartovat paint útěk mimo mřížku.
  window.addEventListener('blur', () => { dragPaint = null; });

  // Transport
  dom.btnPlay.addEventListener('click', togglePlayback);
  dom.btnStop.addEventListener('click', stopPlayback);

  dom.bpmRange.addEventListener('input', () => setBpm(dom.bpmRange.value));
  dom.bpmInput.addEventListener('input', onBpmInput);
  dom.bpmInput.addEventListener('change', commitBpmInput);
  dom.bpmInput.addEventListener('blur', commitBpmInput);
  dom.bpmInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitBpmInput();
    }
  });
  dom.bpmDown.addEventListener('click', () => nudgeBpm(-1));
  dom.bpmUp.addEventListener('click', () => nudgeBpm(1));
  dom.swingRange.addEventListener('input', onSwingInput);
  dom.volumeRange.addEventListener('input', onVolumeInput);

  // Akce
  dom.btnRandom.addEventListener('click', generateRandom);
  dom.btnSave.addEventListener('click', openBank);
  dom.btnLoad.addEventListener('click', openBank);
  dom.btnExportJson.addEventListener('click', handleExportJson);
  dom.btnImportJson.addEventListener('click', () => dom.fileImport.click());
  dom.fileImport.addEventListener('change', () => {
    const file = dom.fileImport.files && dom.fileImport.files[0];
    dom.fileImport.value = '';
    handleImportFile(file);
  });
  dom.btnWav.addEventListener('click', handleWavExport);

  // Banka
  dom.bankClose.addEventListener('click', closeBank);
  dom.bankDialog.addEventListener('click', (event) => {
    if (event.target === dom.bankDialog) closeBank();
  });
  dom.bankDialog.addEventListener('close', () => setBankStatus(''));
  dom.saveForm.addEventListener('submit', handleSaveSubmit);
  dom.bankList.addEventListener('click', handleBankClick);

  // Knihovna
  dom.btnLibrary.addEventListener('click', openLibrary);
  dom.libraryClose.addEventListener('click', closeLibrary);
  dom.libraryDialog.addEventListener('click', (event) => {
    if (event.target === dom.libraryDialog) closeLibrary();
  });
  dom.libraryDialog.addEventListener('close', resetLibrarySearch);
  dom.librarySearch.addEventListener('input', () => {
    library.query = dom.librarySearch.value;
    renderLibrary();
    dom.libraryList.scrollTop = 0;
  });
  dom.libraryGenres.addEventListener('click', (event) => {
    const chip = event.target.closest?.('.lib-chip');
    if (!chip || !chip.dataset.genre) return;
    library.genre = chip.dataset.genre;
    dom.libraryGenres.querySelectorAll('.lib-chip').forEach((btn) => {
      const active = btn === chip;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    renderLibrary();
    dom.libraryList.scrollTop = 0;
  });
  dom.libraryList.addEventListener('click', (event) => {
    const item = event.target.closest?.('.lib-item');
    if (!item) return;
    selectFromLibrary(Number(item.dataset.preset));
  });
  dom.libraryRandom.addEventListener('click', randomFromLibrary);
  dom.libraryPlay.addEventListener('click', () => {
    togglePlayback();
    syncLibraryPlayButton();
  });

  // Globální
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('pagehide', saveDraft);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveDraft();
  });
  window.addEventListener('resize', () => {
    resizeScope();
    if (!live.playing) drawScopeIdle();
  });
  if ('ResizeObserver' in window && dom.scopeCanvas) {
    const observer = new ResizeObserver(() => {
      resizeScope();
      if (!live.playing) drawScopeIdle();
    });
    observer.observe(dom.scopeCanvas);
  }
}

function init() {
  initState();
  renderPresetTabs();
  renderStepHeads();
  renderTracks();
  syncTransportInputs();
  syncVolumeUI();
  updatePresetUI();
  dom.libraryBadge.textContent = String(PRESETS.length);
  bindEvents();
  drawScopeIdle();
  setTransportUI();
  // Upozorní na novou knihovnu herních předvoleb jen při první návštěvě.
  const LIBRARY_HINT_KEY = 'tiny-synth:library-hint:v1';
  try {
    if (!window.localStorage.getItem(LIBRARY_HINT_KEY)) {
      window.localStorage.setItem(LIBRARY_HINT_KEY, '1');
      window.setTimeout(() => showToast('Novinka: 200 herních předvoleb najdeš v tlačítku „Knihovna“ (nebo klávesou ?).', 'ok'), 900);
    }
  } catch {
    // Bez localStorage naši novinku prostě neukážeme.
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
