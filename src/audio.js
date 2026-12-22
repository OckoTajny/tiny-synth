// Zvukový motor Tiny Synth. Všechno je syntetizované přes Web Audio API –
// žádné externí zvukové soubory, žádné knihovny. Stejný kód pohání živý playback,
// náhled při klikání do mřížky i offline render do WAV.

import {
  DEFAULT_VOLUME,
  SCALE,
  STEP_COUNT,
  TRACKS,
  TRACK_BY_ID,
  clamp,
  noteToFreq,
} from './patterns.js';
import { applyBarOp, expandSong } from './arrangement.js';

export const WAV_TAIL_SECONDS = 2.6;

/* ------------------------------------------------------------------ */
/*  Pomocné časování                                                   */
/* ------------------------------------------------------------------ */

/** Délka jednoho 16. kroku v sekundách. */
export function stepSeconds(bpm) {
  return 60 / (bpm * 4);
}

/**
 * Swing zpozdí liché šestnáctiny. 0 = rovně, 70 = silně šoupané.
 * Maximální posun je 35 % délky kroku, takže skladba nikdy nezačne poskakovat přes sebe.
 */
export function swingOffset(step, stepDur, swing) {
  if (step % 2 === 0) return 0;
  return stepDur * (clamp(swing, 0, 100) / 100) * 0.5;
}

/* ------------------------------------------------------------------ */
/*  Sdílené křivky, šum a impulsní odezva                              */
/* ------------------------------------------------------------------ */

function makeTanhCurve(drive) {
  const size = 2048;
  const curve = new Float32Array(size);
  const norm = Math.tanh(drive);
  for (let i = 0; i < size; i += 1) {
    const x = (i / (size - 1)) * 2 - 1;
    curve[i] = Math.tanh(drive * x) / norm;
  }
  return curve;
}

const DRIVE_CURVE = makeTanhCurve(1.8);
const MASTER_CURVE = makeTanhCurve(1.25);

// Poslední pojistka hned za měkkým saturátorem. Oversampling u WaveShaperu může
// na špičkách přestřelit přes ±1 – tenhle bezoversamplovací čistič to srazí na -0,26 dBFS.
const MASTER_CEILING = 0.97;
const SAFETY_CURVE = (() => {
  const size = 4097;
  const curve = new Float32Array(size);
  for (let i = 0; i < size; i += 1) {
    const x = (i / (size - 1)) * 2 - 1;
    curve[i] = clamp(x, -MASTER_CEILING, MASTER_CEILING);
  }
  return curve;
})();

const noiseCache = new WeakMap();
const reverbCache = new WeakMap();

function getNoiseBuffer(ctx) {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    const length = Math.floor(ctx.sampleRate * 2);
    buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministický pseudonáhodný šum – každé načtení zní stejně.
    let seed = 0x51f15e;
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

function getReverbBuffer(ctx) {
  let buffer = reverbCache.get(ctx);
  if (!buffer) {
    const seconds = 2.2;
    const length = Math.floor(ctx.sampleRate * seconds);
    buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    let seed = 0x7a1c0de;
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        const t = i / length;
        data[i] = white * Math.pow(1 - t, 3.1);
      }
    }
    reverbCache.set(ctx, buffer);
  }
  return buffer;
}

function softClip(ctx) {
  const node = ctx.createWaveShaper();
  node.curve = DRIVE_CURVE;
  node.oversample = '2x';
  return node;
}

function masterClip(ctx) {
  const node = ctx.createWaveShaper();
  node.curve = MASTER_CURVE;
  node.oversample = '2x';
  return node;
}

function safetyClip(ctx) {
  const node = ctx.createWaveShaper();
  node.curve = SAFETY_CURVE;
  node.oversample = 'none';
  return node;
}

/* ------------------------------------------------------------------ */
/*  Mixážní graf                                                       */
/* ------------------------------------------------------------------ */

// Kolik signálu posílá která stopa do prostoru (reverb) a echa (delay).
const TRACK_FX = {
  kick: {},
  snare: { reverb: 0.28 },
  clap: { reverb: 0.4, delay: 0.07 },
  hat: { reverb: 0.05 },
  ohat: { reverb: 0.14 },
  bass: {},
  lead: { reverb: 0.22, delay: 0.26 },
};

