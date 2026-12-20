// Camar Courier — Archipelago Run. Screen flow, the frame loop, particles
// and sound wiring around the flight model in state.js.

import { createGame, updateFlight, objective } from './state.js';
import { renderScene, makeCamera } from './render.js';
import { drawHUD, drawTitle, drawBrief, drawPause, drawResult, drawOver } from './hud.js';
import { createInput } from './input.js';
import { ensureAudio, setEngine, setMuted, isMuted, sfx } from './audio.js';
import { setupShot } from './shots.js';
import { clamp } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 1;
const shotName = params.get('shot');

let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let unlocked = 0;
try { unlocked = clamp(Number(localStorage.getItem('camar-unlocked')) || 0, 0, 2); } catch { /* private mode */ }

let screen = 'title'; // title | brief | fly | pause | help
let game = createGame(0, seed);
let cam = makeCamera();
let buttons = [];
let particles = [];
let titleT = Math.random() * 40;
let stallBeepT = 0;
let statusT = 0;

if (shotName) {
  game = setupShot(shotName, seed);
  screen = 'shot';
  cam = makeCamera();
  cam.heading = game.plane.heading;
  cam.x = game.plane.x - Math.sin(cam.heading) * 36;
  cam.y = game.plane.y + 11.5;
  cam.z = game.plane.z - Math.cos(cam.heading) * 36;
  if (shotName === 'ring' || shotName === 'start') burst(game.world.rings[game.ringIdx], 26, '#ffd34d');
}

function burst(at, n, colour) {
  if (!at) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    particles.push({
      x: at.x + Math.cos(a) * 6, y: at.y + Math.sin(a) * 6, z: at.z,
      vx: Math.cos(a) * 9, vy: Math.sin(a) * 9 + 3, vz: (Math.random() - 0.5) * 8,
      life: 1.1, maxLife: 1.1, size: 1.5, colour: i % 3 ? colour : '#ffffff',
    });
  }
}

function spawnPuff() {
  const p = game.plane;
  const ground = game.world.heightAt(p.x, p.z);
  if (p.onGround && p.speed > 12) {
    particles.push({
      x: p.x - Math.sin(p.heading) * 6, y: p.y - 1.2, z: p.z - Math.cos(p.heading) * 6,
      vx: (Math.random() - 0.5) * 3, vy: 1.6, vz: (Math.random() - 0.5) * 3,
      life: 0.8, maxLife: 0.8, size: 1.7, colour: 'rgba(216,196,160,0.9)',
    });
  } else if (!p.onGround && ground < 1 && p.y < 16 && p.speed > 30) {
    particles.push({
      x: p.x, y: 1, z: p.z,
      vx: (Math.random() - 0.5) * 6, vy: 4 + Math.random() * 4, vz: (Math.random() - 0.5) * 6,
      life: 0.7, maxLife: 0.7, size: 1.3, colour: 'rgba(220,245,255,0.95)',
    });
  } else if (p.throttle > 0.55 && p.speed < 34) {
    particles.push({
      x: p.x - Math.sin(p.heading) * 8, y: p.y - 0.8, z: p.z - Math.cos(p.heading) * 8,
      vx: -Math.sin(p.heading) * 5, vy: 0.8, vz: -Math.cos(p.heading) * 5,
      life: 0.9, maxLife: 0.9, size: 1.15, colour: 'rgba(240,244,248,0.9)',
    });
  }
}

function startMission(idx, toBrief = true) {
  game = createGame(idx, seed);
  cam = makeCamera();
  particles = [];
  screen = toBrief ? 'brief' : 'fly';
  if (!toBrief) game.phase = 'fly';
  status.textContent = `${game.mission.name}: ${game.mission.from} to ${game.mission.to}.`;
}

function handleButton(id) {
  ensureAudio();
  sfx.click();
  if (id.startsWith('mission-')) {
    const idx = Number(id.slice(8));
    if (idx <= unlocked) startMission(idx);
  } else if (id === 'fly') {
    game.phase = 'fly';
    screen = 'fly';
    game.message = 'Full throttle — SHIFT!';
    game.messageT = 3;
  } else if (id === 'menu') {
    screen = 'title';
    game = createGame(0, seed);
    cam = makeCamera();
    setEngine(0, 0, false);
  } else if (id === 'resume') screen = 'fly';
  else if (id === 'restart' || id === 'again') startMission(game.mission.id, false);
  else if (id === 'next') startMission(Math.min(2, game.mission.id + 1));
}

const input = createInput(canvas, (action) => {
  if (screen === 'shot') return;
  ensureAudio();
  if (action === 'mute') { setMuted(!isMuted()); return; }
  if (action === 'pause') {
    if (screen === 'fly' && game.phase === 'fly') { screen = 'pause'; setEngine(0, 0, false); }
    else if (screen === 'pause' || screen === 'help') screen = 'fly';
  } else if (action === 'help') {
    if (screen === 'fly' && game.phase === 'fly') { screen = 'help'; setEngine(0, 0, false); }
    else if (screen === 'help') screen = 'fly';
    else if (screen === 'title') { screen = 'help'; }
  } else if (action === 'restart') {
    if (screen === 'fly' || screen === 'pause' || screen === 'help') startMission(game.mission.id, false);
  } else if (action === 'confirm') {
    if (screen === 'title') startMission(Math.min(unlocked, 2));
    else if (screen === 'brief') handleButton('fly');
    else if (screen === 'fly' && game.phase === 'result') handleButton(game.mission.id < 2 ? 'next' : 'again');
    else if (screen === 'fly' && game.phase === 'over') handleButton('again');
  } else if (action.startsWith('mission-') && screen === 'title') {
    handleButton(action);
  }
});

