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