export function volumeToGain(volume) {
  return Math.pow(clamp(Number(volume) || 0, 0, 1), 1.35);
}

/**
 * Sestaví kompletní mix: stopy -> sběrnice -> kompresor -> hlasitost -> soft limiter -> výstup.
 * Stejný graf se používá pro živé hraní (s analyzérem pro osciloskop) i pro OfflineAudioContext.
 */
export function createMixGraph(ctx, { bpm = 120, volume = DEFAULT_VOLUME, withAnalyser = false } = {}) {
  const nodes = [];
  const keep = (node) => {
    nodes.push(node);
    return node;
  };

  // Vstup do kompresoru držíme níž, aby měl mastering dost hlavu na špičky i při plném mixu.
  const bus = keep(ctx.createGain());
  bus.gain.value = 0.66;

  const compressor = keep(ctx.createDynamicsCompressor());
  compressor.threshold.value = -15;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;

  const volumeGain = keep(ctx.createGain());
  volumeGain.gain.value = volumeToGain(volume);

  const limiter = keep(masterClip(ctx));
  const safety = keep(safetyClip(ctx));
  const gate = keep(ctx.createGain());
  gate.gain.value = 1;

  bus.connect(compressor);
  compressor.connect(volumeGain);
  volumeGain.connect(limiter);
  limiter.connect(safety);
  safety.connect(gate);

  let analyser = null;
  if (withAnalyser) {
    analyser = keep(ctx.createAnalyser());
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.62;
    gate.connect(analyser);
    analyser.connect(ctx.destination);
  } else {
    gate.connect(ctx.destination);
  }

  // Reverb: syntetická impulsní odezva (žádný soubor).
  const reverbIn = keep(ctx.createGain());
  const reverbTone = keep(ctx.createBiquadFilter());
  reverbTone.type = 'lowpass';
  reverbTone.frequency.value = 5200;
  const convolver = keep(ctx.createConvolver());
  convolver.buffer = getReverbBuffer(ctx);
  const reverbWet = keep(ctx.createGain());
  reverbWet.gain.value = 0.62;
  reverbIn.connect(reverbTone);
  reverbTone.connect(convolver);
  convolver.connect(reverbWet);
  reverbWet.connect(bus);

  // Delay: tečkovaná osmina (3 šestnáctiny) se zpětnou vazbou.
  const delayIn = keep(ctx.createGain());
  const delay = keep(ctx.createDelay(2));
  delay.delayTime.value = clamp(stepSeconds(bpm) * 3, 0.05, 1.9);
  const delayTone = keep(ctx.createBiquadFilter());
  delayTone.type = 'lowpass';
  delayTone.frequency.value = 2500;
  const feedback = keep(ctx.createGain());
  feedback.gain.value = 0.3;
  const delayWet = keep(ctx.createGain());
  delayWet.gain.value = 0.42;
  delayIn.connect(delay);
  delay.connect(delayTone);
  delayTone.connect(feedback);
  feedback.connect(delay);
  delayTone.connect(delayWet);
  delayWet.connect(bus);

  // Výstupy jednotlivých stop + jejich efektové sběrnice.
  const outs = {};
  for (const def of TRACKS) {
    const out = keep(ctx.createGain());
    out.gain.value = 1;
    out.connect(bus);
    outs[def.id] = out;

    const fx = TRACK_FX[def.id] ?? {};
    if (fx.reverb) {
      const send = keep(ctx.createGain());
      send.gain.value = fx.reverb;
      out.connect(send);
      send.connect(reverbIn);
    }
    if (fx.delay) {
      const send = keep(ctx.createGain());
      send.gain.value = fx.delay;
      out.connect(send);
      send.connect(delayIn);
    }
  }

  return {
    ctx,
    bus,
    outs,
    gate,
    analyser,
    delay,
    volumeGain,
    setVolume(nextVolume) {
      volumeGain.gain.setTargetAtTime(volumeToGain(nextVolume), ctx.currentTime, 0.025);
    },
    dispose() {
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Uzel už může být odpojený – není co řešit.
        }
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/*  Jednotlivé nástroje                                                */
/* ------------------------------------------------------------------ */

function noiseSource(ctx) {
  const source = ctx.createBufferSource();
  source.buffer = getNoiseBuffer(ctx);
  source.loop = true;
  return source;
}

/** Krátký šumový impuls přes filtr s exponentialním obalem. */
function noiseBurst(ctx, out, when, { type = 'highpass', freq = 2000, q = 0.8, peak = 0.5, attack = 0.002, decay = 0.12, offset = null } = {}) {
  const source = noiseSource(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, when);
  filter.Q.setValueAtTime(q, when);

  const gain = ctx.createGain();
  const top = Math.max(0.0002, peak);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(top, when + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);

  const startOffset = offset ?? Math.random() * 1.5;
  const length = attack + decay + 0.04;
  source.start(when, startOffset, length);
  source.stop(when + length + 0.01);
}

export function playKick(ctx, dest, when, velocity = 1) {
  const out = ctx.createGain();
  out.gain.value = 0.72 * velocity;
  out.connect(dest);

  // Tělo: sinusovka s rychlým poklesem výšky + jemné saturování pro plnost i na malých bednách.
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(172, when);
  osc.frequency.exponentialRampToValueAtTime(54, when + 0.085);
  osc.frequency.exponentialRampToValueAtTime(43, when + 0.34);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, when);
  env.gain.exponentialRampToValueAtTime(1, when + 0.004);
  env.gain.exponentialRampToValueAtTime(0.38, when + 0.13);
  env.gain.exponentialRampToValueAtTime(0.0001, when + 0.4);

  const drive = softClip(ctx);
  osc.connect(env);
  env.connect(drive);
  drive.connect(out);
  osc.start(when);
  osc.stop(when + 0.43);

  // Klik na začátku – dává kopáku definici.
  const tick = ctx.createOscillator();
  tick.type = 'triangle';
  tick.frequency.setValueAtTime(1100, when);
  tick.frequency.exponentialRampToValueAtTime(160, when + 0.02);
  const tickEnv = ctx.createGain();
  tickEnv.gain.setValueAtTime(0.0001, when);
  tickEnv.gain.exponentialRampToValueAtTime(0.3, when + 0.0015);
  tickEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.028);
  tick.connect(tickEnv);
  tickEnv.connect(out);
  tick.start(when);
  tick.stop(when + 0.035);

  noiseBurst(ctx, out, when, { type: 'highpass', freq: 2300, q: 0.7, peak: 0.12, attack: 0.001, decay: 0.016 });
}

