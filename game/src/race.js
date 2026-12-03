// The race itself: the grid, the countdown lights, lap counting, positions,
// lap times and the finish. It owns no drawing and no input — main.js feeds
// it the player's drive input each step and render.js reads its state.
import { CHASSIS, RIVALS, TOTAL_LAPS } from './config.js';
import { createCar, placeOnGrid, stepCar, driveAI, collideCars } from './car.js';
import { nearestIndex } from './track.js';
import { shuffle } from './random.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

export function createRace(track, random, chassisIndex) {
  const chassis = CHASSIS[chassisIndex];
  const player = createCar({
    name: 'You',
    color: chassis.color,
    dark: chassis.dark,
    body: 'standard',
    isPlayer: true,
    topSpeed: chassis.topSpeed,
    accel: chassis.accel,
    brake: chassis.brake,
    grip: chassis.grip,
    drift: chassis.drift,
    steer: chassis.steer,
  });
  const cars = [player];
  for (const rival of RIVALS) {
    cars.push(createCar({
      name: rival.name,
      color: rival.color,
      dark: rival.dark,
      body: rival.body,
      topSpeed: 58 + rival.skill * 8,
      accel: 30 + rival.skill * 8,
      brake: 56,
      grip: 0.98,
      drift: 1,
      steer: 2.5,
      skill: rival.skill,
      aggression: rival.aggression,
    }));
  }
  // Grid order is shuffled; the player starts mid-pack so there is a race on.
  const order = shuffle(random, cars.slice());
  order.forEach((car, slot) => {
    placeOnGrid(car, track, slot);
    car.targetOffset = (random() - 0.5) * track.halfWidth * 0.9;
  });
  const race = {
    track,
    cars,
    player,
    phase: PHASE_COUNTDOWN,
    countdown: 3.2,
    countdownShown: 3,
    time: 0,
    lap: 1,
    totalLaps: TOTAL_LAPS,
    positions: cars.slice(),
    finishedCount: 0,
    winner: null,
    finalStandings: null,
  };
  updatePositions(race);
  return race;
}

/** The player's lap, from the car's own progress. */
function syncLap(car, race) {
  const total = race.track.total;
  const progress = car.trackIndex / total;
  const wrapped = progress < 0.08 && car.maxProgressSinceLap > 0.5;
  if (wrapped) {
    // The first crossing is only the short run from the grid to the line, not
    // a lap: it moves the lap counter but records no lap time.
    const completedFullLap = car.lap >= 1;
    car.lap += 1;
    if (completedFullLap) {
      car.lastLap = race.time - car.lapStart;
      if (car.bestLap === 0 || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
    }
    car.lapStart = race.time;
    car.maxProgressSinceLap = progress;
    car.progress = progress;
    car.totalProgress = car.lap + progress;
    return true;
  }
  car.maxProgressSinceLap = Math.max(car.maxProgressSinceLap, progress);
  car.progress = progress;
  car.totalProgress = car.lap + progress;
  return false;
}

function updatePositions(race) {
  race.positions = race.cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
}

export function playerPosition(race) {
  return race.positions.indexOf(race.player) + 1;
}

/**
 * One race step. `drive` is the player's input; during the countdown the cars
 * hold still and the lights count down. Returns events as flags for sound and
 * announcements: 1 = player crossed the line, 2 = race finished for the player.
 */
export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;

export function stepRace(race, drive, dt) {
  let events = 0;
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    race.countdownShown = Math.max(0, Math.ceil(race.countdown));
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      for (const car of race.cars) car.lapStart = 0;
    }
    return events;
  }
  if (race.phase !== PHASE_RACING) return events;
  race.time += dt;

  for (const car of race.cars) {
    if (car.finished) continue;
    const input = car.isPlayer ? drive : driveAI(car, race.track, race.player, dt, race.cars);
    stepCar(car, input, dt, race.track);
    if (car.isPlayer) {
      if (syncLap(car, race)) {
        events |= EVENT_LAP;
        race.lap = car.lap + 1;
        // A 3-lap race from behind the line is four crossings: the start, then
        // the end of laps 1, 2 and 3. The car is done on the fourth.
        if (car.lap > TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = race.time;
          race.finishedCount += 1;
          events |= EVENT_FINISH;
          if (race.finishedCount === 1) race.winner = car;
        }
      }
    } else {
      syncLap(car, race);
      if (car.lap > TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = race.time;
        race.finishedCount += 1;
        if (race.finishedCount === 1) race.winner = car;
      }
    }
  }

  // Car-to-car contact.
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      collideCars(race.cars[i], race.cars[j]);
    }
  }
  updatePositions(race);

  if (race.player.finished && race.finishedCount === race.cars.length) {
    race.phase = PHASE_FINISHED;
    race.finalStandings = race.positions.slice();
  } else if (race.player.finished && race.time - race.player.finishTime > 25) {
    // Everyone else gets 25 seconds after the player finishes, then the
    // result stands with the unfinished cars in track order.
    race.phase = PHASE_FINISHED;
    race.finalStandings = race.positions.slice();
  }
  return events;
}

/** Format a time in seconds as M:SS.mmm for the HUD and the results. */
export function formatTime(seconds) {
  if (!seconds || seconds <= 0 || !Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** The live standings rows for the HUD: position, name, gap to the leader. */
export function standingsRows(race) {
  const leader = race.positions[0];
  return race.positions.map((car, i) => ({
    position: i + 1,
    name: car.name,
    color: car.color,
    isPlayer: car.isPlayer,
    gap: car === leader
      ? 'Leader'
      : (car.finished ? formatTime(car.finishTime) : `+${Math.round((leader.totalProgress - car.totalProgress) * race.track.lapLength)} m`),
  }));
}
