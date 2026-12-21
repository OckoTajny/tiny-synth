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