export function playSnare(ctx, dest, when, velocity = 1) {
  const out = ctx.createGain();
  out.gain.value = 2.3 * velocity;
  out.connect(dest);

  noiseBurst(ctx, out, when, { type: 'bandpass', freq: 1900, q: 0.7, peak: 0.95, attack: 0.001, decay: 0.19 });
  noiseBurst(ctx, out, when, { type: 'highpass', freq: 5200, q: 0.7, peak: 0.34, attack: 0.001, decay: 0.1 });

  // Tónová část: dva krátké kmity, které dodají virblu tělo.
  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(205, when);
  body.frequency.exponentialRampToValueAtTime(155, when + 0.09);
  const bodyEnv = ctx.createGain();
  bodyEnv.gain.setValueAtTime(0.0001, when);
  bodyEnv.gain.exponentialRampToValueAtTime(0.62, when + 0.002);
  bodyEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
  body.connect(bodyEnv);
  bodyEnv.connect(out);
  body.start(when);
  body.stop(when + 0.14);

  const ring = ctx.createOscillator();
  ring.type = 'sine';
  ring.frequency.setValueAtTime(340, when);
  ring.frequency.exponentialRampToValueAtTime(268, when + 0.06);
  const ringEnv = ctx.createGain();
  ringEnv.gain.setValueAtTime(0.0001, when);
  ringEnv.gain.exponentialRampToValueAtTime(0.22, when + 0.002);
  ringEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.075);
  ring.connect(ringEnv);
  ringEnv.connect(out);
  ring.start(when);
  ring.stop(when + 0.09);
}

