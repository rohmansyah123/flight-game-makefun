// Cockpit instruments and every screen: compass tape, speed and altitude
// tapes, an artificial horizon, dial gauges, a minimap, the objective arrow,
// plus title, briefing, pause, help, result and game-over panels.

import { clamp, lerp } from './random.js';
import { MISSIONS } from './world.js';
import { objective, windAt } from './state.js';

const INK = '#eaf6ff';
const DIM = 'rgba(210,235,250,0.78)';
const PANEL = 'rgba(10,32,48,0.72)';
const GOLD = '#ffc21f';
const TEAL = '#2fd4c4';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, r = 14) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(140,210,240,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(ctx, str, x, y, size, colour = INK, align = 'left', weight = 600) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawButton(ctx, b, mouse, t) {
  const hover = mouse && mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;
  rr(ctx, b.x, b.y, b.w, b.h, 12);
  const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  if (b.primary) { grad.addColorStop(0, hover ? '#ffd34d' : '#ffc21f'); grad.addColorStop(1, hover ? '#f5a623' : '#e8940f'); }
  else { grad.addColorStop(0, hover ? 'rgba(46,110,150,0.95)' : 'rgba(24,66,96,0.92)'); grad.addColorStop(1, 'rgba(14,44,68,0.94)'); }
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = b.primary ? 'rgba(255,240,190,0.9)' : 'rgba(140,210,240,0.55)';
  ctx.lineWidth = hover ? 2.4 : 1.4; ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.size || 19, b.primary ? '#4a2f00' : INK, 'center', 800);
  if (b.sub) text(ctx, b.sub, b.x + b.w / 2, b.y + b.h - 13, 12.5, b.primary ? 'rgba(74,47,0,0.75)' : DIM, 'center', 600);
  return hover;
}

const compassName = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function drawHUD(ctx, W, H, game, t, project) {
  const p = game.plane, m = game.mission;
  const u = H / 720;
  const knots = Math.round(p.speed * 1.944);
  const altFt = Math.max(0, Math.round((p.y - 7) * 3.281));
  const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;

  // Objective card, top-left.
  const obj = objective(game);
  const objDist = Math.hypot(obj.x - p.x, obj.z - p.z);
  panel(ctx, 16 * u, 14 * u, 336 * u, 86 * u);
  text(ctx, `${m.name} · ${m.from} → ${m.to}`, 32 * u, 36 * u, 15.5 * u, GOLD, 'left', 800);
  text(ctx, `◎ ${obj.label}   ${objDist > 1000 ? (objDist / 1000).toFixed(1) + ' km' : Math.round(objDist) + ' m'}`, 32 * u, 60 * u, 16 * u);
  const wind = windAt(game, game.time);
  text(ctx, `Score ${game.ringScore}   ⏱ ${fmtTime(game.time)} / par ${fmtTime(m.par)}   wind ${Math.round(wind.strength * 1.944)} kt`, 32 * u, 83 * u, 13.5 * u, DIM);

  // Compass tape, top-centre.
  const cw = 340 * u, cx0 = W / 2 - cw / 2;
  panel(ctx, cx0, 14 * u, cw, 44 * u, 10);
  ctx.save();
  rr(ctx, cx0 + 4, 16 * u, cw - 8, 40 * u, 8); ctx.clip();
  for (let d = -60; d <= 60; d += 15) {
    const deg = Math.round((headingDeg + d) / 15) * 15;
    const x = W / 2 + (deg - headingDeg) * (cw / 130);
    const norm = ((deg % 360) + 360) % 360;
    ctx.strokeStyle = 'rgba(200,235,255,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x, 46 * u); ctx.lineTo(x, (norm % 45 === 0 ? 34 : 40) * u); ctx.stroke();
    if (norm % 45 === 0) text(ctx, compassName(norm), x, 27 * u, 15 * u, norm === 0 ? GOLD : INK, 'center', 800);
    else if (norm % 30 === 0) text(ctx, String(norm / 10).padStart(2, '0'), x, 27 * u, 11.5 * u, DIM, 'center', 600);
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7 * u, 58 * u); ctx.lineTo(W / 2 + 7 * u, 58 * u); ctx.lineTo(W / 2, 47 * u);
  ctx.closePath(); ctx.fill();
  text(ctx, `${String(Math.round(headingDeg)).padStart(3, '0')}°`, W / 2, 70 * u, 14 * u, INK, 'center', 800);

  drawMinimap(ctx, W, H, game, u);
  drawTape(ctx, 18 * u, H * 0.30, 76 * u, H * 0.34, knots, 10, 'KT', '#2fd4c4', u, (v) => v);
  drawTape(ctx, W - 94 * u, H * 0.30, 76 * u, H * 0.34, altFt, 100, 'FT', GOLD, u, (v) => v);
  drawObjectiveMarker(ctx, W, H, game, obj, objDist, project, t, u);
  drawCockpit(ctx, W, H, game, u, knots, altFt, t);

  if (game.messageT > 0 && game.message) {
    ctx.globalAlpha = clamp(game.messageT, 0, 1);
    const w = Math.min(W * 0.8, game.message.length * 11 * u + 56 * u);
    panel(ctx, W / 2 - w / 2, 92 * u, w, 42 * u, 21 * u);
    text(ctx, game.message, W / 2, 114 * u, 18 * u, '#fff3c4', 'center', 750);
    ctx.globalAlpha = 1;
  }
  if (game.warn && Math.sin(t * 9) > -0.35) {
    const w = game.warn.length * 13 * u + 60 * u;
    rr(ctx, W / 2 - w / 2, H * 0.60, w, 44 * u, 10);
    ctx.fillStyle = 'rgba(150,22,22,0.85)'; ctx.fill();
    ctx.strokeStyle = '#ff8a7a'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, `⚠ ${game.warn}`, W / 2, H * 0.60 + 23 * u, 19 * u, '#ffe9e4', 'center', 850);
  }
  if (p.onGround && game.phase === 'fly' && game.time < 14 && p.speed < 32) {
    text(ctx, 'Hold SHIFT for full throttle · pull ↑ past 60 kt to lift off', W / 2, H - 148 * u, 16.5 * u, 'rgba(255,243,196,0.95)', 'center', 700);
  }
}

