// The archipelago: seeded islands, runways, checkpoint rings and scenery.
// World units are metres. x points east, z points north, y is up; heading 0
// is north and grows clockwise (toward east), like a compass.

import { makeRng, hash2, clamp, lerp } from './random.js';

export const MISSIONS = [
  {
    id: 0,
    name: 'First Post',
    from: 'Pelabuhan Camar',
    to: 'Pulau Seroja',
    cargo: 'a crate of fresh mangoes',
    dist: 3000, rings: 5, ringR: 46, wind: 2.5, gust: 1.2, par: 150,
    destHeading: 0.30, destX: 560,
    sky: ['#7ec8f2', '#cdeffd', '#fff3d6'], sea: ['#1b7fae', '#2fa8c9'], sun: 0.9,
    brief: 'A gentle morning hop over calm water.',
  },
  {
    id: 1,
    name: 'Medicine Run',
    from: 'Pulau Seroja',
    to: 'Karang Bintang',
    cargo: 'a cold-box of clinic medicine',
    dist: 4200, rings: 7, ringR: 38, wind: 5.5, gust: 3.0, par: 210,
    destHeading: -0.45, destX: -900,
    sky: ['#5fb2ec', '#bfe9ff', '#eafcff'], sea: ['#146d9e', '#2599c4'], sun: 1.15,
    brief: 'The clinic is waiting and the trade wind is up.',
  },
  {
    id: 2,
    name: 'Dusk Express',
    from: 'Karang Bintang',
    to: 'Tanjung Lentera',
    cargo: 'the lighthouse keeper’s new lamp',
    dist: 5400, rings: 9, ringR: 34, wind: 8.0, gust: 4.2, par: 270,
    destHeading: 0.65, destX: 1250,
    sky: ['#3d5a9e', '#e8906f', '#ffd9a0'], sea: ['#1d5f86', '#3d8fb4'], sun: 0.45,
    brief: 'Golden hour, gusty air. Get the lamp there before dark.',
  },
];

function islandHeight(isl, x, z) {
  const dx = x - isl.x, dz = z - isl.z;
  const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
  if (d >= 1) return -6 * (1 - Math.min(1, (d - 1) * 2)); // shallow shelf
  const dome = Math.pow(1 - d * d, 1.45) * isl.h;
  const ridge = Math.sin(x * 0.011 + isl.phase) * Math.cos(z * 0.009 - isl.phase) * isl.h * 0.16 * (1 - d);
  const bumps = (hash2(Math.floor(x / 90), Math.floor(z / 90), isl.seed) - 0.5) * 2.4 * (1 - d);
  return dome + ridge + bumps - 2;
}

export function runwayLocal(rw, x, z) {
  // Coordinates in the runway frame: along (from centre, +forward), across.
  const fx = Math.sin(rw.heading), fz = Math.cos(rw.heading);
  const dx = x - rw.x, dz = z - rw.z;
  return { along: dx * fx + dz * fz, across: dx * fz - dz * fx };
}

export function onRunway(rw, x, z, margin = 0) {
  const l = runwayLocal(rw, x, z);
  return Math.abs(l.along) <= rw.length / 2 + margin && Math.abs(l.across) <= rw.width / 2 + margin;
}