export function playClap(ctx, dest, when, velocity = 1) {
  const out = ctx.createGain();
  out.gain.value = 2.4 * velocity;
  out.connect(dest);

  // Tři krátké prasknutí + delší dozvuk = klasický tleskot.
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1250;
  band.Q.value = 1.05;
  const high = ctx.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 620;
  high.Q.value = 0.7;
  band.connect(high);
  high.connect(out);

  const burst = (start, peak, decay) => {
    const source = noiseSource(ctx);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    source.connect(gain);
    gain.connect(band);
    const length = decay + 0.03;
    source.start(start, Math.random() * 1.4, length);
    source.stop(start + length + 0.01);
  };

  burst(when, 0.62, 0.013);
  burst(when + 0.0105, 0.64, 0.012);
  burst(when + 0.021, 0.66, 0.013);
  burst(when + 0.032, 0.95, 0.22);

  // Vzdušný dozvuk nad tím.
  noiseBurst(ctx, out, when + 0.032, { type: 'bandpass', freq: 1650, q: 0.8, peak: 0.32, attack: 0.003, decay: 0.2 });
}

function playHat(ctx, dest, when, open, velocity = 1) {
  const out = ctx.createGain();
  out.gain.value = (open ? 0.95 : 1.75) * velocity;
  out.connect(dest);

  // Kovový základ: šest neharmonických obdélníků + šum, vše přes ostrý highpass.
  const high = ctx.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 7000;
  high.Q.value = 0.8;
  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 9500;
  presence.Q.value = 1.1;
  presence.gain.value = 6;

  const decay = open ? 0.34 : 0.052;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, when);
  env.gain.exponentialRampToValueAtTime(1, when + 0.001);
  env.gain.exponentialRampToValueAtTime(0.0001, when + 0.001 + decay);

  high.connect(presence);
  presence.connect(env);
  env.connect(out);

  const base = 156;
  const ratios = [2, 3, 4.16, 5.43, 6.79, 8.21];
  const stopAt = when + decay + 0.08;
  for (const ratio of ratios) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(base * ratio, when);
    const oscGain = ctx.createGain();
    oscGain.gain.value = 0.2;
    osc.connect(oscGain);
    oscGain.connect(high);
    osc.start(when);
    osc.stop(stopAt);
  }

  const noise = noiseSource(ctx);
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.4;
  noise.connect(noiseGain);
  noiseGain.connect(high);
  noise.start(when, Math.random() * 1.3, decay + 0.08);
  noise.stop(when + decay + 0.09);
}

export function playClosedHat(ctx, dest, when, velocity = 1) {
  playHat(ctx, dest, when, false, velocity);
}

export function playOpenHat(ctx, dest, when, velocity = 1) {
  playHat(ctx, dest, when, true, velocity);
}

export function playBass(ctx, dest, when, freq, gate, velocity = 1) {
  const out = ctx.createGain();
  out.gain.value = 0.78 * velocity;
  out.connect(dest);

  const gateTime = Math.max(0.08, gate);
  const stopAt = when + gateTime + 0.1;

  // Hlasitostní obálka: rychlý nástup, krátké udržení, čisté uvolnění.
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(0.82, when + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.52, when + Math.min(0.16, gateTime * 0.7));
  amp.gain.setValueAtTime(0.52, when + gateTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + gateTime + 0.055);
  amp.connect(out);

  // Dva low-passy za sebou + saturace = teplý, lehce acidový bas.
  const base = Math.min(520, 190 + freq * 1.6);
  const peak = Math.min(3600, 1250 + freq * 8.5);
  const sustain = Math.min(1000, 320 + freq * 2.4);
  const filterEnd = when + Math.min(0.24, gateTime + 0.04);

  const filterA = ctx.createBiquadFilter();
  filterA.type = 'lowpass';
  filterA.Q.value = 4.6;
  filterA.frequency.setValueAtTime(base, when);
  filterA.frequency.exponentialRampToValueAtTime(peak, when + 0.018);
  filterA.frequency.exponentialRampToValueAtTime(sustain, filterEnd);

  const filterB = ctx.createBiquadFilter();
  filterB.type = 'lowpass';
  filterB.Q.value = 0.7;
  filterB.frequency.setValueAtTime(base * 1.4, when);
  filterB.frequency.exponentialRampToValueAtTime(peak, when + 0.018);
  filterB.frequency.exponentialRampToValueAtTime(sustain * 1.4, filterEnd);

  const drive = softClip(ctx);
  filterA.connect(filterB);
  filterB.connect(drive);
  drive.connect(amp);

  const saw = ctx.createOscillator();
  saw.type = 'sawtooth';
  saw.frequency.setValueAtTime(freq, when);
  saw.detune.value = -4;
  const sawGain = ctx.createGain();
  sawGain.gain.value = 0.5;
  saw.connect(sawGain);
  sawGain.connect(filterA);

  const square = ctx.createOscillator();
  square.type = 'square';
  square.frequency.setValueAtTime(freq, when);
  square.detune.value = 5;
  const squareGain = ctx.createGain();
  squareGain.gain.value = 0.18;
  square.connect(squareGain);
  squareGain.connect(filterA);

  // Čistý suboscilátor jde mimo filtr – drží spodek i při zavřeném filtru.
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(freq, when);
  const subGain = ctx.createGain();
  subGain.gain.value = 0.5;
  sub.connect(subGain);
  subGain.connect(amp);

  for (const osc of [saw, square, sub]) {
    osc.start(when);
    osc.stop(stopAt);
  }
}