function drainEvents() {
  for (const ev of game.events) {
    if (ev.type === 'ring') { sfx.ring(ev.centre); burst(ev, 34, '#ffd34d'); }
    else if (ev.type === 'miss') sfx.miss();
    else if (ev.type === 'thud') { sfx.thud(ev.hard); burst(game.plane, ev.hard ? 22 : 10, '#d8c4a0'); }
    else if (ev.type === 'splash') { sfx.splash(); burst(game.plane, 40, '#cdeffd'); }
    else if (ev.type === 'crash') { sfx.crash(); burst(game.plane, 42, '#ff9a5c'); }
    else if (ev.type === 'win') {
      sfx.win();
      burst(game.plane, 60, '#5dff8f');
      const next = Math.min(2, game.mission.id + 1);
      if (next > unlocked) {
        unlocked = next;
        try { localStorage.setItem('camar-unlocked', String(unlocked)); } catch { /* ignore */ }
      }
      status.textContent = `Delivered! Score ${game.landing.total}, ${game.landing.stars} stars.`;
    }
  }
  game.events.length = 0;
}

// The title backdrop: Camar-1 circling the home island on autopilot.
function titleFlight(dt) {
  titleT += dt;
  const p = game.plane;
  const a = titleT * 0.085;
  const r = 640;
  p.x = Math.sin(a) * r;
  p.z = -60 + Math.cos(a) * r;
  p.y = 196 + Math.sin(titleT * 0.35) * 14;
  p.heading = a + Math.PI / 2 + Math.PI; // tangent, nose into the turn
  p.heading = Math.atan2(Math.cos(a), -Math.sin(a));
  p.bank = 0.34;
  p.pitch = 0.02;
  p.speed = 52;
  p.throttle = 0.7;
  p.onGround = false;
  game.trail.push({ x: p.x, y: p.y - 0.6, z: p.z });
  if (game.trail.length > 70) game.trail.shift();
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const t = screen === 'shot' ? 12.3 : now / 1000;

  const click = input.consumeClick();
  if (click && screen !== 'shot') {
    const hit = buttons.find((b) => click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h);
    if (hit) handleButton(hit.id);
    else ensureAudio();
  }

  if (screen === 'title') titleFlight(dt);
  else if (screen === 'fly' && game.phase === 'fly') {
    const controls = input.poll();
    const steps = 2;
    for (let i = 0; i < steps; i++) updateFlight(game, controls, dt / steps);
    drainEvents();
    spawnPuff();
    setEngine(game.plane.throttle, game.plane.speed, game.fuel > 0 || game.plane.throttle > 0.02);
    if (game.plane.stall) {
      stallBeepT -= dt;
      if (stallBeepT <= 0) { sfx.stall(); stallBeepT = 0.55; }
    }
    statusT -= dt;
    if (statusT <= 0) {
      statusT = 4;
      const obj = objective(game);
      status.textContent = `${obj.label}, ${Math.round(Math.hypot(obj.x - game.plane.x, obj.z - game.plane.z))} metres. Altitude ${Math.round(game.plane.y)} metres.`;
    }
  } else if (screen === 'fly') {
    drainEvents();
    setEngine(0, game.plane.speed * 0.4, false);
  }

  // Particles drift and fade (frozen in shot mode for a clean still).
  if (screen !== 'shot') {
    for (const pt of particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      pt.vy -= 5.5 * dt;
    }
    particles = particles.filter((pt) => pt.life > 0);
  }

  const { project } = renderScene(ctx, W, H, game, cam, t, particles);
  buttons = [];
  if (screen === 'shot') {
    if (game.phase === 'result') buttons = drawResult(ctx, W, H, game, null, t);
    else drawHUD(ctx, W, H, game, t, project);
  } else if (screen === 'title') {
    buttons = drawTitle(ctx, W, H, input.mouse, t, unlocked, isMuted());
  } else if (screen === 'brief') {
    buttons = drawBrief(ctx, W, H, game, input.mouse, t);
  } else if (screen === 'pause' || screen === 'help') {
    drawHUD(ctx, W, H, game, t, project);
    buttons = drawPause(ctx, W, H, input.mouse, t, screen === 'help');
  } else if (screen === 'fly') {
    if (game.phase === 'result') buttons = drawResult(ctx, W, H, game, input.mouse, t);
    else if (game.phase === 'over') buttons = drawOver(ctx, W, H, game, input.mouse, t);
    else drawHUD(ctx, W, H, game, t, project);
  }
  window.__camarReady = true;
}
requestAnimationFrame(frame);
