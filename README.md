# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/jkai7339/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/jkai7339/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Ridge Grand Prix — an original top-down arcade racing game built for make.fun's "Make the best racing game" bounty. Pick one of three chassis, then race three laps of the Ember Ridge Circuit against five rivals: brake early for the hairpin, drift the S-curves, and mind the grass — it eats your speed.

## About

- **The track:** Ember Ridge Circuit, a 4.2 km original loop — a long main straight, a tight hairpin, S-curves and a fast top sweeper, with red-and-white kerbs and a checkered start/finish line.
- **The cars:** three player chassis that drive differently (Comet S balanced, Falcon GT top speed, Badger R grip) and five rivals with their own colours, silhouettes and driving styles, rubber-banded so the field stays close all race.
- **The race:** a 3-2-1 lights countdown, 3 laps, live positions, lap and best-lap times, drift and off-track handling, car-to-car contact, and a results table when the field finishes.
- **Feel:** speed lines at full throttle, skid marks and tyre smoke when you drift, a camera that looks ahead into the corner, and fully synthesised WebAudio sound — engine hum, skid hiss, countdown beeps and a finish fanfare. No audio files, no network requests.
- **Tech:** plain HTML5 Canvas and ES modules, no engine and no libraries. The game is static files under `game/` and runs offline from any static server.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. Drive with ↑/W accelerate, ↓/S brake and reverse, ←/→ steer, Space to drift, P to pause, M to mute. The mouse picks a car and clicks the menus.

## Enter it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=jkai7339&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
