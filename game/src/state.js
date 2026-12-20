// Flight model and mission rules. Deliberately arcade-true: throttle makes
// thrust, pitch trades speed for height, banking turns you, slow flight
// stalls, gusts push you sideways, and a landing is judged on sink rate,
// runway alignment and how gently the crate arrives.

import { MISSIONS, buildWorld, onRunway, runwayLocal } from './world.js';
import { clamp, angleDelta } from './random.js';

export function createGame(missionIdx, seed) {
  const mission = MISSIONS[missionIdx];
  const world = buildWorld(mission, seed);
  const rw = world.startRw;
  const back = rw.length / 2 - 55;
  const plane = {
    x: rw.x - Math.sin(rw.heading) * back,
    y: rw.elev + 1.7,
    z: rw.z - Math.cos(rw.heading) * back,
    heading: rw.heading, pitch: 0, bank: 0,
    speed: 0, throttle: 0, vs: 0,
    onGround: true, stall: false, wobble: 0,
  };
  return {
    mission, world, seed, plane,
    phase: 'brief', // brief | fly | result | over
    time: 0, fuel: 100, integrity: 100,
    ringIdx: 0, ringScore: 0, ringsHit: 0,
    message: '', messageT: 0, warn: '',
    landing: null, failReason: '',
    events: [], trail: [],
    windDir: 0.9 + missionIdx * 0.7,
    finished: false,
  };
}

export function windAt(game, t) {
  const m = game.mission;
  const gust = Math.sin(t * 0.55 + game.seed) * 0.6 + Math.sin(t * 1.7) * 0.4;
  const strength = m.wind + gust * m.gust;
  return {
    x: Math.sin(game.windDir) * strength,
    z: Math.cos(game.windDir) * strength,
    strength, gust,
  };
}

function say(game, text) { game.message = text; game.messageT = 3.2; }

