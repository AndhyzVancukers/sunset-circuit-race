// Sunset Circuit — the cars: arcade physics, the AI drivers, and lap bookkeeping.
// One car is a point with a heading and a velocity vector; steering rotates the
// heading, the engine pushes along it, and the tyres kill sideways slide —
// less so when the car is drifting through a fast corner.

import { HALF_WIDTH, indexDelta, nearestSample, pointAt } from './track.js';

export const MAX_SPEED = 430; // px/s, about 235 km/h on the HUD
const ENGINE_ACCEL = 310;
const BRAKE_ACCEL = 520;
const REVERSE_MAX = 130;
const CAR_LENGTH = 34;
const CAR_WIDTH = 18;

const CHECKPOINTS = [0.25, 0.5, 0.75];

export function makeCar(spec) {
  return {
    name: spec.name,
    color: spec.color,
    accent: spec.accent,
    number: spec.number,
    isPlayer: !!spec.isPlayer,
    skill: spec.skill ?? 1,
    lane: spec.lane ?? 0,
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0,
    prog: 0, sampleIndex: 0,
    lap: 1, lapsDone: 0,
    checkpoints: [false, false, false],
    prevLapProg: 0,
    lapStart: 0, lapTimes: [], bestLap: null,
    finished: false, finishTime: null,
    offTrack: false, drifting: false, skidding: false,
    speed: 0,
  };
}

/** Put a car on the grid: `back` px behind the start line, `lane` px off centre. */
export function placeOnGrid(car, track, back, lane) {
  const p = pointAt(track, -back);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  car.x = p.x + nx * lane;
  car.y = p.y + ny * lane;
  car.angle = p.angle;
  car.vx = 0;
  car.vy = 0;
  car.prog = -back;
  car.sampleIndex = p.index;
  car.lap = 1;
  car.lapsDone = 0;
  car.checkpoints = [false, false, false];
  car.prevLapProg = 0;
  car.lapStart = 0;
  car.lapTimes = [];
  car.bestLap = null;
  car.finished = false;
  car.finishTime = null;
  car.speed = 0;
  // Lap progress starts just before the line, so prevLapProg must start
  // there too — otherwise every checkpoint looks already crossed.
  car.prevLapProg = ((car.prog % track.total) + track.total) % track.total;
}

/** How fast the road ahead lets a car go: corners cap speed by their curvature. */
export function cornerSpeedLimit(track, index, skill) {
  let worst = 0.0004;
  for (let k = 0; k < 42; k += 1) {
    const c = track.curvature[(index + k) % track.count];
    if (c > worst) worst = c;
  }
  return Math.min(MAX_SPEED * skill, Math.sqrt(980 / worst));
}