export function playLead(ctx, dest, when, freq, gate, velocity = 1) {
  const out = ctx.createGain();
  out.gain.value = 0.85 * velocity;
  out.connect(dest);

  const gateTime = Math.max(0.085, gate);
  const stopAt = when + gateTime + 0.17;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(0.8, when + 0.007);
  amp.gain.exponentialRampToValueAtTime(0.44, when + Math.min(0.2, gateTime * 0.75));
  amp.gain.setValueAtTime(0.44, when + gateTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + gateTime + 0.13);
  amp.connect(out);

  // Jasný pluck: dvě mírně rozladěné pily + obdélník, které přes filtr otevřou a zavřou.
  const base = Math.min(1000, 420 + freq * 0.75);
  const peak = Math.min(5400, 1900 + freq * 4);
  const sustain = Math.min(2600, 900 + freq * 1.2);
  const filterEnd = when + Math.min(0.34, gateTime + 0.14);

  const filterA = ctx.createBiquadFilter();
  filterA.type = 'lowpass';
  filterA.Q.value = 2.4;
  filterA.frequency.setValueAtTime(base, when);
  filterA.frequency.exponentialRampToValueAtTime(peak, when + 0.03);
  filterA.frequency.exponentialRampToValueAtTime(sustain, filterEnd);

  const filterB = ctx.createBiquadFilter();
  filterB.type = 'lowpass';
  filterB.Q.value = 0.7;
  filterB.frequency.setValueAtTime(base * 1.3, when);
  filterB.frequency.exponentialRampToValueAtTime(peak, when + 0.03);
  filterB.frequency.exponentialRampToValueAtTime(sustain, filterEnd);

  filterA.connect(filterB);
  filterB.connect(amp);

  const addVoice = (type, frequency, detune, gainValue, target) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, when);
    osc.detune.value = detune;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    osc.connect(gain);
    gain.connect(target);
    osc.start(when);
    osc.stop(stopAt);
  };

  addVoice('sawtooth', freq, 7, 0.32, filterA);
  addVoice('sawtooth', freq, -7, 0.32, filterA);
  addVoice('square', freq, 0, 0.13, filterA);
  addVoice('triangle', freq / 2, 0, 0.24, amp);
}

/* ------------------------------------------------------------------ */
/*  Plánování kroků                                                    */
/* ------------------------------------------------------------------ */

/** Je stopa slyšet? Sólo má přednost před mute. */
export function isTrackAudible(trackId, audition) {
  const solo = audition?.solo;
  const mute = audition?.mute;
  const hasSolo = solo && (typeof solo.size === 'number' ? solo.size > 0 : solo.length > 0);
  if (hasSolo) return solo.has ? solo.has(trackId) : solo.includes(trackId);
  if (!mute) return true;
  return mute.has ? !mute.has(trackId) : !mute.includes(trackId);
}

/** Ozve se stopa v daném kroku? (nezávisle na mute/solo) */
export function isStepHit(pattern, trackId, step) {
  const def = TRACK_BY_ID[trackId];
  const row = pattern.tracks?.[trackId];
  if (!def || !row) return false;
  return def.melody ? row[step] >= 0 : row[step] === 1;
}

