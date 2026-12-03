// The cars: one arcade physics model shared by the player and the rivals, and
// the AI driver that steers the rivals around the racing line. A car keeps a
// velocity vector; steering rotates the nose and the tyres scrub the sideways
// part of the velocity away — less grip when drifting, so a slide reads.
import { bendAhead, lateralOffset, nearestIndex, pointAhead } from './track.js';

const CAR_LENGTH = 44;
const CAR_WIDTH = 22;

export function createCar(spec) {
  return {
    name: spec.name,
    color: spec.color,
    dark: spec.dark,
    body: spec.body ?? 'standard',
    isPlayer: spec.isPlayer ?? false,
    // Chassis numbers (player picks one; rivals get a blend of the middle car).
    topSpeed: spec.topSpeed,
    accel: spec.accel,
    brake: spec.brake,
    grip: spec.grip,
    drift: spec.drift,
    steer: spec.steer,
    skill: spec.skill ?? 1,
    aggression: spec.aggression ?? 0.5,
    // Dynamic state.
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    drifting: false,
    offTrack: false,
    // Race bookkeeping, owned by race.js but carried here for convenience.
    trackIndex: 0,
    lap: 0,
    progress: 0,
    totalProgress: 0,
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lastLap: 0,
    lapStart: 0,
    maxProgressSinceLap: 0,
    // AI state.
    targetOffset: 0,
    aiSteer: 0,
    aiThrottle: 0,
  };
}

/** Put a car on the grid: `slot` 0 is the front row, two cars a row. */
export function placeOnGrid(car, track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const behind = 26 + row * 52;
  const total = track.total;
  const stepLen = track.lapLength / total;
  const index = (total - Math.round(behind / stepLen) + total) % total;
  const t = track.tangent[index];
  const c = track.centre[index];
  const lateral = side * track.halfWidth * 0.45;
  car.x = c[0] + -t[1] * lateral;
  car.y = c[1] + t[0] * lateral;
  car.angle = Math.atan2(t[1], t[0]);
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.trackIndex = index;
  car.lap = 0;
  car.progress = index / total;
  car.totalProgress = car.progress;
  car.maxProgressSinceLap = car.progress;
  car.finished = false;
  car.finishTime = 0;
  car.bestLap = 0;
  car.lastLap = 0;
  car.lapStart = 0;
  car.drifting = false;
  car.offTrack = false;
}

/**
 * One physics step. `drive` is { steer (-1..1), throttle (0..1), brake (0..1),
 * handbrake (bool) }. Returns true while the car is visibly sliding.
 */
export function stepCar(car, drive, dt, track) {
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  const lateralSpeed = car.vx * -forwardY + car.vy * forwardX;

  // Steering bites harder the slower you go, and not at all standing still.
  const steerAuthority = Math.min(1, Math.abs(forwardSpeed) / 14);
  const turnRate = car.steer * steerAuthority * (forwardSpeed >= 0 ? 1 : -1)
    * (1 - Math.min(0.45, Math.abs(forwardSpeed) / car.topSpeed * 0.45));
  car.angle += drive.steer * turnRate * dt;

  // Engine and brakes work along the nose.
  let accel = 0;
  if (drive.throttle > 0) accel += car.accel * drive.throttle * Math.max(0, 1 - forwardSpeed / car.topSpeed);
  if (drive.brake > 0) accel -= car.brake * drive.brake * (forwardSpeed > 0.5 ? 1 : 0.35);
  // Reverse: holding brake at a standstill backs the car up, slowly.
  if (drive.brake > 0 && forwardSpeed <= 0.5) accel -= car.accel * 0.35 * drive.brake;
  const newForwardX = Math.cos(car.angle);
  const newForwardY = Math.sin(car.angle);
  car.vx += newForwardX * accel * dt;
  car.vy += newForwardY * accel * dt;

  // Tyres: the sideways velocity is scrubbed away every step. On grass the
  // grip is poor and the car drags; handbrake (or a hard steer at speed)
  // lets the tail hang out, which is what a drift is.
  const index = nearestIndex(track, car.x, car.y, car.trackIndex);
  car.trackIndex = index;
  const off = Math.abs(lateralOffset(track, index, car.x, car.y)) > track.halfWidth - 4;
  car.offTrack = off;
  const sliding = drive.handbrake || (Math.abs(drive.steer) > 0.85 && Math.abs(forwardSpeed) > 26);
  const gripRate = off ? 2.2 : (sliding ? 2.6 * car.drift : 9.5 * car.grip);
  const keep = Math.exp(-gripRate * dt);
  const f2x = Math.cos(car.angle);
  const f2y = Math.sin(car.angle);
  const fSpeed = car.vx * f2x + car.vy * f2y;
  const lSpeed = car.vx * -f2y + car.vy * f2x;
  const newLSpeed = lSpeed * keep;
  car.vx = f2x * fSpeed + -f2y * newLSpeed;
  car.vy = f2y * fSpeed + f2x * newLSpeed;

  // Drag: air, and a lot more of it on the grass.
  const drag = off ? 0.9 : 0.12;
  const dragKeep = Math.exp(-drag * dt);
  car.vx *= dragKeep;
  car.vy *= dragKeep;

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.drifting = sliding && Math.abs(lSpeed) > 6;

  // Soft wall: beyond the verge the car is pushed back and scrubbed of speed.
  const after = nearestIndex(track, car.x, car.y, car.trackIndex);
  car.trackIndex = after;
  const dist = Math.abs(lateralOffset(track, after, car.x, car.y));
  const limit = track.halfWidth + 42;
  if (dist > limit) {
    const t = track.tangent[after];
    const c = track.centre[after];
    const side = lateralOffset(track, after, car.x, car.y) > 0 ? 1 : -1;
    const target = track.halfWidth + 30;
    car.x = c[0] + -t[1] * side * target;
    car.y = c[1] + t[0] * side * target;
    car.vx *= 0.55;
    car.vy *= 0.55;
    car.speed = Math.hypot(car.vx, car.vy);
  }
  return car.drifting;
}