/** Steering + throttle for a driver chasing the centreline ahead of it. */
export function autopilotInput(car, track, skill) {
  const look = 9 + Math.round((car.speed / MAX_SPEED) * 16);
  const target = pointAt(track, track.cum[car.sampleIndex] + look * track.ds);
  // Each AI holds its own line through the corner: shift the aim point sideways.
  const aimX = target.x - Math.sin(target.angle) * car.lane;
  const aimY = target.y + Math.cos(target.angle) * car.lane;
  const want = Math.atan2(aimY - car.y, aimX - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const limit = cornerSpeedLimit(track, car.sampleIndex, skill);
  return {
    steer,
    throttle: car.speed < limit ? 1 : 0,
    brake: car.speed > limit + 26 ? 1 : 0,
  };
}

/** Advance one car a step: engine, steering, drift, grass, walls. */
export function stepCar(car, input, track, dt) {
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);
  const rightX = -fwdY;
  const rightY = fwdX;
  let vFwd = car.vx * fwdX + car.vy * fwdY;
  let vLat = car.vx * rightX + car.vy * rightY;

  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  const oldIndex = car.sampleIndex;
  const dx = track.points[near][0] - car.x;
  const dy = track.points[near][1] - car.y;
  const dist = Math.hypot(dx, dy);
  car.sampleIndex = near;
  car.offTrack = dist > HALF_WIDTH + 4;

  // Engine and brakes along the heading.
  const accel = car.offTrack ? ENGINE_ACCEL * 0.42 : ENGINE_ACCEL;
  if (input.throttle > 0) vFwd += accel * dt * input.throttle;
  if (input.brake > 0) vFwd -= BRAKE_ACCEL * dt * input.brake;
  if (input.throttle <= 0 && input.brake <= 0) vFwd -= vFwd * 0.35 * dt;
  if (vFwd < -REVERSE_MAX) vFwd = -REVERSE_MAX;
  const cap = car.offTrack ? 175 : MAX_SPEED;
  if (vFwd > cap) vFwd -= (vFwd - cap) * Math.min(1, 3 * dt);

  // Steering: sharper at speed, and a hard turn at speed breaks the rear loose.
  const grip = Math.min(1, Math.abs(vFwd) / 130);
  const turnRate = input.steer * 2.7 * grip * (vFwd >= 0 ? 1 : -1);
  car.angle += turnRate * dt;
  const hardTurn = Math.abs(input.steer) > 0.72 && Math.abs(vFwd) > 255;
  car.drifting = hardTurn;
  car.skidding = hardTurn || (input.brake > 0 && Math.abs(vFwd) > 300);

  // Tyres: sideways slide dies fast on tarmac, slowly while drifting or on grass.
  const latDecay = car.drifting ? 2.2 : car.offTrack ? 5.5 : 9.5;
  vLat *= Math.exp(-latDecay * dt);

  const nFwdX = Math.cos(car.angle);
  const nFwdY = Math.sin(car.angle);
  const nRightX = -nFwdY;
  const nRightY = nFwdX;
  car.vx = nFwdX * vFwd + nRightX * vLat;
  car.vy = nFwdY * vFwd + nRightY * vLat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Walls: the grass runs out — shove the car back onto the road and bleed speed.
  const after = nearestSample(track, car.x, car.y, car.sampleIndex);
  const ax = track.points[after][0] - car.x;
  const ay = track.points[after][1] - car.y;
  const aDist = Math.hypot(ax, ay);
  if (aDist > HALF_WIDTH + 30) {
    const push = (aDist - (HALF_WIDTH + 30)) / aDist;
    car.x += ax * push;
    car.y += ay * push;
    const outward = (car.vx * ax + car.vy * ay) / aDist;
    if (outward < 0) {
      car.vx -= (ax / aDist) * outward * 1.4;
      car.vy -= (ay / aDist) * outward * 1.4;
    }
    car.speed = Math.hypot(car.vx, car.vy);
    car.sampleIndex = after;
  }
  // Fold the movement into lap progress (arc length along the centreline).
  car.prog += indexDelta(track, oldIndex, car.sampleIndex);
}

/** Fold the car's movement into lap progress and checkpoint flags. */
export function updateProgress(car, track, raceTime, totalLaps) {
  const lapProg = ((car.prog % track.total) + track.total) % track.total;
  const prev = car.prevLapProg;
  for (let c = 0; c < CHECKPOINTS.length; c += 1) {
    const mark = CHECKPOINTS[c] * track.total;
    if (!car.checkpoints[c] && prev < mark && lapProg >= mark) car.checkpoints[c] = true;
  }
  // Crossed the line: a lap counts only when every checkpoint was passed.
  if (prev > track.total * 0.85 && lapProg < track.total * 0.15) {
    if (car.checkpoints.every(Boolean)) {
      car.lapsDone += 1;
      car.lap = Math.min(totalLaps, car.lapsDone + 1);
      const lapTime = raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = raceTime;
      if (car.lapsDone >= totalLaps && !car.finished) {
        car.finished = true;
        car.finishTime = raceTime;
      }
    }
    car.checkpoints = [false, false, false];
  }
  car.prevLapProg = lapProg;
}

/** Push overlapping cars apart so the field cannot drive through itself. */
export function resolveCollisions(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 36;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const swap = 0.25;
        const avx = a.vx;
        const avy = a.vy;
        a.vx = a.vx * (1 - swap) + b.vx * swap;
        a.vy = a.vy * (1 - swap) + b.vy * swap;
        b.vx = b.vx * (1 - swap) + avx * swap;
        b.vy = b.vy * (1 - swap) + avy * swap;
      }
    }
  }
}

export { CAR_LENGTH, CAR_WIDTH };
