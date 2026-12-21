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

