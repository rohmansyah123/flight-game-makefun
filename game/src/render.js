// The chase-camera renderer: a hand-rolled perspective projection over a
// heightfield archipelago. Terrain is a sorted quad mesh, scenery is
// billboarded, rings and runways are true projected geometry, and the little
// cargo plane is drawn in loving detail from behind and above.

import { clamp, lerp, hash2, smoothAngle } from './random.js';
import { runwayLocal } from './world.js';

export function makeCamera() {
  return { heading: 0, pitch: 0, x: 0, y: 30, z: -60, init: false };
}

function mixHex(h1, h2, t, f = 1) {
  const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
  const ch = (shift) => clamp((((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * t) * f, 0, 255) | 0;
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) * f, 0, 255) | 0;
  const b = clamp((n & 255) * f, 0, 255) | 0;
  return `rgb(${r},${g},${b})`;
}

export function renderScene(ctx, W, H, game, cam, t, particles) {
  const p = game.plane, m = game.mission, world = game.world;
  const focal = H * 0.98;

  // Camera trails behind and above, easing toward the plane's heading.
  if (!cam.init) { cam.heading = p.heading; cam.init = true; }
  cam.heading = smoothAngle(cam.heading, p.heading, 0.045);
  cam.pitch = lerp(cam.pitch, p.pitch * 0.32 - 0.075, 0.05);
  const back = p.onGround ? 38 : 46;
  const cx = p.x - Math.sin(cam.heading) * back;
  const cz = p.z - Math.cos(cam.heading) * back;
  const cy = Math.max(p.y + 10, world.heightAt(cx, cz) + 7);
  const snap = cam.snapped ? 0.35 : 1;
  cam.snapped = true;
  cam.x = lerp(cam.x, cx, snap);
  cam.y = lerp(cam.y, cy, snap);
  cam.z = lerp(cam.z, cz, snap);

  const ch = cam.heading, cp = cam.pitch;
  const F = [Math.sin(ch) * Math.cos(cp), Math.sin(cp), Math.cos(ch) * Math.cos(cp)];
  const R = [Math.cos(ch), 0, -Math.sin(ch)];
  const U = [
    F[1] * R[2] - F[2] * R[1],
    F[2] * R[0] - F[0] * R[2],
    F[0] * R[1] - F[1] * R[0],
  ];
  const project = (x, y, z) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const zc = dx * F[0] + dy * F[1] + dz * F[2];
    if (zc < 2.5) return null;
    const xc = dx * R[0] + dy * R[1] + dz * R[2];
    const yc = dx * U[0] + dy * U[1] + dz * U[2];
    return { x: W / 2 + (xc / zc) * focal, y: H * 0.47 - (yc / zc) * focal, z: zc, s: focal / zc };
  };
  const projectDir = (dx, dy, dz) => {
    const zc = dx * F[0] + dy * F[1] + dz * F[2];
    if (zc < 0.05) return null;
    const xc = dx * R[0] + dy * R[1] + dz * R[2];
    const yc = dx * U[0] + dy * U[1] + dz * U[2];
    return { x: W / 2 + (xc / zc) * focal, y: H * 0.47 - (yc / zc) * focal };
  };

  // ---- sky, sun, sea base -------------------------------------------------
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  sky.addColorStop(0, m.sky[0]);
  sky.addColorStop(0.62, m.sky[1]);
  sky.addColorStop(1, m.sky[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const sunAz = -2.25, sunEl = 0.16 + m.sun * 0.34;
  const sun = projectDir(Math.sin(sunAz) * Math.cos(sunEl), Math.sin(sunEl), Math.cos(sunAz) * Math.cos(sunEl));
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, H * 0.34);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.12, 'rgba(255,226,150,0.55)');
    glow.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, H * 0.032, 0, 7); ctx.fill();
  }
  if (m.id === 2) { // early stars over the dusk express
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 70; i++) {
      const sx = hash2(i, 7, game.seed) * W, sy = hash2(i, 13, game.seed) * H * 0.3;
      ctx.globalAlpha = 0.25 + hash2(i, 21) * 0.6;
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }
  const seaGrad = ctx.createLinearGradient(0, H * 0.42, 0, H);
  seaGrad.addColorStop(0, shade(m.sea[1], 1.12));
  seaGrad.addColorStop(1, m.sea[0]);
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, H * 0.42, W, H * 0.58);

  // ---- distant island silhouettes ----------------------------------------
  const drawables = [];
  for (const isl of world.islands) {
    if (!isl.far) continue;
    const base = project(isl.x, 0, isl.z);
    if (!base || base.z > 9000) continue;
    drawables.push({
      z: base.z + 4000,
      draw: () => {
        const w = isl.r * 2 * base.s, h = isl.h * base.s;
        ctx.fillStyle = shade(m.sea[0], 0.85);
        ctx.globalAlpha = 0.38;
        ctx.beginPath();
        ctx.moveTo(base.x - w / 2, base.y);
        ctx.quadraticCurveTo(base.x - w * 0.18, base.y - h, base.x + w * 0.08, base.y - h * 0.82);
        ctx.quadraticCurveTo(base.x + w * 0.34, base.y - h * 0.5, base.x + w / 2, base.y);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      },
    });
  }

  // ---- terrain mesh --------------------------------------------------------
  const CELL = 47, EXT = 31;
  const ox = Math.round(p.x / CELL) * CELL, oz = Math.round(p.z / CELL) * CELL;
  const verts = [];
  for (let j = -EXT; j <= EXT; j++) {
    verts.push([]);
    for (let i = -EXT; i <= EXT; i++) {
      const x = ox + i * CELL, z = oz + j * CELL;
      const h = world.heightAt(x, z);
      verts[j + EXT].push({ x, z, h, pr: project(x, Math.max(h, 0), z) });
    }
  }
  const quads = [];
  for (let j = 0; j < EXT * 2; j++) {
    for (let i = 0; i < EXT * 2; i++) {
      const a = verts[j][i], b = verts[j][i + 1], c = verts[j + 1][i + 1], d = verts[j + 1][i];
      if (!a.pr || !b.pr || !c.pr || !d.pr) continue;
      const avgH = (a.h + b.h + c.h + d.h) / 4;
      const depth = (a.pr.z + b.pr.z + c.pr.z + d.pr.z) / 4;
      if (depth > 2600) continue;
      quads.push({ a, b, c, d, avgH, depth, i, j });
    }
  }
  quads.sort((q1, q2) => q2.depth - q1.depth);
  for (const q of quads) {
    const { a, b, c, d, avgH } = q;
    let col;
    const grain = 0.985 + hash2(Math.floor(a.x / CELL), Math.floor(a.z / CELL), game.seed) * 0.03;
    if (avgH < 0.6) {
      const sparkle = hash2(Math.floor(a.x / CELL), Math.floor(a.z / CELL), game.seed + 5);
      const shimmer = 0.985 + Math.sin(t * 1.6 + a.x * 0.02 + a.z * 0.013) * 0.015;
      col = shade(sparkle > 0.93 ? m.sea[1] : m.sea[0], shimmer * grain + clamp(q.depth / 9000, 0, 0.2));
    } else {
      // Smooth height palette: sand → meadow → forest → scrub → rock.
      const stops = [[0.6, '#eed9a4'], [4, '#cfe08e'], [10, '#74b657'], [22, '#4c9a4a'], [40, '#3f8a42'], [62, '#71894f'], [95, '#8a7a63']];
      let lo = stops[0], hi = stops[stops.length - 1];
      for (let k = 0; k < stops.length - 1; k++) {
        if (avgH >= stops[k][0] && avgH <= stops[k + 1][0]) { lo = stops[k]; hi = stops[k + 1]; break; }
      }
      col = mixHex(lo[1], hi[1], clamp((avgH - lo[0]) / Math.max(1, hi[0] - lo[0]), 0, 1), grain);
    }
    // Cheap sun shading from the east-west slope.
    const slope = clamp(((b.h + c.h) - (a.h + d.h)) / CELL, -1, 1);
    ctx.fillStyle = col;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(a.pr.x, a.pr.y); ctx.lineTo(b.pr.x, b.pr.y);
    ctx.lineTo(c.pr.x, c.pr.y); ctx.lineTo(d.pr.x, d.pr.y);
    ctx.closePath(); ctx.fill();
    if (avgH >= 0.6 && slope !== 0) {
      ctx.fillStyle = slope > 0 ? `rgba(255,240,190,${Math.min(0.1, slope * 0.18)})` : `rgba(20,50,30,${Math.min(0.13, -slope * 0.22)})`;
      ctx.fill();
    }
  }

  // ---- runways -------------------------------------------------------------
  for (const rw of [world.startRw, world.destRw]) {
    const centre = project(rw.x, rw.elev, rw.z);
    if (!centre || centre.z > 2400) continue;
    drawables.push({ z: centre.z, draw: () => drawRunway(ctx, project, rw, t, rw === world.destRw && game.ringIdx >= world.rings.length) });
  }

  // ---- rings ---------------------------------------------------------------
  world.rings.forEach((ring, idx) => {
    const c = project(ring.x, ring.y, ring.z);
    if (!c || c.z > 2600) return;
    drawables.push({ z: c.z, draw: () => drawRing(ctx, project, ring, idx === game.ringIdx, ring.passed, t) });
  });

  // ---- scenery billboards --------------------------------------------------
  for (const tree of world.trees) {
    const d2 = (tree.x - p.x) ** 2 + (tree.z - p.z) ** 2;
    if (d2 > 1250 * 1250) continue;
    const pr = project(tree.x, tree.y, tree.z);
    if (!pr) continue;
    drawables.push({ z: pr.z, draw: () => drawTree(ctx, pr, tree) });
  }
  for (const house of world.houses) {
    const pr = project(house.x, house.y, house.z);
    if (!pr || pr.z > 1600) continue;
    drawables.push({ z: pr.z, draw: () => drawHouse(ctx, pr, house) });
  }
  const lh = world.lighthouse;
  const lhPr = project(lh.x, lh.y, lh.z);
  if (lhPr && lhPr.z < 2600) drawables.push({ z: lhPr.z, draw: () => drawLighthouse(ctx, lhPr, t, m.id === 2) });
  for (const boat of world.boats) {
    const bx = boat.x + Math.sin(boat.rot) * ((t * boat.drift) % 240);
    const bz = boat.z + Math.cos(boat.rot) * ((t * boat.drift) % 240);
    const pr = project(bx, 0, bz);
    if (!pr || pr.z > 2000) continue;
    drawables.push({ z: pr.z, draw: () => drawBoat(ctx, pr, boat, t) });
  }
  for (const flock of world.birds) {
    for (let i = 0; i < 6; i++) {
      const a = t * flock.sp + flock.ph + i * 0.35;
      const bx = flock.cx + Math.sin(a) * flock.r + (i % 3) * 7;
      const bz = flock.cz + Math.cos(a) * flock.r + Math.floor(i / 3) * 7;
      const pr = project(bx, flock.h + Math.sin(t * 2 + i) * 2, bz);
      if (!pr || pr.z > 1200) continue;
      drawables.push({ z: pr.z, draw: () => drawBird(ctx, pr, t + i) });
    }
  }
  for (const cloud of world.clouds) {
    const drift = ((t * 4 + cloud.seed * 10) % 900) - 450;
    const pr = project(cloud.x + drift, cloud.y, cloud.z);
    if (!pr || pr.z > 4200) continue;
    drawables.push({ z: pr.z + 600, draw: () => drawCloud(ctx, pr, cloud, m.id === 2) });
  }

  drawables.sort((a, b) => b.z - a.z);
  for (const d of drawables) d.draw();

  // ---- vapour trail, shadow, particles, plane ------------------------------
  if (game.trail.length > 2 && !p.onGround) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    let started = false;
    for (const pt of game.trail) {
      const pr = project(pt.x, pt.y, pt.z);
      if (!pr) { started = false; continue; }
      if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
    }
    ctx.stroke();
  }
  const groundH = world.heightAt(p.x, p.z);
  const shadow = project(p.x, Math.max(groundH, 0) + 0.4, p.z);
  if (shadow) {
    const hgt = clamp(p.y - groundH, 0, 220);
    ctx.fillStyle = `rgba(10,35,45,${clamp(0.34 - hgt * 0.0011, 0.05, 0.34)})`;
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, Math.max(6, 9.5 * shadow.s), Math.max(2.5, 3.4 * shadow.s), 0, 0, 7);
    ctx.fill();
  }
  for (const pt of particles) {
    const pr = project(pt.x, pt.y, pt.z);
    if (!pr) continue;
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1) * 0.85;
    ctx.fillStyle = pt.colour;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, Math.max(1.2, pt.size * pr.s), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;

  const pp = project(p.x, p.y, p.z);
  if (pp) drawPlane(ctx, pp, p, t, H);
  return { project, projectDir };
}