export function updateFlight(game, input, dt) {
  const p = game.plane, m = game.mission, w = game.world;
  if (game.phase !== 'fly') return;
  game.time += dt;
  if (game.messageT > 0) game.messageT -= dt;
  const wind = windAt(game, game.time);

  // Throttle lever.
  if (game.fuel > 0) p.throttle = clamp(p.throttle + input.throttle * dt * 0.6, 0, 1);
  else p.throttle = Math.max(0, p.throttle - dt * 0.8);
  game.fuel = Math.max(0, game.fuel - (0.22 + p.throttle * 0.95) * dt * (100 / (m.par * 1.75)));
  if (game.fuel <= 0 && !game._fuelWarned) { game._fuelWarned = true; say(game, 'Out of fuel — glide her in!'); game.events.push({ type: 'miss' }); }

  const prev = { x: p.x, y: p.y, z: p.z };
  const ground = w.heightAt(p.x, p.z);

  if (p.onGround) {
    const accel = p.throttle * 13.5 - 0.028 * p.speed * Math.abs(p.speed) * 0.12 - p.speed * 0.05
      - (input.brake ? 9 : 0);
    p.speed = Math.max(0, p.speed + accel * dt);
    if (p.speed > 4) p.heading += input.roll * dt * 0.22 * clamp(p.speed / 25, 0, 1);
    p.bank += (0 - p.bank) * Math.min(1, dt * 5);
    p.pitch += ((input.pitch > 0 && p.speed > 24 ? 0.1 : 0) - p.pitch) * Math.min(1, dt * 4);
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.y = w.heightAt(p.x, p.z) + 1.7;
    p.vs = 0;
    const canLift = p.speed > 31 && input.pitch > 0.15;
    const forced = p.speed > 46 && w.heightAt(p.x + Math.sin(p.heading) * 60, p.z + Math.cos(p.heading) * 60) < p.y - 4;
    if (canLift || forced) {
      p.onGround = false;
      p.pitch = 0.14;
      say(game, 'Airborne! Follow the golden rings.');
      game.events.push({ type: 'liftoff' });
    }
    if (p.speed > 18 && !onRunway(w.startRw, p.x, p.z, 26) && !onRunway(w.destRw, p.x, p.z, 26)
        && w.heightAt(p.x, p.z) < 2 && game.time > 2 && !game._rolledOff) {
      game._rolledOff = true;
      say(game, 'You ran off the strip!');
    }
  } else {
    // Pitch and bank answer the stick; the nose drops in a stall.
    p.pitch = clamp(p.pitch + input.pitch * dt * 0.85, -0.58, 0.52);
    const bankTarget = input.roll * 0.98;
    p.bank += clamp(bankTarget - p.bank, -dt * 2.4, dt * 2.4);
    p.stall = p.speed < 24;
    if (p.stall) p.pitch = Math.max(-0.35, p.pitch - dt * 0.55);

    p.heading += (Math.tan(p.bank) * 9.81 / Math.max(p.speed, 20)) * dt;
    const thrust = p.throttle * 13;
    const drag = 0.0038 * p.speed * p.speed + (input.brake ? 5.5 : 0) + Math.abs(p.bank) * 1.1;
    p.speed = clamp(p.speed + (thrust - drag - 9.81 * Math.sin(p.pitch)) * dt, 8, 92);

    const sink = p.speed < 27 ? (27 - p.speed) * 0.5 : 0;
    p.vs = p.speed * Math.sin(p.pitch) - sink;
    // Ground effect: a cushion of air over a strip softens the last metres,
    // so a well-flown approach settles instead of dropping in.
    const agl = p.y - ground;
    if (p.vs < 0 && agl < 16 && (onRunway(w.destRw, p.x, p.z, 34) || onRunway(w.startRw, p.x, p.z, 34))) {
      p.vs *= 0.68 + 0.32 * (agl / 16);
    }
    // Settle assist: lined up over a strip, slow and low, the plane sinks
    // the last metres onto the wheels instead of floating the whole length.
    const overStrip = onRunway(w.destRw, p.x, p.z, 10) || onRunway(w.startRw, p.x, p.z, 10);
    if (overStrip && agl < 13 && p.speed < 42 && p.vs < 2.6) p.vs -= 3.6 * (1 - agl / 13) + 0.8;
    const fx = Math.sin(p.heading) * Math.cos(p.pitch);
    const fz = Math.cos(p.heading) * Math.cos(p.pitch);
    p.x += (fx * p.speed + wind.x * 0.82) * dt;
    p.z += (fz * p.speed + wind.z * 0.82) * dt;
    p.y += p.vs * dt;
    p.wobble = wind.gust * m.gust * 0.012;

    checkRing(game, prev);
    const g2 = w.heightAt(p.x, p.z);
    if (p.y <= g2 + 2.4 && p.vs <= 0.5) touchDown(game, g2);
    if (p.y > 620) { p.y = 620; p.pitch = Math.min(p.pitch, 0); say(game, 'That is high enough, courier.'); }
  }

  // Warning line for the HUD.
  game.warn = '';
  if (!p.onGround && p.stall) game.warn = 'STALL — nose down, add power!';
  else if (!p.onGround && p.y - ground < 26 && p.vs < -7) game.warn = 'SINK RATE!';
  else if (game.fuel < 18 && game.fuel > 0) game.warn = 'LOW FUEL';

  // A fading vapour trail makes speed readable in screenshots and play.
  game.trail.push({ x: p.x, y: p.y - 0.6, z: p.z });
  if (game.trail.length > 90) game.trail.shift();
}

function checkRing(game, prev) {
  const ring = game.world.rings[game.ringIdx];
  if (!ring) return;
  const p = game.plane;
  const nx = Math.sin(ring.heading), nz = Math.cos(ring.heading);
  const dPrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const dNow = (p.x - ring.x) * nx + (p.z - ring.z) * nz;
  if (dPrev === 0 || Math.sign(dPrev) === Math.sign(dNow)) return;
  const t = dPrev / (dPrev - dNow);
  const cx = prev.x + (p.x - prev.x) * t;
  const cy = prev.y + (p.y - prev.y) * t;
  const cz = prev.z + (p.z - prev.z) * t;
  const dist = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  if (dist <= ring.r) {
    ring.passed = true;
    ring.centre = clamp(1 - dist / ring.r, 0, 1);
    game.ringsHit++;
    const pts = Math.round(400 + ring.centre * 600);
    game.ringScore += pts;
    game.ringIdx++;
    const left = game.world.rings.length - game.ringIdx;
    say(game, ring.centre > 0.82 ? `Dead centre! +${pts}` : `Ring ${game.ringsHit} threaded! +${pts}${left ? ` — ${left} to go` : ' — now land at ' + game.mission.to}`);
    game.events.push({ type: 'ring', centre: ring.centre, x: ring.x, y: ring.y, z: ring.z });
  } else if (dist <= ring.r * 2.4) {
    say(game, 'So close — circle back through the gold ring!');
    game.events.push({ type: 'miss' });
  }
}