export function buildWorld(mission, seed) {
  const rng = makeRng(seed * 7919 + mission.id * 104729 + 13);
  const startRw = { x: 0, z: 0, heading: 0, length: 560, width: 46, elev: 7, name: mission.from };
  const destRw = {
    x: mission.destX, z: mission.dist, heading: mission.destHeading,
    length: 560, width: 46, elev: 7, name: mission.to,
  };

  const islands = [
    { x: 0, z: -60, r: 560, h: 30, seed: 11, phase: rng() * 9 },
    { x: mission.destX, z: mission.dist + 40, r: 600, h: 36, seed: 23, phase: rng() * 9 },
  ];
  // Scattered islands along the corridor, kept clear of both strips.
  const scatter = 16 + mission.id * 4;
  for (let i = 0; i < scatter; i++) {
    const t = rng();
    const cx = lerp(0, mission.destX, t) + (rng() - 0.5) * 3000;
    const cz = lerp(-400, mission.dist + 500, t) + (rng() - 0.5) * 700;
    if (Math.hypot(cx, cz) < 800 || Math.hypot(cx - mission.destX, cz - mission.dist) < 850) continue;
    islands.push({ x: cx, z: cz, r: 260 + rng() * 520, h: 22 + rng() * (34 + mission.id * 14), seed: 100 + i, phase: rng() * 9 });
  }
  // Far backdrop islands so the horizon is never empty.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rng() * 0.3;
    const d = 3400 + rng() * 1600;
    islands.push({
      x: mission.destX / 2 + Math.sin(a) * d, z: mission.dist / 2 + Math.cos(a) * d,
      r: 700 + rng() * 800, h: 90 + rng() * 130, seed: 300 + i, phase: rng() * 9, far: true,
    });
  }

  const world = { mission, seed, startRw, destRw, islands, rings: [], trees: [], houses: [], boats: [], clouds: [], birds: [] };

  world.heightAt = (x, z) => {
    let h = -7;
    for (const isl of islands) {
      const dx = x - isl.x, dz = z - isl.z;
      if (dx * dx + dz * dz > isl.r * isl.r * 2.6) continue;
      h = Math.max(h, islandHeight(isl, x, z));
    }
    // Flatten an apron around each strip so take-off and landing are fair.
    for (const rw of [startRw, destRw]) {
      const l = runwayLocal(rw, x, z);
      const ax = Math.abs(l.along) / (rw.length / 2 + 130);
      const az = Math.abs(l.across) / (rw.width / 2 + 150);
      const m = Math.max(ax, az);
      if (m < 1) {
        const t = clamp((1 - m) * 2.2, 0, 1);
        h = lerp(h, rw.elev, t * t * (3 - 2 * t));
      }
    }
    return h;
  };

  // Checkpoint rings along a gently weaving route to the approach gate.
  const approach = {
    x: destRw.x - Math.sin(destRw.heading) * 780,
    z: destRw.z - Math.cos(destRw.heading) * 780,
  };
  const exit = { x: 0, z: 620 };
  for (let i = 0; i < mission.rings; i++) {
    const t = (i + 1) / (mission.rings + 1);
    const weave = Math.sin(t * Math.PI * (1.6 + mission.id * 0.5)) * (190 + mission.id * 70);
    const px = lerp(exit.x, approach.x, t) + weave * Math.cos(t * 3);
    const pz = lerp(exit.z, approach.z, t);
    const alt = 118 + Math.sin(t * Math.PI) * 85 + (rng() - 0.5) * 26;
    const nx = lerp(exit.x, approach.x, Math.min(1, t + 0.08));
    const nz = lerp(exit.z, approach.z, Math.min(1, t + 0.08));
    world.rings.push({
      x: px, y: Math.max(alt, world.heightAt(px, pz) + 72), z: pz,
      r: mission.ringR, heading: Math.atan2(nx - px, nz - pz),
      passed: false, centre: 0,
    });
  }
  world.approach = approach;

  // Scenery: palms and pines where the land is kind, houses by the strips.
  for (const isl of islands) {
    if (isl.far) continue;
    const n = Math.floor(isl.r / 9);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * isl.r * 0.92;
      const x = isl.x + Math.sin(a) * d, z = isl.z + Math.cos(a) * d;
      const h = world.heightAt(x, z);
      if (h < 3.5 || h > isl.h * 0.85) continue;
      if (onRunway(startRw, x, z, 55) || onRunway(destRw, x, z, 55)) continue;
      world.trees.push({ x, y: h, z, s: 0.75 + rng() * 0.9, palm: h < 14, hue: rng() });
    }
  }
  for (const rw of [startRw, destRw]) {
    for (let i = 0; i < 9; i++) {
      const along = (rng() - 0.5) * rw.length * 0.9;
      const side = (i % 2 ? 1 : -1) * (rw.width / 2 + 55 + rng() * 90);
      const fx = Math.sin(rw.heading), fz = Math.cos(rw.heading);
      const x = rw.x + fx * along + fz * side;
      const z = rw.z + fz * along - fx * side;
      world.houses.push({ x, y: world.heightAt(x, z), z, rot: rw.heading + (rng() - 0.5) * 0.5, c: rng() });
    }
  }
  world.lighthouse = {
    x: destRw.x + 330, z: destRw.z - 260,
    y: Math.max(4, world.heightAt(destRw.x + 330, destRw.z - 260)),
  };
  for (let i = 0; i < 7; i++) {
    world.boats.push({
      x: lerp(0, mission.destX, rng()) + (rng() - 0.5) * 2200,
      z: rng() * mission.dist, rot: rng() * Math.PI * 2, c: rng(), drift: 1 + rng() * 2,
    });
  }
  for (let i = 0; i < 46; i++) {
    world.clouds.push({
      x: (rng() - 0.5) * 5200 + mission.destX / 2, y: 350 + rng() * 210,
      z: (rng() - 0.5) * (mission.dist + 2600) + mission.dist / 2,
      s: 90 + rng() * 190, puffs: 4 + Math.floor(rng() * 4), seed: rng() * 100,
    });
  }
  for (let i = 0; i < 5; i++) {
    world.birds.push({ cx: (rng() - 0.5) * 1600, cz: rng() * mission.dist, r: 60 + rng() * 90, h: 70 + rng() * 80, sp: 0.25 + rng() * 0.3, ph: rng() * 9 });
  }
  return world;
}
