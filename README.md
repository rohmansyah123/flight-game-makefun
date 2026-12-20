# Camar Courier — Archipelago Run

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/rohmansyah123/flight-game-makefun/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/rohmansyah123/flight-game-makefun/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete, original flight game for the browser. You fly **Camar-1**, a
cheerful little high-wing cargo plane, between tropical islands: take off
from the home strip, thread every golden checkpoint ring in order, and land
gently on the far runway with the crate intact. Three missions — a morning
mango run, a windy medicine dash, and a gusty dusk express to the lighthouse
— over a seeded archipelago of palm islands, sailboats, birds and clouds.
Every picture and sound is generated in code: no image, font or audio
assets, no libraries, no network requests.

## How to fly

- **SHIFT / W** throttle up, **CTRL / S** throttle down. Roll past 60 kt and
  pull **↑** to lift off.
- **↑ / ↓** pitch, **← / →** or **A / D** bank to turn (turns are
  coordinated — bank is how you steer). **SPACE** is the air-brake.
- **Drag the mouse** to steer pitch and bank together. **P** pause,
  **H** help, **M** mute, **R** restart the run.
- The flight model is arcade-true: pitch trades speed for height, slow
  nose-high flight **stalls** (nose down + power to recover), trade winds
  and gusts push you sideways, and fuel burns with throttle.
- **Scoring:** each ring pays 400–1,000 pts by how dead-centre you thread
  it; the landing is judged on sink rate, runway alignment and centreline;
  time under par, fuel left and an un-rattled crate add the rest. Three
  stars if you fly it beautifully.

The cockpit is fully instrumented: compass tape, airspeed and altitude
tapes, artificial horizon, dial gauges, throttle/fuel/vertical-speed bars,
crate-integrity lamp, minimap with the route, and an objective arrow that
pins to the screen edge when the next ring is out of view. Engine and wind
sound is a WebAudio synth that follows your throttle and airspeed.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

The game is the static `game/` folder (plain HTML/JS modules, no build
step, works offline in desktop Chrome). `?seed=N` grows a deterministic
archipelago; `?shot=start|flight|ring|landing|result&seed=1` shows the
screenshot states. `node main.ts` with `MAKEFUN_OUTPUT_DIR` set copies
`game/` and `screenshots/` out and writes the make.fun `dossier.json`.

## Structure

- `game/src/world.js` — missions, seeded islands, runways, rings, scenery
- `game/src/state.js` — flight model, stall/wind/fuel, ring and landing rules
- `game/src/render.js` — chase-camera perspective renderer, terrain, plane
- `game/src/hud.js` — instruments, minimap, and every screen
- `game/src/input.js` — keyboard stick, throttle lever, mouse drag steering
- `game/src/audio.js` — synthesized engine, wind and effects, no audio files
- `game/src/shots.js` — the representative screenshot states
- `game/src/main.js` — screen flow, frame loop, particles

---

<sub>Entered on [make.fun](https://make.fun/?ref=s5gdk4g7&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