function poly(ctx, pts, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
  ctx.closePath(); ctx.fill();
}

function drawRunway(ctx, project, rw, t, isTarget) {
  const fx = Math.sin(rw.heading), fz = Math.cos(rw.heading);
  const rx = fz, rz = -fx;
  const corner = (along, across, lift = 0) => project(
    rw.x + fx * along + rx * across, rw.elev + lift, rw.z + fz * along + rz * across,
  );
  const hl = rw.length / 2, hw = rw.width / 2;
  const apron = [corner(-hl - 26, -hw - 16), corner(hl + 26, -hw - 16), corner(hl + 26, hw + 16), corner(-hl - 26, hw + 16)];
  if (apron.some((c) => !c)) return;
  poly(ctx, apron, '#cbb98d');
  const strip = [corner(-hl, -hw), corner(hl, -hw), corner(hl, hw), corner(-hl, hw)];
  poly(ctx, strip, '#3d454e');
  // Threshold bars and centreline dashes.
  ctx.fillStyle = '#f4f6f8';
  for (const end of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const a = corner(end * (hl - 26), i * hw * 0.34 - 2.4);
      const b = corner(end * (hl - 6), i * hw * 0.34 - 2.4);
      const c = corner(end * (hl - 6), i * hw * 0.34 + 2.4);
      const d = corner(end * (hl - 26), i * hw * 0.34 + 2.4);
      if (a && b && c && d) poly(ctx, [a, b, c, d], '#f4f6f8');
    }
  }
  for (let along = -hl + 52; along < hl - 40; along += 56) {
    const a = corner(along, -1.5), b = corner(along + 30, -1.5), c = corner(along + 30, 1.5), d = corner(along, 1.5);
    if (a && b && c && d) poly(ctx, [a, b, c, d], 'rgba(244,246,248,0.92)');
  }
  // Edge lights; the destination pulses green once it is time to land.
  for (let along = -hl; along <= hl; along += 57) {
    for (const side of [-1, 1]) {
      const pr = corner(along, side * (hw + 3), 1.2);
      if (!pr) continue;
      const on = isTarget ? (Math.sin(t * 5 + along * 0.05) > -0.2) : true;
      ctx.fillStyle = isTarget ? (on ? '#5dff8f' : '#1d7a3d') : '#ffd98a';
      ctx.beginPath(); ctx.arc(pr.x, pr.y, Math.max(1.4, 1.1 * pr.s), 0, 7); ctx.fill();
    }
  }
  // A windsock by the threshold.
  const sockBase = corner(-hl + 30, hw + 26);
  if (sockBase) {
    const s = sockBase.s;
    ctx.strokeStyle = '#e8ecef'; ctx.lineWidth = Math.max(1.2, 0.35 * s);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockBase.x, sockBase.y - 9 * s); ctx.stroke();
    const flap = Math.sin(t * 6) * 1.6 * s;
    poly(ctx, [
      { x: sockBase.x, y: sockBase.y - 9 * s },
      { x: sockBase.x + 8 * s, y: sockBase.y - 8.2 * s + flap },
      { x: sockBase.x, y: sockBase.y - 7.2 * s },
    ], '#ff7a3c');
  }
}