/**
 * Zahraje jeden nástroj. Používá se pro živý playback, náhled i offline render.
 * `noteIndex` je index v pentatonické škále (0 = nejnižší nota).
 */
export function triggerInstrument(ctx, trackId, dest, when, stepDur, noteIndex = -1, gateOverride = null) {
  const def = TRACK_BY_ID[trackId];
  if (!def) return;
  if (def.melody) {
    if (noteIndex < 0 || noteIndex >= SCALE[trackId].length) return;
    const freq = noteToFreq(SCALE[trackId][noteIndex]);
    const defaultGate = stepDur * (trackId === 'bass' ? 0.84 : 0.9);
    const gate = gateOverride ?? defaultGate;
    if (trackId === 'bass') playBass(ctx, dest, when, freq, gate);
    else playLead(ctx, dest, when, freq, gate);
    return;
  }
  switch (trackId) {
    case 'kick':
      playKick(ctx, dest, when);
      break;
    case 'snare':
      playSnare(ctx, dest, when);
      break;
    case 'clap':
      playClap(ctx, dest, when);
      break;
    case 'hat':
      playClosedHat(ctx, dest, when);
      break;
    case 'ohat':
      playOpenHat(ctx, dest, when);
      break;
    default:
      break;
  }
}

/**
 * Naplánuje všechny slyšitelné stopy jednoho kroku.
 * `when` je už posunutý čas podle swingu.
 */