function drawTape(ctx, x, y, w, h, value, step, unit, colour, u, fmt) {
  panel(ctx, x, y, w, h, 10);
  ctx.save();
  rr(ctx, x + 3, y + 3, w - 6, h - 6, 8); ctx.clip();
  const pxPer = (h * 0.42) / (step * 2);
  const base = Math.round(value / step) * step;
  for (let d = -3; d <= 3; d++) {
    const v = base + d * step;
    if (v < 0) continue;
    const yy = y + h / 2 - (v - value) * pxPer;
    ctx.strokeStyle = 'rgba(200,235,255,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + w - 16 * u, yy); ctx.lineTo(x + w - 6 * u, yy); ctx.stroke();
    text(ctx, String(fmt(v)), x + w - 20 * u, yy, 13 * u, DIM, 'right', 650);
  }
  ctx.restore();
  rr(ctx, x + 5 * u, y + h / 2 - 17 * u, w - 10 * u, 34 * u, 7);
  ctx.fillStyle = 'rgba(6,26,40,0.92)'; ctx.fill();
  ctx.strokeStyle = colour; ctx.lineWidth = 1.8; ctx.stroke();
  text(ctx, String(value), x + w / 2, y + h / 2 - 4 * u, 19 * u, colour, 'center', 850);
  text(ctx, unit, x + w / 2, y + h / 2 + 11 * u, 10.5 * u, DIM, 'center', 700);
}