function touchDown(game, ground) {
  const p = game.plane, w = game.world;
  const dest = w.destRw, start = w.startRw;
  const onDest = onRunway(dest, p.x, p.z, 6);
  const onStart = onRunway(start, p.x, p.z, 6);
  const align = (rw) => Math.min(
    Math.abs(angleDelta(p.heading, rw.heading)),
    Math.abs(angleDelta(p.heading, rw.heading + Math.PI)),
  );
  const sink = -p.vs;

  if (ground < 1.5 && !onDest && !onStart) {
    game.phase = 'over';
    game.failReason = sink > 3 || p.speed > 42
      ? 'You hit the sea hard. The crate is fish food now.'
      : 'A gentle ditching — you and the crate float, but the delivery does not.';
    game.events.push({ type: 'splash' });
    p.y = 1.2;
    return;
  }

  if ((onDest || onStart) && align(onDest ? dest : start) < 0.58 && Math.abs(p.bank) < 0.68) {
    if (sink > 7.5) return crash(game, 'You slammed the strip and the gear folded.');
    const hard = sink > 3.6;
    if (hard) game.integrity = Math.max(0, game.integrity - (sink - 3) * 9);
    game.events.push({ type: 'thud', hard });
    p.y = ground + 1.7;
    p.vs = 0; p.pitch = 0; p.bank = 0;
    p.onGround = true;
    if (onDest && game.ringIdx >= w.rings.length) {
      finishLanding(game, sink, align(dest));
    } else if (onDest) {
      say(game, 'Wrong order, courier — the rings come first, then land!');
    } else {
      say(game, hard ? 'Ouch. The crate rattled.' : 'Back on the home strip.');
    }
    return;
  }

  if (sink > 5.5 || p.speed > 40 || Math.abs(p.bank) > 0.65) {
    return crash(game, ground < 4 ? 'You bellied onto the beach at speed.' : 'You flew into the hillside.');
  }
  // A rough field landing: survivable, but the delivery is over.
  game.integrity = Math.max(0, game.integrity - 35);
  game.phase = 'over';
  game.failReason = 'A rough landing in the scrub. The plane is fine; the schedule is not.';
  game.events.push({ type: 'thud', hard: true });
  p.y = ground + 1.7; p.speed = 0; p.onGround = true;
}

function crash(game, reason) {
  game.phase = 'over';
  game.failReason = reason;
  game.integrity = Math.max(0, game.integrity - 70);
  game.plane.speed = 0;
  game.plane.onGround = true;
  game.events.push({ type: 'crash' });
}

function finishLanding(game, sink, alignErr) {
  const m = game.mission;
  const gentle = clamp(1 - sink / 6, 0, 1);
  const aligned = clamp(1 - alignErr / 0.42, 0, 1);
  const local = runwayLocal(game.world.destRw, game.plane.x, game.plane.z);
  const centred = clamp(1 - Math.abs(local.across) / (game.world.destRw.width / 2), 0, 1);
  const landingScore = Math.round(600 * gentle + 400 * aligned + 300 * centred);
  const timeScore = Math.max(0, Math.round((m.par * 1.6 - game.time) * 6));
  const cargoScore = Math.round(game.integrity * 5);
  const fuelScore = Math.round(game.fuel * 3);
  const total = game.ringScore + landingScore + timeScore + cargoScore + fuelScore;
  const maxRings = game.world.rings.length * 1000;
  const frac = total / (maxRings + 1300 + 900 + 500 + 300);
  game.landing = {
    sink, gentle, aligned, centred, landingScore, timeScore, cargoScore, fuelScore,
    total, stars: frac > 0.72 ? 3 : frac > 0.5 ? 2 : 1,
    verdict: sink < 1.2 ? 'A feather. The mangoes did not even roll.'
      : sink < 2.6 ? 'Smooth work, courier.'
      : sink < 4 ? 'Firm, but the crate survived.'
      : 'That landing will be talked about at the harbour.',
  };
  game.phase = 'result';
  game.finished = true;
  game.events.push({ type: 'win' });
}

export function objective(game) {
  const ring = game.world.rings[game.ringIdx];
  if (ring) return { kind: 'ring', x: ring.x, y: ring.y, z: ring.z, label: `Ring ${game.ringIdx + 1}/${game.world.rings.length}` };
  const rw = game.world.destRw;
  return { kind: 'runway', x: rw.x, y: rw.elev + 10, z: rw.z, label: `Land at ${game.mission.to}` };
}