export function scheduleStep(ctx, graph, pattern, step, when, stepDur, audition) {
  for (const def of TRACKS) {
    if (!isTrackAudible(def.id, audition)) continue;
    const dest = graph.outs[def.id];
    if (!dest) continue;
    if (def.melody) {
      const noteIndex = pattern.tracks[def.id][step];
      if (noteIndex >= 0) triggerInstrument(ctx, def.id, dest, when, stepDur, noteIndex);
    } else if (pattern.tracks[def.id][step] === 1) {
      triggerInstrument(ctx, def.id, dest, when, stepDur, -1);
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Offline render a WAV                                                   */
/* ------------------------------------------------------------------ */

/** Zakóduje stereo kanály (Float32Array) do 16bitového WAV (PCM). */
function encodeWavChannels(left, right, sampleRate) {
  const channels = 2;
  const frames = left.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeText = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);

  const clampSample = (value) => Math.max(-1, Math.min(1, value));

  let offset = 44;
  for (let i = 0; i < frames; i += 1) {
    const l = clampSample(left[i]);
    const r = clampSample(right[i]);
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    offset += 2;
    view.setInt16(offset, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/** Zakóduje AudioBuffer do 16bitového stereo WAV (PCM). */
export function encodeWav(audioBuffer) {
  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;
  return encodeWavChannels(left, right, audioBuffer.sampleRate);
}

/**
 * Vykreslí jeden průchod patternu (16 kroků + dozvuk) offline a vrátí WAV jako Blob.
 * Respektuje mute/solo i aktuální hlasitost.
 */
export async function renderPatternToWav(pattern, audition, volume = DEFAULT_VOLUME) {
  const OfflineCtor = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineCtor) {
    throw new Error('Tento prohlížeč neumí offline render zvuku (OfflineAudioContext).');
  }

  const sampleRate = 44100;
  const stepDur = stepSeconds(pattern.bpm);
  const start = 0.02;
  const total = start + stepDur * STEP_COUNT + WAV_TAIL_SECONDS;
  const frames = Math.ceil(total * sampleRate);

  const offline = new OfflineCtor(2, frames, sampleRate);
  const graph = createMixGraph(offline, { bpm: pattern.bpm, volume });

  for (let step = 0; step < STEP_COUNT; step += 1) {
    const when = start + step * stepDur + swingOffset(step, stepDur, pattern.swing);
    scheduleStep(offline, graph, pattern, step, when, stepDur, audition);
  }

  // Plynulé doznění na konci, aby WAV nekončil lupnutím.
  const fadeStart = start + stepDur * STEP_COUNT + WAV_TAIL_SECONDS - 0.4;
  graph.gate.gain.setValueAtTime(1, fadeStart);
  graph.gate.gain.linearRampToValueAtTime(0, total - 0.02);

  const rendered = await offline.startRendering();
  return {
    blob: encodeWav(rendered),
    duration: total,
    sampleRate,
  };
}

// Dozvuk a echo jednoho taktu se musí vejít do tohoto okna, aby šly takty skládat za sebe.
const SONG_BAR_TAIL_SECONDS = 2.8;

/** Vykreslí jeden takt (16 kroků + dozvuk) offline. */
async function renderBarVariant(OfflineCtor, pattern, op, audition, volume, sampleRate) {
  const stepDur = stepSeconds(pattern.bpm);
  const barDur = stepDur * STEP_COUNT;
  const total = barDur + SONG_BAR_TAIL_SECONDS;
  const frames = Math.ceil(total * sampleRate);

  const offline = new OfflineCtor(2, frames, sampleRate);
  const graph = createMixGraph(offline, { bpm: pattern.bpm, volume });
  const tracks = applyBarOp(pattern, op);

  for (let step = 0; step < STEP_COUNT; step += 1) {
    const when = step * stepDur + swingOffset(step, stepDur, pattern.swing);
    scheduleStep(offline, graph, { tracks }, step, when, stepDur, audition);
  }

  // Dozvuk na konci taktu plynule utlumíme, aby při vrstvení taktů nic neluplo.
  const fadeStart = Math.max(0, total - 0.35);
  graph.gate.gain.setValueAtTime(1, fadeStart);
  graph.gate.gain.linearRampToValueAtTime(0, total - 0.02);

  return offline.startRendering();
}

/**
 * Vykreslí celou aranžovanou skladbu (všechny části a takty) offline do WAV.
 * Délka souboru přesně odpovídá délce skladby při jejím BPM (aspoň 3 minuty) –
 * na konci je jen krátké plynulé doznění, žádné ticho navíc.
 * Respektuje mute/solo i aktuální hlasitost.
 *
 * Aby byl render rychlý, každá použitá variace taktu se vykreslí jen jednou
 * (s dozvukem přes okraj) a do výsledku se pak vrství na správná místa.
 */
export async function renderSongToWav(pattern, arrangement, audition, volume = DEFAULT_VOLUME) {
  const OfflineCtor = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineCtor) {
    throw new Error('Tento prohlížeč neumí offline render zvuku (OfflineAudioContext).');
  }

  const expanded = expandSong(pattern, arrangement);
  const sampleRate = 44100;
  const stepDur = stepSeconds(pattern.bpm);
  const barDur = stepDur * STEP_COUNT;
  const total = expanded.totalBars * barDur;
  const frames = Math.ceil(total * sampleRate);

  // 1. Vykreslit každou použitou variaci taktu jednou.
  const variants = new Map();
  for (const bar of expanded.bars) {
    if (!variants.has(bar.op)) {
      variants.set(bar.op, await renderBarVariant(OfflineCtor, pattern, bar.op, audition, volume, sampleRate));
    }
  }

  // 2. Poskládat skladbu: takt za taktem, dozvuk se přelévá do dalších taktů.
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let barIndex = 0; barIndex < expanded.bars.length; barIndex += 1) {
    const buffer = variants.get(expanded.bars[barIndex].op);
    const channelL = buffer.getChannelData(0);
    const channelR = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : channelL;
    const offset = Math.round(barIndex * barDur * sampleRate);
    const limit = Math.min(buffer.length, frames - offset);
    for (let i = 0; i < limit; i += 1) {
      left[offset + i] += channelL[i];
      right[offset + i] += channelR[i];
    }
  }

  // 3. Plynulé doznění posledních 0,35 s a měkký strop proti přetečení.
  const fadeFrames = Math.min(frames, Math.round(0.35 * sampleRate));
  for (let i = 0; i < fadeFrames; i += 1) {
    const gain = i / fadeFrames;
    const index = frames - fadeFrames + i;
    left[index] *= gain;
    right[index] *= gain;
  }
  for (let i = 0; i < frames; i += 1) {
    left[i] = clamp(left[i], -0.97, 0.97);
    right[i] = clamp(right[i], -0.97, 0.97);
  }

  return {
    blob: encodeWavChannels(left, right, sampleRate),
    duration: total,
    sampleRate,
    bars: expanded.totalBars,
    variants: variants.size,
  };
}
