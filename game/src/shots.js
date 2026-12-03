// Staged scenes for screenshots: ?shot=title|race|drift|finish (with &seed=N)
// sets the game up in a fixed, deterministic state and paints it twice, then
// sets window.__shotReady so the screenshot tool knows the frame is settled.
// These are real states of the real game — the race shots run the actual
// simulation for a few seconds from a seeded start.
import { CHASSIS, STEP, TOTAL_LAPS } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createRace, stepRace, PHASE_RACING } from './race.js';
import { createRenderer, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

function driveForward() {
  return { steer: 0, throttle: 1, brake: 0, handbrake: false };
}

function driveCorner(steer) {
  return { steer, throttle: 0.7, brake: 0, handbrake: true };
}

/** Run the race simulation for `seconds` with a scripted player input. */
function simulate(race, seconds, driveFn) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepRace(race, driveFn(i), STEP);
}

function paintTwice(renderer, view, onDone) {
  let painted = 0;
  function paint() {
    renderer.draw(view, STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      if (onDone) onDone();
    }
  }
  requestAnimationFrame(paint);
}

export function stageShot(name, canvas, seed) {
  const track = buildTrack();
  const random = createRandom(seed);
  const renderer = createRenderer(canvas, track);

  if (name === 'title') {
    paintTwice(renderer, { screen: SCREEN_TITLE, chassisIndex: 0, bestLap: 93.456 });
    return;
  }

  if (name === 'race') {
    // Mid-race on lap 2, just past the finish line on the main straight: the
    // checkered line, the pack and the HUD (LAP 2/3, speed, P3/6) all in frame.
    // The cars start just past the line so the 2-second run does not cross it
    // again and the lap stays 2/3.
    const race = createRace(track, random, 0);
    race.phase = PHASE_RACING;
    race.countdown = 0;
    race.countdownShown = 0;
    race.time = 97.4;
    for (const car of race.cars) {
      car.lap = 1;
      car.lapStart = 0;
      car.bestLap = 93.4 + (car.isPlayer ? 0 : 2.1);
      car.lastLap = 95.4;
      car.maxProgressSinceLap = 0.9;
    }
    race.lap = 2;
    // Re-grid everyone just past the line, the player mid-pack, then let
    // them race down the straight so the shot catches the pack at speed.
    const order = race.cars.slice();
    order.forEach((car, i) => {
      const slot = car.isPlayer ? 2 : (i < 2 ? i : i + 1);
      const ahead = 18 + slot * 5;
      const index = ahead % track.total;
      const t = track.tangent[index];
      const c = track.centre[index];
      const lateral = (slot % 2 === 0 ? -1 : 1) * track.halfWidth * 0.4;
      car.x = c[0] + -t[1] * lateral;
      car.y = c[1] + t[0] * lateral;
      car.angle = Math.atan2(t[1], t[0]);
      car.trackIndex = index;
      car.maxProgressSinceLap = index / track.total;
      const speed = 46;
      car.vx = t[0] * speed;
      car.vy = t[1] * speed;
      car.speed = speed;
    });
    simulate(race, 1.6, (i) => (i < 30 ? { steer: 0.1, throttle: 1, brake: 0, handbrake: false } : driveForward()));
    paintTwice(renderer, { screen: SCREEN_RACE, race });
    return;
  }

  if (name === 'drift') {
    // The player sliding through the top S-curves at speed, rivals close.
    const race = createRace(track, random, 2);
    race.phase = PHASE_RACING;
    race.countdown = 0;
    race.countdownShown = 0;
    race.time = 190.7;
    race.lap = 2;
    for (const car of race.cars) {
      car.lap = 1;
      car.lapStart = 0;
      car.bestLap = 93.1;
      car.lastLap = 94.8;
    }
    // Place the pack near sample 380 (the S-curves) and drift through.
    const order = race.cars.slice();
    order.forEach((car, slot) => {
      const ahead = 380 + slot * 8;
      const index = ahead % track.total;
      const t = track.tangent[index];
      const c = track.centre[index];
      const lateral = (slot % 2 === 0 ? -1 : 1) * track.halfWidth * 0.35;
      car.x = c[0] + -t[1] * lateral;
      car.y = c[1] + t[0] * lateral;
      car.angle = Math.atan2(t[1], t[0]) + (car.isPlayer ? 0.12 : 0);
      car.trackIndex = index;
      car.vx = t[0] * 38;
      car.vy = t[1] * 38;
      car.speed = 38;
      car.maxProgressSinceLap = 0.42;
    });
    simulate(race, 1.6, (i) => driveCorner(i < 50 ? 0.9 : -0.4));
    paintTwice(renderer, { screen: SCREEN_RACE, race });
    return;
  }

  if (name === 'finish') {
    // The results screen after a close race: the player P2, times on the board.
    const race = createRace(track, random, 1);
    race.phase = PHASE_RACING;
    race.countdown = 0;
    race.countdownShown = 0;
    race.time = 306.8;
    const times = [289.4, 286.1, 293.8, 297.2, 301.5, 306.8];
    race.cars.forEach((car, i) => {
      car.lap = TOTAL_LAPS + 1;
      car.finished = true;
      car.finishTime = times[i];
      car.bestLap = 92.8 + i * 0.9;
      car.lastLap = 94.0 + i * 0.7;
      car.totalProgress = TOTAL_LAPS + (race.cars.length - i) * 0.001;
    });
    race.positions = race.cars.slice().sort((a, b) => a.finishTime - b.finishTime);
    race.finalStandings = race.positions.slice();
    race.finishedCount = race.cars.length;
    paintTwice(renderer, { screen: SCREEN_RESULTS, race });
    return;
  }

  paintTwice(renderer, { screen: SCREEN_TITLE, chassisIndex: 0, bestLap: 0 });
}