function drawMinimap(ctx, W, H, game, u) {
  const r = 78 * u, cx = W - r - 18 * u, cy = r + 16 * u;
  const world = game.world, p = game.plane;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = 'rgba(12,64,96,0.78)'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,210,240,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, 7); ctx.clip();
  const scale = (r * 2) / (game.mission.dist * 1.5);
  const mx = (x) => cx + (x - game.mission.destX / 2) * scale;
  const mz = (z) => cy - (z - game.mission.dist / 2) * scale;
  for (const isl of world.islands) {
    if (isl.far) continue;
    ctx.fillStyle = 'rgba(238,217,164,0.55)';
    ctx.beginPath(); ctx.arc(mx(isl.x), mz(isl.z), Math.max(3, isl.r * scale * 1.1), 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(92,180,96,0.88)';
    ctx.beginPath(); ctx.arc(mx(isl.x), mz(isl.z), Math.max(2.2, isl.r * scale * 0.82), 0, 7); ctx.fill();
  }
  // Route line through the rings.
  ctx.strokeStyle = 'rgba(255,194,31,0.55)'; ctx.lineWidth = 1.8; ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(mx(world.startRw.x), mz(world.startRw.z));
  for (const ring of world.rings) ctx.lineTo(mx(ring.x), mz(ring.z));
  ctx.lineTo(mx(world.destRw.x), mz(world.destRw.z));
  ctx.stroke(); ctx.setLineDash([]);
  world.rings.forEach((ring, i) => {
    ctx.fillStyle = ring.passed ? '#5dff8f' : i === game.ringIdx ? GOLD : 'rgba(140,220,255,0.9)';
    ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), i === game.ringIdx ? 4.6 * u : 3.2 * u, 0, 7); ctx.fill();
  });
  for (const rw of [world.startRw, world.destRw]) {
    ctx.save();
    ctx.translate(mx(rw.x), mz(rw.z));
    ctx.rotate(rw.heading);
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(-2.2 * u, -11 * u, 4.4 * u, 22 * u);
    ctx.restore();
  }
  // The plane.
  ctx.save();
  ctx.translate(mx(p.x), mz(p.z));
  ctx.rotate(p.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -8 * u); ctx.lineTo(5.5 * u, 6 * u); ctx.lineTo(0, 3 * u); ctx.lineTo(-5.5 * u, 6 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#0e7d8c'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N', cx, cy - r + 13 * u, 14 * u, GOLD, 'center', 850);
}

function drawObjectiveMarker(ctx, W, H, game, obj, dist, project, t, u) {
  const pr = project(obj.x, obj.y, obj.z);
  const label = dist > 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
  if (pr && pr.x > 30 && pr.x < W - 30 && pr.y > 30 && pr.y < H - 150 * u) {
    const s = (13 + Math.sin(t * 4) * 2) * u;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(pr.x, pr.y - s); ctx.lineTo(pr.x + s, pr.y); ctx.lineTo(pr.x, pr.y + s); ctx.lineTo(pr.x - s, pr.y);
    ctx.closePath(); ctx.stroke();
    text(ctx, label, pr.x, pr.y + s + 14 * u, 14 * u, '#fff3c4', 'center', 800);
    return;
  }
  // Off-screen: an arrow pinned to the edge, pointing the way.
  const p = game.plane;
  const bearing = Math.atan2(obj.x - p.x, obj.z - p.z);
  let rel = bearing - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const ex = W / 2 + Math.sin(rel) * W * 0.40;
  const ey = H * 0.44 - Math.cos(rel) * H * 0.30 + (Math.abs(rel) > 2.4 ? H * 0.22 : 0);
  ctx.save();
  ctx.translate(clamp(ex, 56 * u, W - 56 * u), clamp(ey, 120 * u, H - 190 * u));
  ctx.rotate(rel);
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(0, -22 * u); ctx.lineTo(13 * u, 12 * u); ctx.lineTo(0, 4 * u); ctx.lineTo(-13 * u, 12 * u);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, label, clamp(ex, 56 * u, W - 56 * u), clamp(ey, 120 * u, H - 190 * u) + 32 * u, 14 * u, '#fff3c4', 'center', 800);
}

function dial(ctx, cx, cy, r, frac, colour, label, value, u) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = '#0d2436'; ctx.fill();
  ctx.strokeStyle = 'rgba(150,215,245,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(210,240,255,0.8)'; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 3.4 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#eaf6ff';
  ctx.beginPath(); ctx.arc(cx, cy, 4 * u, 0, 7); ctx.fill();
  text(ctx, value, cx, cy + r * 0.48, 14.5 * u, INK, 'center', 850);
  text(ctx, label, cx, cy + r + 13 * u, 10.5 * u, DIM, 'center', 700);
}

