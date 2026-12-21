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

