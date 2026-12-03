// Ember Ridge Grand Prix — boot and the one loop.
// Screens: title (pick a car) → countdown → race → results, with pause.
// ?seed=N fixes the race. ?shot=title|race|drift|finish stages that scene
// instead of running the loop, for screenshots.
import { BEST_KEY, CHASSIS, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createRace, stepRace, EVENT_FINISH, EVENT_LAP, PHASE_FINISHED, PHASE_RACING, playerPosition } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = buildTrack();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

if (shot) {
  stageShot(shot, canvas, seed);
} else {
  runGame();
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  const renderer = createRenderer(canvas, track);
  let screen = SCREEN_TITLE;
  let chassisIndex = 0;
  let best = readBest();
  let race = null;
  let accumulator = 0;
  let last = performance.now();
  let menuMoveCooldown = 0;
  let lastCountdownShown = 3;

  // Debug/testing hooks: the play-test drives the game through these.
  window.__game = {
    get screen() { return screen; },
    get speedKmh() { return race ? Math.round(race.player.speed * 3.6) : 0; },
    get lap() { return race ? race.lap : 0; },
    get position() { return race ? playerPosition(race) : 0; },
    get raceTime() { return race ? race.time : 0; },
    get finished() { return race ? race.player.finished : false; },
    get playerX() { return race ? race.player.x : 0; },
    get playerY() { return race ? race.player.y : 0; },
    get phase() { return race ? race.phase : ''; },
    get bestLap() { return race ? race.player.bestLap : 0; },
  };
  window.__debug = {
    teleportToProgress(progress) {
      if (!race) return false;
      const total = track.total;
      const index = Math.floor(progress * total) % total;
      const t = track.tangent[index];
      const c = track.centre[index];
      const car = race.player;
      car.x = c[0];
      car.y = c[1];
      car.angle = Math.atan2(t[1], t[0]);
      car.trackIndex = index;
      car.vx = t[0] * 30;
      car.vy = t[1] * 30;
      car.speed = 30;
      car.maxProgressSinceLap = Math.max(car.maxProgressSinceLap, progress);
      return true;
    },
  };

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race = createRace(track, createRandom(seed + Date.now() % 100000), chassisIndex);
    screen = SCREEN_RACE;
    lastCountdownShown = 3;
    audio.resume();
    announce(`Racing at Ember Ridge. ${CHASSIS[chassisIndex].name}. 3 laps.`);
  }

  function quitToTitle() {
    race = null;
    screen = SCREEN_TITLE;
    announce('Ember Ridge Grand Prix. Pick a car and press Enter to race.');
  }

  function handleTitle(actions, click, dt) {
    const move = input.menuMove();
    menuMoveCooldown -= dt;
    if (move !== 0 && menuMoveCooldown <= 0) {
      chassisIndex = (chassisIndex + move + CHASSIS.length) % CHASSIS.length;
      menuMoveCooldown = 0.18;
    }
    if (click) {
      const id = renderer.buttonAt(click.x, click.y);
      if (id === 'start') startRace();
      else if (id && id.startsWith('car-')) chassisIndex = Number(id.slice(4));
    }
    if (actions & ACTION_CONFIRM) startRace();
  }

  function handleResults(actions, click) {
    if (click) {
      const id = renderer.buttonAt(click.x, click.y);
      if (id === 'again') startRace();
      else if (id === 'title') quitToTitle();
    }
    if (actions & ACTION_RESTART) startRace();
    else if (actions & ACTION_CONFIRM) quitToTitle();
  }

  function handlePaused(actions, click) {
    if (click) {
      const id = renderer.buttonAt(click.x, click.y);
      if (id === 'resume') screen = SCREEN_RACE;
      else if (id === 'restart') startRace();
      else if (id === 'quit') quitToTitle();
    }
    if (actions & ACTION_PAUSE) screen = SCREEN_RACE;
    else if (actions & ACTION_RESTART) startRace();
  }

  function handleActions(actions, click, dt) {
    if (actions & ACTION_MUTE) audio.setMuted(!audio.isMuted());
    if (screen === SCREEN_TITLE) handleTitle(actions, click, dt);
    else if (screen === SCREEN_RESULTS) handleResults(actions, click);
    else if (screen === SCREEN_PAUSED) handlePaused(actions, click);
    else if (screen === SCREEN_RACE && (actions & ACTION_PAUSE)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  }

  function step() {
    if (!race) return;
    const events = stepRace(race, input.drive(), STEP);
    if (race.phase === PHASE_RACING && race.countdownShown !== lastCountdownShown) {
      lastCountdownShown = race.countdownShown;
      audio.countBeep(race.countdownShown === 0);
    }
    if (events & EVENT_LAP) {
      audio.lapChime();
      announce(race.lap > 3 ? 'Finished.' : `Lap ${race.lap} of 3.`);
    }
    if (events & EVENT_FINISH) {
      audio.fanfare();
      if (race.player.bestLap && (!best || race.player.bestLap < best)) {
        best = race.player.bestLap;
        saveBest(best);
      }
    }
    if (race.phase === PHASE_FINISHED) {
      screen = SCREEN_RESULTS;
      announce(`Race complete. You finished P${playerPosition(race)}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click) audio.resume();
    handleActions(actions, click, dt);
    if (screen === SCREEN_RACE) {
      accumulator += dt;
      let guard = 0;
      while (accumulator >= STEP && screen === SCREEN_RACE && guard < 40) {
        step();
        accumulator -= STEP;
        guard += 1;
      }
      if (guard >= 40) accumulator = 0;
      const player = race.player;
      audio.update(Math.min(1, player.speed / 65), player.drifting, player.offTrack, race.phase === PHASE_RACING);
    } else {
      accumulator = 0;
      audio.update(0, false, false, false);
    }
    renderer.draw({ screen, race, chassisIndex, bestLap: best }, dt);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Ridge Grand Prix. Pick a car and press Enter to race.');
  requestAnimationFrame(frame);
}
