// Every sound is synthesized with WebAudio — no audio files, no network.
// The engine is a sawtooth putter through a low-pass filter plus filtered
// noise for wind; both track throttle and airspeed while you fly.

let ctx = null;
let master = null;
let engineOsc = null, engineGain = null, engineFilter = null;
let windGain = null, windFilter = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(ctx.destination);

  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  const sub = ctx.createOscillator();
  sub.type = 'square';
  sub.frequency.value = 28;
  engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter);
  sub.connect(engineFilter);
  engineFilter.connect(engineGain).connect(master);
  engineOsc.start();
  sub.start();
  engineOsc._sub = sub;

  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 700;
  windFilter.Q.value = 0.6;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  noise.connect(windFilter).connect(windGain).connect(master);
  noise.start();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.8;
}
export const isMuted = () => muted;

export function setEngine(throttle, speed, running) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = running ? 0.25 + throttle * 0.75 : 0;
  engineOsc.frequency.setTargetAtTime(48 + rpm * 105, t, 0.08);
  engineOsc._sub.frequency.setTargetAtTime(24 + rpm * 52, t, 0.08);
  engineFilter.frequency.setTargetAtTime(300 + rpm * 900, t, 0.1);
  engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.075 : 0, t, 0.12);
  windFilter.frequency.setTargetAtTime(450 + speed * 11, t, 0.15);
  windGain.gain.setTargetAtTime(Math.min(0.14, speed * 0.0016), t, 0.15);
}

function tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slideTo = null) {
  if (!ctx) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  click: () => tone(660, 0.07, 'triangle', 0.1),
  ring: (centre) => {
    tone(880, 0.35, 'sine', 0.18);
    tone(1318, 0.45, 'sine', 0.16, 0.07);
    if (centre > 0.8) tone(1760, 0.6, 'sine', 0.15, 0.15);
  },
  miss: () => tone(300, 0.3, 'triangle', 0.1, 0, 210),
  thud: (hard) => { tone(hard ? 70 : 95, 0.28, 'sine', hard ? 0.34 : 0.2, 0, 42); },
  splash: () => { tone(420, 0.7, 'sine', 0.16, 0, 90); tone(180, 0.9, 'triangle', 0.14, 0.05, 60); },
  crash: () => { tone(120, 0.9, 'sawtooth', 0.22, 0, 34); tone(60, 1.1, 'sine', 0.34, 0, 30); },
  stall: () => tone(1180, 0.12, 'square', 0.045),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.17, i * 0.13)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.55, 'triangle', 0.15, i * 0.18)),
};