function drawCockpit(ctx, W, H, game, u, knots, altFt, t) {
  const p = game.plane;
  const pw = Math.min(800 * u, W * 0.78), ph = 128 * u;
  const x = W / 2 - pw / 2, y = H - ph - 10 * u;
  rr(ctx, x, y, pw, ph, 20 * u);
  const grad = ctx.createLinearGradient(0, y, 0, y + ph);
  grad.addColorStop(0, 'rgba(24,48,66,0.92)');
  grad.addColorStop(1, 'rgba(8,24,38,0.96)');
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = 'rgba(150,215,245,0.5)'; ctx.lineWidth = 1.8; ctx.stroke();
  // Rivets.
  ctx.fillStyle = 'rgba(190,225,245,0.5)';
  for (const [rx, ry] of [[16, 14], [pw / u - 16, 14], [16, 114], [pw / u - 16, 114]]) {
    ctx.beginPath(); ctx.arc(x + rx * u, y + ry * u, 3 * u, 0, 7); ctx.fill();
  }

  const cy = y + 56 * u;
  dial(ctx, x + pw * 0.13, cy, 42 * u, knots / 180, TEAL, 'AIRSPEED KT', String(knots), u);
  // Artificial horizon.
  const hx = x + pw * 0.335, hr = 44 * u;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, cy, hr, 0, 7); ctx.clip();
  ctx.translate(hx, cy);
  ctx.rotate(-p.bank);
  const pitchPx = clamp(p.pitch, -0.6, 0.6) * hr * 1.15;
  ctx.fillStyle = '#3d9bd6'; ctx.fillRect(-hr * 1.6, -hr * 1.6 + pitchPx, hr * 3.2, hr * 1.6);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-hr * 1.6, pitchPx, hr * 3.2, hr * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-hr * 1.6, pitchPx); ctx.lineTo(hr * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6;
  for (const d of [-24, -12, 12, 24]) {
    const wHalf = (Math.abs(d) === 12 ? 17 : 10) * u;
    ctx.beginPath(); ctx.moveTo(-wHalf, pitchPx + d * u); ctx.lineTo(wHalf, pitchPx + d * u); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(hx, cy, hr, 0, 7);
  ctx.strokeStyle = 'rgba(150,215,245,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4 * u; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - 30 * u, cy); ctx.lineTo(hx - 10 * u, cy); ctx.lineTo(hx - 10 * u, cy + 7 * u);
  ctx.moveTo(hx + 30 * u, cy); ctx.lineTo(hx + 10 * u, cy); ctx.lineTo(hx + 10 * u, cy + 7 * u);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(hx, cy, 3.4 * u, 0, 7); ctx.fill();
  text(ctx, 'ATTITUDE', hx, cy + hr + 13 * u, 10.5 * u, DIM, 'center', 700);

  dial(ctx, x + pw * 0.545, cy, 42 * u, (altFt % 1000) / 1000, GOLD, 'ALTITUDE FT', String(altFt), u);

  // Throttle + fuel + vertical speed stack.
  const bx = x + pw * 0.665, bw = pw * 0.20;
  const bar = (yy, frac, colour, label, val) => {
    text(ctx, label, bx, yy - 2 * u, 11 * u, DIM, 'left', 750);
    text(ctx, val, bx + bw, yy - 2 * u, 12 * u, INK, 'right', 800);
    rr(ctx, bx, yy + 6 * u, bw, 11 * u, 5 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    rr(ctx, bx, yy + 6 * u, Math.max(8 * u, bw * clamp(frac, 0, 1)), 11 * u, 5 * u);
    ctx.fillStyle = colour; ctx.fill();
  };
  bar(y + 22 * u, p.throttle, '#ff8a3c', 'THROTTLE', `${Math.round(p.throttle * 100)}%`);
  bar(y + 58 * u, game.fuel / 100, game.fuel < 20 ? '#ff5a4a' : '#5dff8f', 'FUEL', `${Math.round(game.fuel)}%`);
  const vsFpm = Math.round(p.vs * 196.85);
  bar(y + 94 * u, 0.5 + clamp(p.vs / 24, -0.5, 0.5), TEAL, 'VERT SPEED', `${vsFpm > 0 ? '+' : ''}${vsFpm} fpm`);

  // Crate integrity lamp.
  const ix = x + pw * 0.915;
  text(ctx, 'CRATE', ix, y + 24 * u, 11 * u, DIM, 'center', 750);
  ctx.beginPath(); ctx.arc(ix, y + 52 * u, 17 * u, 0, 7);
  ctx.fillStyle = game.integrity > 70 ? 'rgba(46,160,80,0.9)' : game.integrity > 40 ? 'rgba(220,150,30,0.92)' : 'rgba(200,50,40,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '📦', ix, y + 53 * u, 17 * u, '#ffffff', 'center', 700);
  text(ctx, `${Math.round(game.integrity)}%`, ix, y + 84 * u, 14 * u, INK, 'center', 850);
  if (game.fuel <= 0 && Math.sin(t * 7) > 0) text(ctx, 'NO FUEL', ix, y + 106 * u, 12 * u, '#ff8a7a', 'center', 850);
}

// ---- screens ---------------------------------------------------------------

export function drawTitle(ctx, W, H, mouse, t, unlocked, muted) {
  const u = H / 720;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(6,28,48,0.42)');
  grad.addColorStop(0.55, 'rgba(6,28,48,0.10)');
  grad.addColorStop(1, 'rgba(6,28,48,0.55)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(4,30,52,0.65)'; ctx.shadowBlur = 18 * u; ctx.shadowOffsetY = 4 * u;
  text(ctx, '✈  CAMAR COURIER', W / 2, H * 0.145, 74 * u, '#ffffff', 'center', 900);
  text(ctx, 'A R C H I P E L A G O   R U N', W / 2, H * 0.145 + 58 * u, 25 * u, GOLD, 'center', 850);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  text(ctx, 'Fly the little cargo plane between the islands. Thread every golden ring,', W / 2, H * 0.145 + 98 * u, 18.5 * u, INK, 'center', 650);
  text(ctx, 'then land gently — the crate, and your reputation, depend on it.', W / 2, H * 0.145 + 124 * u, 18.5 * u, INK, 'center', 650);

  const buttons = [];
  const cardW = Math.min(330 * u, W * 0.29), cardH = 164 * u, gap = 22 * u;
  const totalW = cardW * 3 + gap * 2;
  MISSIONS.forEach((m, i) => {
    const x = W / 2 - totalW / 2 + i * (cardW + gap);
    const y = H * 0.52;
    const locked = i > unlocked;
    panel(ctx, x, y, cardW, cardH, 16 * u);
    text(ctx, `MISSION ${i + 1}`, x + cardW / 2, y + 26 * u, 13 * u, TEAL, 'center', 850);
    text(ctx, m.name, x + cardW / 2, y + 54 * u, 26 * u, locked ? DIM : '#ffffff', 'center', 880);
    text(ctx, `${m.from} → ${m.to}`, x + cardW / 2, y + 82 * u, 15 * u, DIM, 'center', 650);
    text(ctx, `${m.rings} rings · ${(m.dist / 1000).toFixed(1)} km · wind ${Math.round(m.wind * 1.944)} kt`, x + cardW / 2, y + 106 * u, 14.5 * u, DIM, 'center', 600);
    const b = { id: `mission-${i}`, x: x + 18 * u, y: y + cardH - 46 * u, w: cardW - 36 * u, h: 36 * u, label: locked ? '🔒 Finish the last run' : '▶  Briefing', primary: !locked && i === Math.min(unlocked, 2), size: 16 * u };
    if (!locked) buttons.push(b);
    drawButton(ctx, b, locked ? null : mouse, t);
  });

  text(ctx, '↑ ↓ pitch · ← → / A D bank · SHIFT / CTRL throttle · SPACE air-brake · drag mouse to steer', W / 2, H - 74 * u, 16 * u, INK, 'center', 700);
  text(ctx, `P pause · H help · M ${muted ? 'unmute' : 'mute'} · R restart run`, W / 2, H - 44 * u, 15 * u, DIM, 'center', 600);
  return buttons;
}

export function drawBrief(ctx, W, H, game, mouse, t) {
  const u = H / 720, m = game.mission;
  ctx.fillStyle = 'rgba(6,28,48,0.45)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(680 * u, W * 0.9), ph = 440 * u;
  const x = W / 2 - pw / 2, y = H / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 22 * u);
  text(ctx, `MISSION ${m.id + 1} — ${m.name.toUpperCase()}`, W / 2, y + 52 * u, 32 * u, '#ffffff', 'center', 900);
  text(ctx, `${m.from}  →  ${m.to}`, W / 2, y + 92 * u, 20 * u, GOLD, 'center', 800);
  const lines = [
    `Cargo: ${m.cargo}.`,
    m.brief,
    '',
    `Thread ${m.rings} golden rings — dead centre pays up to 1,000 pts each.`,
    `Then land on the ${m.to} strip: gentle sink, lined up, on the centreline.`,
    `Wind ${Math.round(m.wind * 1.944)} kt with gusts · par time ${fmtTime(m.par)} · mind the fuel gauge.`,
    '',
    'SHIFT throttle up · CTRL throttle down · ↑ climb · ↓ descend',
    '← → bank to turn · SPACE air-brake · drag the mouse to steer',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, y + (132 + i * 27) * u, 16.5 * u, i < 2 ? INK : DIM, 'center', i === 0 ? 750 : 600));
  const buttons = [
    { id: 'fly', x: W / 2 - 150 * u, y: y + ph - 76 * u, w: 300 * u, h: 54 * u, label: '✈  Take off', primary: true, size: 21 * u },
    { id: 'menu', x: x + 26 * u, y: y + ph - 68 * u, w: 130 * u, h: 40 * u, label: '← Menu', size: 16 * u },
  ];
  buttons.forEach((b) => drawButton(ctx, b, mouse, t));
  return buttons;
}

export function drawPause(ctx, W, H, mouse, t, help) {
  const u = H / 720;
  ctx.fillStyle = 'rgba(6,28,48,0.55)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(620 * u, W * 0.92), ph = (help ? 520 : 380) * u;
  const x = W / 2 - pw / 2, y = H / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 22 * u);
  text(ctx, help ? 'HOW TO FLY' : 'PAUSED', W / 2, y + 54 * u, 34 * u, '#ffffff', 'center', 900);
  const lines = help ? [
    'SHIFT / W — throttle up        CTRL / S — throttle down',
    '↑ climb · ↓ descend · ← → or A / D bank and turn',
    'SPACE — air-brake (also steepens the descent)',
    'Drag the mouse — steer pitch and bank together',
    '',
    'Take off past 60 kt, thread the gold rings in order,',
    'then land on the far strip. Slow + nose-high = stall:',
    'push the nose down and add power to recover.',
    'Watch fuel, gusts and the sink-rate warning on final.',
    'Scoring: ring centres, a feather landing, time,',
    'fuel left and an un-rattled crate.',
  ] : [
    'The archipelago waits for no courier… well, just this once.',
    '',
    '↑ ↓ pitch · ← → bank · SHIFT / CTRL throttle',
    'SPACE air-brake · drag mouse to steer · M mute',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, y + (112 + i * 31) * u, 17.5 * u, DIM, 'center', 620));
  const by = y + ph - 78 * u;
  const buttons = [
    { id: 'resume', x: W / 2 - 230 * u, y: by, w: 210 * u, h: 52 * u, label: '▶ Resume', primary: true, size: 19 * u },
    { id: 'restart', x: W / 2 + 20 * u, y: by, w: 210 * u, h: 52 * u, label: '↻ Restart run', size: 19 * u },
    { id: 'menu', x: W / 2 - 90 * u, y: by + 0, w: 0, h: 0, label: '', size: 1 },
  ].filter((b) => b.w > 0);
  buttons.push({ id: 'menu', x: x + 24 * u, y: y + 24 * u, w: 110 * u, h: 38 * u, label: '← Menu', size: 15 * u });
  buttons.forEach((b) => drawButton(ctx, b, mouse, t));
  return buttons;
}