/**
 * Keep two cars from overlapping. The fix is positional only — the cars are
 * pushed apart and the part of their relative velocity that drives them
 * together is damped — never a velocity kick: a kick per pair per frame is
 * what used to weld a bunched field into a pile that could not move.
 */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR_LENGTH * 0.72;
  if (dist === 0 || dist >= min) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (min - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const closing = rvx * nx + rvy * ny;
  if (closing < 0) {
    const damp = -closing * 0.4;
    a.vx -= nx * damp;
    a.vy -= ny * damp;
    b.vx += nx * damp;
    b.vy += ny * damp;
  }
}

/**
 * The AI driver. It aims at a point up the road on its own racing line, brakes
 * for the bend it can see coming, steers around a car sitting ahead of it, and
 * rubber-bands a little toward the player so the field stays close for a
 * whole race. `others` is the field, for the avoidance check.
 */
export function driveAI(car, track, player, dt, others) {
  // Don't run into the car ahead: if one is close and in front, aim a little
  // to the side of it and lift, instead of piling into its bumper.
  let avoidShift = 0;
  let avoidLift = 1;
  if (others) {
    let nearest = null;
    let nearestDist = 46;
    for (const other of others) {
      if (other === car || other.finished) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= nearestDist || dist === 0) continue;
      const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      if (ahead < 6) continue;
      nearest = other;
      nearestDist = dist;
    }
    if (nearest) {
      const side = lateralOffset(track, car.trackIndex, nearest.x, nearest.y) >= 0 ? -1 : 1;
      avoidShift = side * 34;
      avoidLift = 0.85;
    }
  }

  const lookAhead = 26 + car.speed * 0.9;
  const target = pointAhead(track, car.trackIndex, lookAhead, car.targetOffset + avoidShift);
  const dx = target[0] - car.x;
  const dy = target[1] - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  car.aiSteer = Math.max(-1, Math.min(1, diff * 2.2));

  // Corner speed: the sharper the bend ahead, the earlier it lifts.
  const bend = bendAhead(track, car.trackIndex, 60 + car.speed * 1.6);
  const cornerSpeed = 62 - Math.min(34, bend * 260);
  // Rubber band: a rival behind the player runs a touch quicker, one ahead a
  // touch slower, so nobody ever disappears up the road.
  let targetSpeed = cornerSpeed * car.skill;
  if (player && !player.finished) {
    const gap = player.totalProgress - car.totalProgress;
    targetSpeed *= 1 + Math.max(-0.06, Math.min(0.08, gap * 2.2));
  }
  targetSpeed *= avoidLift;
  const forwardSpeed = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  car.aiThrottle = forwardSpeed < targetSpeed ? 1 : 0;
  const braking = forwardSpeed > targetSpeed + 4;
  return {
    steer: car.aiSteer,
    throttle: car.aiThrottle,
    brake: braking ? 1 : 0,
    handbrake: false,
  };
}

export { CAR_LENGTH, CAR_WIDTH };
