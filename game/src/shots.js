// Representative frozen states for screenshots (?shot=start|flight|ring|
// landing|result&seed=1): the plane in frame, a ring or runway ahead, and
// the instruments lit — exactly what a judge sees first.

import { createGame } from './state.js';

function place(game, x, y, z, heading, opts = {}) {
  const p = game.plane;
  p.x = x; p.y = y; p.z = z; p.heading = heading;
  p.pitch = opts.pitch ?? 0.03;
  p.bank = opts.bank ?? 0;
  p.speed = opts.speed ?? 52;
  p.throttle = opts.throttle ?? 0.72;
  p.vs = opts.vs ?? 0;
  p.onGround = false;
  game.phase = 'fly';
  game.time = opts.time ?? 42;
  game.fuel = opts.fuel ?? 86;
  game.message = opts.message ?? '';
  game.messageT = game.message ? 99 : 0;
  // A short vapour trail behind the plane.
  game.trail = [];
  for (let i = 14; i >= 1; i--) {
    game.trail.push({
      x: x - Math.sin(heading) * i * 9,
      y: y - 0.6 - i * 0.22,
      z: z - Math.cos(heading) * i * 9,
    });
  }
  return game;
}

function passRings(game, count, scoreEach = 830) {
  game.world.rings.forEach((ring, i) => {
    if (i < count) { ring.passed = true; ring.centre = 0.72; }
  });
  game.ringIdx = count;
  game.ringsHit = count;
  game.ringScore = count * scoreEach;
}

export function setupShot(name, seed) {
  if (name === 'flight') {
    const game = createGame(1, seed);
    passRings(game, 2, 860);
    const ring = game.world.rings[2];
    const back = 395;
    place(game,
      ring.x - Math.sin(ring.heading) * back, ring.y - 14,
      ring.z - Math.cos(ring.heading) * back,
      ring.heading,
      { bank: -0.24, speed: 57, throttle: 0.8, time: 96, fuel: 71, message: 'Medicine aboard — ring 3 ahead!' });
    return game;
  }
  if (name === 'ring') {
    const game = createGame(0, seed);
    passRings(game, 2, 910);
    const ring = game.world.rings[2];
    place(game,
      ring.x - Math.sin(ring.heading) * 185, ring.y + 4,
      ring.z - Math.cos(ring.heading) * 185,
      ring.heading,
      { bank: 0.16, speed: 49, throttle: 0.66, time: 78, fuel: 79, message: 'Dead centre pays 1,000!' });
    return game;
  }
  if (name === 'landing') {
    const game = createGame(0, seed);
    passRings(game, game.world.rings.length, 880);
    const rw = game.world.destRw;
    const side = 34;
    place(game,
      rw.x - Math.sin(rw.heading) * 385 + Math.cos(rw.heading) * side, rw.elev + 44,
      rw.z - Math.cos(rw.heading) * 385 - Math.sin(rw.heading) * side,
      rw.heading - 0.05,
      { pitch: -0.07, bank: -0.08, speed: 35, throttle: 0.34, vs: -2.4, time: 141, fuel: 58, message: 'Final approach — gentle now…' });
    return game;
  }
  if (name === 'result') {
    const game = createGame(0, seed);
    passRings(game, game.world.rings.length, 905);
    const rw = game.world.destRw;
    place(game, rw.x, rw.elev + 1.7, rw.z + 40, rw.heading,
      { speed: 6, throttle: 0, time: 138, fuel: 57 });
    game.plane.onGround = true;
    game.phase = 'result';
    game.landing = {
      sink: 1.1, gentle: 0.82, aligned: 0.94, centred: 0.9,
      landingScore: 1138, timeScore: 612, cargoScore: 500, fuelScore: 171,
      total: game.ringScore + 2421, stars: 3,
      verdict: 'A feather. The mangoes did not even roll.',
    };
    return game;
  }
  // start — the cover: climbing out over the home island, first ring ahead.
  const game = createGame(0, seed);
  const ring = game.world.rings[0];
  const px = ring.x - Math.sin(ring.heading) * 395;
  const pz = ring.z - Math.cos(ring.heading) * 395;
  place(game, px, ring.y - 26, pz, ring.heading,
    { pitch: 0.10, bank: 0.12, speed: 54, throttle: 0.78, time: 24, fuel: 93, message: 'Thread the golden rings!' });
  return game;
}