export function drawResult(ctx, W, H, game, mouse, t) {
  const u = H / 720, L = game.landing, m = game.mission;
  ctx.fillStyle = 'rgba(6,28,48,0.42)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(640 * u, W * 0.92), ph = 540 * u;
  const x = W / 2 - pw / 2, y = H / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 22 * u);
  text(ctx, 'DELIVERED! 📦', W / 2, y + 52 * u, 38 * u, '#ffffff', 'center', 900);
  text(ctx, `${m.cargo} — safely at ${m.to}`, W / 2, y + 90 * u, 17 * u, DIM, 'center', 650);
  for (let i = 0; i < 3; i++) {
    const sx = W / 2 + (i - 1) * 74 * u, sy = y + 140 * u;
    ctx.font = `${54 * u}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = i < L.stars ? GOLD : 'rgba(160,190,210,0.35)';
    ctx.fillText('★', sx, sy);
  }
  text(ctx, L.verdict, W / 2, y + 186 * u, 17.5 * u, '#fff3c4', 'center', 700);
  const rows = [
    [`Rings threaded ${game.ringsHit}/${game.world.rings.length}`, game.ringScore],
    [`Landing (sink ${L.sink.toFixed(1)} m/s)`, L.landingScore],
    [`Time ${fmtTime(game.time)} (par ${fmtTime(m.par)})`, L.timeScore],
    ['Crate condition', L.cargoScore],
    ['Fuel remaining', L.fuelScore],
  ];
  rows.forEach(([label, val], i) => {
    const ry = y + (232 + i * 36) * u;
    text(ctx, label, x + 70 * u, ry, 17.5 * u, DIM, 'left', 620);
    text(ctx, String(val), x + pw - 70 * u, ry, 17.5 * u, INK, 'right', 800);
  });
  ctx.strokeStyle = 'rgba(150,215,245,0.45)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x + 70 * u, y + 418 * u); ctx.lineTo(x + pw - 70 * u, y + 418 * u); ctx.stroke();
  text(ctx, 'TOTAL', x + 70 * u, y + 448 * u, 21 * u, GOLD, 'left', 900);
  text(ctx, String(L.total), x + pw - 70 * u, y + 448 * u, 26 * u, GOLD, 'right', 900);
  const hasNext = m.id < MISSIONS.length - 1;
  const buttons = [];
  if (hasNext) buttons.push({ id: 'next', x: W / 2 - 310 * u, y: y + ph - 70 * u, w: 270 * u, h: 50 * u, label: `▶ Next: ${MISSIONS[m.id + 1].name}`, primary: true, size: 18 * u });
  buttons.push({ id: 'again', x: hasNext ? W / 2 - 20 * u : W / 2 - 290 * u, y: y + ph - 70 * u, w: 190 * u, h: 50 * u, label: '↻ Fly again', primary: !hasNext, size: 18 * u });
  buttons.push({ id: 'menu', x: hasNext ? W / 2 + 190 * u : W / 2 - 80 * u, y: y + ph - 70 * u, w: 150 * u, h: 50 * u, label: 'Menu', size: 18 * u });
  buttons.forEach((b) => drawButton(ctx, b, mouse, t));
  return buttons;
}

export function drawOver(ctx, W, H, game, mouse, t) {
  const u = H / 720;
  ctx.fillStyle = 'rgba(30,10,14,0.5)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(620 * u, W * 0.92), ph = 360 * u;
  const x = W / 2 - pw / 2, y = H / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 22 * u);
  text(ctx, 'RUN OVER', W / 2, y + 56 * u, 38 * u, '#ffb3a6', 'center', 900);
  const words = game.failReason.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).length > 46) { lines.push(line); line = word; } else line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, W / 2, y + (112 + i * 30) * u, 18 * u, INK, 'center', 650));
  text(ctx, `Rings ${game.ringsHit}/${game.world.rings.length} · score ${game.ringScore} · ${fmtTime(game.time)}`, W / 2, y + (132 + lines.length * 30) * u, 16 * u, DIM, 'center', 650);
  const buttons = [
    { id: 'again', x: W / 2 - 230 * u, y: y + ph - 76 * u, w: 220 * u, h: 52 * u, label: '↻ Try again', primary: true, size: 19 * u },
    { id: 'menu', x: W / 2 + 10 * u, y: y + ph - 76 * u, w: 220 * u, h: 52 * u, label: 'Menu', size: 19 * u },
  ];
  buttons.forEach((b) => drawButton(ctx, b, mouse, t));
  return buttons;
}