function drawRing(ctx, project, ring, active, passed, t) {
  const rx = Math.cos(ring.heading), rz = -Math.sin(ring.heading);
  const pulse = active ? 1 + Math.sin(t * 4.2) * 0.035 : 1;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const pr = project(
      ring.x + rx * Math.cos(a) * ring.r * pulse,
      ring.y + Math.sin(a) * ring.r * pulse,
      ring.z + rz * Math.cos(a) * ring.r * pulse,
    );
    if (!pr) return;
    pts.push(pr);
  }
  const c = project(ring.x, ring.y, ring.z);
  const width = clamp(2.6 * c.s, 2, 15);
  ctx.lineCap = 'round';
  if (active) {
    ctx.strokeStyle = 'rgba(255,190,40,0.30)';
    ctx.lineWidth = width * 2.6;
    ctx.beginPath(); pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y))); ctx.stroke();
  }
  ctx.strokeStyle = passed ? 'rgba(90,220,140,0.55)' : active ? '#ffc21f' : 'rgba(120,220,255,0.75)';
  ctx.lineWidth = width;
  ctx.beginPath(); pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y))); ctx.stroke();
  // Chevrons on the active ring point the way through.
  if (active) {
    ctx.fillStyle = '#fff3c4';
    for (let k = 0; k < 4; k++) {
      const a = t * 1.4 + k * Math.PI / 2;
      const pr = project(ring.x + rx * Math.cos(a) * ring.r, ring.y + Math.sin(a) * ring.r, ring.z + rz * Math.cos(a) * ring.r);
      if (pr) { ctx.beginPath(); ctx.arc(pr.x, pr.y, clamp(2.2 * pr.s, 2, 9), 0, 7); ctx.fill(); }
    }
    ctx.fillStyle = 'rgba(255,243,196,0.9)';
    ctx.beginPath(); ctx.arc(c.x, c.y, clamp(1.5 * c.s, 1.6, 6), 0, 7); ctx.fill();
  }
}

function drawTree(ctx, pr, tree) {
  const s = pr.s * tree.s;
  if (s < 0.35) return;
  if (tree.palm) {
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = Math.max(1, 0.55 * s);
    ctx.beginPath();
    ctx.moveTo(pr.x, pr.y);
    ctx.quadraticCurveTo(pr.x + 1.6 * s, pr.y - 6 * s, pr.x + 3.4 * s, pr.y - 10.5 * s);
    ctx.stroke();
    ctx.strokeStyle = tree.hue > 0.5 ? '#2f9e57' : '#3cb168';
    ctx.lineWidth = Math.max(1, 0.7 * s);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + tree.hue * 3;
      ctx.beginPath();
      ctx.moveTo(pr.x + 3.4 * s, pr.y - 10.5 * s);
      ctx.quadraticCurveTo(
        pr.x + 3.4 * s + Math.cos(a) * 4.6 * s, pr.y - 10.5 * s + Math.sin(a) * 1.6 * s - 2.2 * s,
        pr.x + 3.4 * s + Math.cos(a) * 7 * s, pr.y - 10.5 * s + Math.sin(a) * 2.6 * s + 1.4 * s,
      );
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#7a5a38';
    ctx.fillRect(pr.x - 0.5 * s, pr.y - 3.4 * s, 1 * s, 3.4 * s);
    ctx.fillStyle = tree.hue > 0.5 ? '#2c7d3e' : '#35934a';
    for (let i = 0; i < 3; i++) {
      const w = (5.6 - i * 1.35) * s, yBase = pr.y - (2.6 + i * 3.1) * s;
      ctx.beginPath();
      ctx.moveTo(pr.x - w / 2, yBase); ctx.lineTo(pr.x + w / 2, yBase); ctx.lineTo(pr.x, yBase - 4.6 * s);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawHouse(ctx, pr, house) {
  const s = pr.s;
  if (s < 0.3) return;
  const wall = ['#fff4e0', '#ffe3c2', '#e8f4ff', '#ffe9ec'][Math.floor(house.c * 4) % 4];
  const roof = ['#c8543c', '#a84a68', '#3c7a8a', '#d98a3c'][Math.floor(house.c * 7) % 4];
  ctx.fillStyle = wall;
  ctx.fillRect(pr.x - 5 * s, pr.y - 5.4 * s, 10 * s, 5.4 * s);
  poly(ctx, [
    { x: pr.x - 6.2 * s, y: pr.y - 5.4 * s }, { x: pr.x + 6.2 * s, y: pr.y - 5.4 * s },
    { x: pr.x, y: pr.y - 9.6 * s },
  ], roof);
  ctx.fillStyle = 'rgba(70,50,30,0.85)';
  ctx.fillRect(pr.x - 1.2 * s, pr.y - 3.6 * s, 2.4 * s, 3.6 * s);
  ctx.fillStyle = 'rgba(255,214,120,0.95)';
  ctx.fillRect(pr.x - 3.8 * s, pr.y - 4.2 * s, 1.7 * s, 1.7 * s);
  ctx.fillRect(pr.x + 2.1 * s, pr.y - 4.2 * s, 1.7 * s, 1.7 * s);
}

function drawLighthouse(ctx, pr, t, dusk) {
  const s = pr.s;
  const h = 34 * s, w = 5.2 * s;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#e8ecef' : '#d8452e';
    const y0 = pr.y - (h / 5) * i, y1 = pr.y - (h / 5) * (i + 1);
    const w0 = w * (1 - i * 0.09), w1 = w * (1 - (i + 1) * 0.09);
    poly(ctx, [
      { x: pr.x - w0 / 2, y: y0 }, { x: pr.x + w0 / 2, y: y0 },
      { x: pr.x + w1 / 2, y: y1 }, { x: pr.x - w1 / 2, y: y1 },
    ], ctx.fillStyle);
  }
  ctx.fillStyle = '#2e3a44';
  ctx.fillRect(pr.x - w * 0.34, pr.y - h - 4.4 * s, w * 0.68, 4.4 * s);
  poly(ctx, [
    { x: pr.x - w * 0.46, y: pr.y - h - 4.4 * s }, { x: pr.x + w * 0.46, y: pr.y - h - 4.4 * s },
    { x: pr.x, y: pr.y - h - 8 * s },
  ], '#2e3a44');
  const lampY = pr.y - h - 2.2 * s;
  ctx.fillStyle = '#ffe9a0';
  ctx.beginPath(); ctx.arc(pr.x, lampY, Math.max(1.6, 1.7 * s), 0, 7); ctx.fill();
  if (dusk) {
    const a = t * 0.7;
    const beam = ctx.createLinearGradient(pr.x, lampY, pr.x + Math.cos(a) * 150 * s, lampY + Math.sin(a) * 22 * s);
    beam.addColorStop(0, 'rgba(255,233,160,0.5)');
    beam.addColorStop(1, 'rgba(255,233,160,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(pr.x, lampY);
    ctx.lineTo(pr.x + Math.cos(a) * 150 * s, lampY + Math.sin(a) * 22 * s - 9 * s);
    ctx.lineTo(pr.x + Math.cos(a) * 150 * s, lampY + Math.sin(a) * 22 * s + 9 * s);
    ctx.closePath(); ctx.fill();
  }
}

function drawBoat(ctx, pr, boat, t) {
  const s = pr.s;
  if (s < 0.25) return;
  const bob = Math.sin(t * 1.4 + boat.c * 9) * 0.5 * s;
  ctx.fillStyle = ['#d8452e', '#2e7ab8', '#e8a33c'][Math.floor(boat.c * 3) % 3];
  poly(ctx, [
    { x: pr.x - 7 * s, y: pr.y + bob }, { x: pr.x + 7 * s, y: pr.y + bob },
    { x: pr.x + 4.6 * s, y: pr.y + 2.6 * s + bob }, { x: pr.x - 4.6 * s, y: pr.y + 2.6 * s + bob },
  ], ctx.fillStyle);
  ctx.strokeStyle = '#6a4a2c'; ctx.lineWidth = Math.max(1, 0.4 * s);
  ctx.beginPath(); ctx.moveTo(pr.x, pr.y + bob); ctx.lineTo(pr.x, pr.y - 11 * s + bob); ctx.stroke();
  poly(ctx, [
    { x: pr.x + 0.6 * s, y: pr.y - 10.6 * s + bob }, { x: pr.x + 0.6 * s, y: pr.y - 1 * s + bob },
    { x: pr.x + 6.4 * s, y: pr.y - 1 * s + bob },
  ], 'rgba(255,252,244,0.96)');
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = Math.max(1, 0.5 * s);
  ctx.beginPath(); ctx.ellipse(pr.x, pr.y + 3.4 * s, 9 * s, 1.6 * s, 0, 0, 7); ctx.stroke();
}

function drawBird(ctx, pr, t) {
  const s = clamp(pr.s, 0.4, 3);
  const flap = Math.sin(t * 9) * 2.6 * s;
  ctx.strokeStyle = 'rgba(38,52,66,0.9)';
  ctx.lineWidth = Math.max(1.2, 0.55 * s);
  ctx.beginPath();
  ctx.moveTo(pr.x - 4.4 * s, pr.y - flap);
  ctx.quadraticCurveTo(pr.x - 1.6 * s, pr.y + 1.2 * s, pr.x, pr.y);
  ctx.quadraticCurveTo(pr.x + 1.6 * s, pr.y + 1.2 * s, pr.x + 4.4 * s, pr.y - flap);
  ctx.stroke();
}

function drawCloud(ctx, pr, cloud, dusk) {
  const s = pr.s * cloud.s / 78;
  ctx.fillStyle = dusk ? 'rgba(255,214,196,0.82)' : 'rgba(255,255,255,0.86)';
  for (let i = 0; i < cloud.puffs; i++) {
    const off = (hash2(i, Math.floor(cloud.seed)) - 0.5) * 64 * s;
    const r = (15 + hash2(i, 3, Math.floor(cloud.seed)) * 17) * s;
    const y = pr.y + (hash2(i, 5) - 0.5) * 9 * s;
    ctx.beginPath();
    ctx.ellipse(pr.x + off, y, r * 1.5, r * 0.62, 0, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = dusk ? 'rgba(190,120,130,0.22)' : 'rgba(170,205,230,0.22)';
  ctx.beginPath();
  ctx.ellipse(pr.x, pr.y + 7 * s, 38 * s, 6 * s, 0, 0, 7);
  ctx.fill();
}

// The star of the show: a cheerful high-wing cargo plane from behind-above.
export function drawPlane(ctx, pp, p, t, H) {
  const s = clamp(pp.s * 0.098, 0.4, 1.7) * (H / 720);
  ctx.save();
  ctx.translate(pp.x, pp.y);
  ctx.rotate(p.bank * 0.92 + (p.wobble || 0));
  const pitchSquash = 1 - Math.abs(p.pitch) * 0.35;
  ctx.scale(s, s * pitchSquash);

  // Propeller blur at the nose (top of frame).
  const propSpin = p.throttle > 0.03 || p.speed > 6;
  if (propSpin) {
    ctx.fillStyle = 'rgba(40,46,54,0.20)';
    ctx.beginPath(); ctx.ellipse(0, -64, 47, 7.5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(40,46,54,0.22)';
    ctx.lineWidth = 2.4;
    const a = t * 46;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 46, -64 + Math.sin(a) * 7);
    ctx.lineTo(-Math.cos(a) * 46, -64 - Math.sin(a) * 7);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#333c46'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-30, -58); ctx.lineTo(26, -70); ctx.stroke();
  }

  // Main wing with orange tips and aileron lines.
  const wingGrad = ctx.createLinearGradient(-118, 0, 118, 0);
  wingGrad.addColorStop(0, '#f4f7fa'); wingGrad.addColorStop(0.5, '#ffffff'); wingGrad.addColorStop(1, '#e6edf4');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-118, -16); ctx.lineTo(-112, -34); ctx.lineTo(112, -34); ctx.lineTo(118, -16);
  ctx.lineTo(104, -6); ctx.lineTo(-104, -6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff7a3c';
  ctx.beginPath(); ctx.moveTo(-118, -16); ctx.lineTo(-112, -34); ctx.lineTo(-94, -34); ctx.lineTo(-92, -7); ctx.lineTo(-104, -6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(118, -16); ctx.lineTo(112, -34); ctx.lineTo(94, -34); ctx.lineTo(92, -7); ctx.lineTo(104, -6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,110,130,0.45)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-92, -12); ctx.lineTo(-30, -12); ctx.moveTo(30, -12); ctx.lineTo(92, -12); ctx.stroke();
  // Wing struts.
  ctx.strokeStyle = '#c8d4de'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-58, -18); ctx.lineTo(-17, 12);
  ctx.moveTo(58, -18); ctx.lineTo(17, 12);
  ctx.stroke();
  // Nav lights.
  const blink = Math.sin(t * 6) > 0.55;
  ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(-116, -24, 3.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#2ee66b'; ctx.beginPath(); ctx.arc(116, -24, 3.4, 0, 7); ctx.fill();
  if (blink) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(0, 44, 3.6, 0, 7); ctx.fill(); }

  // Tailplane and fin.
  ctx.fillStyle = '#eef3f8';
  ctx.beginPath();
  ctx.moveTo(-46, 52); ctx.lineTo(-42, 40); ctx.lineTo(42, 40); ctx.lineTo(46, 52);
  ctx.lineTo(36, 58); ctx.lineTo(-36, 58); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff7a3c';
  ctx.beginPath(); ctx.moveTo(-46, 52); ctx.lineTo(-42, 40); ctx.lineTo(-32, 40); ctx.lineTo(-30, 58); ctx.lineTo(-36, 58); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(46, 52); ctx.lineTo(42, 40); ctx.lineTo(32, 40); ctx.lineTo(30, 58); ctx.lineTo(36, 58); ctx.closePath(); ctx.fill();

  // Fuselage: nose at top, tapering to the tail.
  const body = ctx.createLinearGradient(-24, 0, 24, 0);
  body.addColorStop(0, '#dbe6ef'); body.addColorStop(0.42, '#ffffff'); body.addColorStop(1, '#cfdde9');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -68);
  ctx.bezierCurveTo(17, -66, 23, -48, 23, -26);
  ctx.bezierCurveTo(23, 4, 15, 34, 8, 56);
  ctx.lineTo(-8, 56);
  ctx.bezierCurveTo(-15, 34, -23, 4, -23, -26);
  ctx.bezierCurveTo(-23, -48, -17, -66, 0, -68);
  ctx.closePath(); ctx.fill();
  // Teal cheatline and cargo stripe.
  ctx.strokeStyle = '#0e7d8c'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-21, -2); ctx.quadraticCurveTo(0, 6, 21, -2); ctx.stroke();
  ctx.strokeStyle = '#ff7a3c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-20, 6); ctx.quadraticCurveTo(0, 13, 20, 6); ctx.stroke();
  // Cockpit glass with a sky reflection.
  const glass = ctx.createLinearGradient(0, -52, 0, -24);
  glass.addColorStop(0, '#bfe9ff'); glass.addColorStop(1, '#2e6d96');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-15, -26);
  ctx.bezierCurveTo(-16, -44, -8, -52, 0, -52);
  ctx.bezierCurveTo(8, -52, 16, -44, 15, -26);
  ctx.quadraticCurveTo(0, -20, -15, -26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-6, -42, 4.5, 8, 0.5, 0, 7); ctx.fill();
  // Side windows, door outline, registration.
  ctx.fillStyle = '#3a6d8f';
  ctx.beginPath(); ctx.ellipse(-18.5, -12, 3.4, 6.5, 0.15, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(18.5, -12, 3.4, 6.5, -0.15, 0, 7); ctx.fill();
  ctx.fillStyle = '#37505f';
  ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAMAR-1', 0, 34);
  // Fin rising toward the viewer.
  ctx.fillStyle = '#0e7d8c';
  ctx.beginPath();
  ctx.moveTo(0, 26); ctx.lineTo(0, 58); ctx.lineTo(-9, 58);
  ctx.bezierCurveTo(-6, 44, -3, 34, 0, 26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff7a3c';
  ctx.beginPath(); ctx.arc(-3.4, 48, 3.2, 0, 7); ctx.fill();
  // Cargo pod and fixed gear with wheel spats.
  ctx.fillStyle = '#e8b23c';
  ctx.beginPath(); ctx.ellipse(0, 14, 13, 17, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(120,84,20,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-13, 14); ctx.lineTo(13, 14); ctx.moveTo(0, -2); ctx.lineTo(0, 30); ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#9fb2c0'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(side * 13, 8); ctx.lineTo(side * 27, 22); ctx.stroke();
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath(); ctx.ellipse(side * 29, 24, 6.5, 10, side * 0.12, 0, 7); ctx.fill();
    ctx.fillStyle = '#2c343c';
    ctx.beginPath(); ctx.ellipse(side * 29, 31, 4.6, 5.5, 0, 0, 7); ctx.fill();
  }
  ctx.restore();
}
