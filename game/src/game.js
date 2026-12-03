// Sunset Circuit — the race itself: screens, timing, input, the countdown and
// the finish. It owns the loop and the state; the physics live in cars.js and
// the drawing in render.js.

import { buildDecor, buildTrack } from './track.js';
import { autopilotInput, makeCar, placeOnGrid, resolveCollisions, stepCar, updateProgress } from './cars.js';
import { createSound } from './audio.js';
import { draw, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

export const TOTAL_LAPS = 3;
const STEP = 1 / 60;
const COUNTDOWN_STEP = 0.8;

const RIVALS = [
  { name: 'Mara', color: '#2f6fd0', accent: '#9ec2f2', number: 7, skill: 0.97, lane: -20 },
  { name: 'Kiko', color: '#2e9e5b', accent: '#8fd6a8', number: 12, skill: 0.94, lane: 20 },
  { name: 'Vera', color: '#7b4bc0', accent: '#c3a6e8', number: 23, skill: 0.9, lane: -20 },
];

export function createGame(canvas) {
  const ctx = canvas.getContext('2d');
  const track = buildTrack();
  const decor = buildDecor(track);
  const sound = createSound();

  const game = {
    track, decor, sound,
    screen: SCREEN_TITLE,
    totalLaps: TOTAL_LAPS,
    cars: [],
    player: null,
    raceTime: 0,
    countdown: 0,
    countdownValue: 3,
    animTime: 0,
    skids: [],
    autoDrive: false, // debug + screenshot staging: the autopilot drives the player
    finished: false,
  };

  function resetRace() {
    game.cars = [
      makeCar({ name: 'You', color: '#e8452c', accent: '#ffb03a', number: 1, isPlayer: true, lane: 20 }),
      ...RIVALS.map((r) => makeCar(r)),
    ];
    // Player starts at the back of the grid; the rivals start ahead of it.
    placeOnGrid(game.cars[0], track, 160, 20);
    placeOnGrid(game.cars[1], track, 25, -20);
    placeOnGrid(game.cars[2], track, 70, 20);
    placeOnGrid(game.cars[3], track, 115, -20);
    game.player = game.cars[0];
    game.raceTime = 0;
    game.skids = [];
    game.finished = false;
    for (const car of game.cars) car.lapStart = 0;
  }

  function startCountdown() {
    resetRace();
    game.screen = SCREEN_COUNTDOWN;
    game.countdown = COUNTDOWN_STEP * 3;
    game.countdownValue = 3;
    sound.count(false);
  }

  function goRace() {
    game.screen = SCREEN_RACE;
    game.countdownValue = 0;
    sound.count(true);
  }

  function finishRace() {
    game.screen = SCREEN_RESULTS;
    game.finished = true;
    sound.fanfare();
    sound.engine(0, false);
    sound.skid(false);
  }

  /** Where a car stands in the field: finished cars first, then by lap progress. */
  game.positionOf = function positionOf(car) {
    const rank = [...game.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
      return b.prog - a.prog;
    });
    return rank.indexOf(car) + 1;
  };

  const keys = new Set();

  function playerInput() {
    if (game.autoDrive) return autopilotInput(game.player, track, 1);
    const up = keys.has('ArrowUp') || keys.has('KeyW');
    const down = keys.has('ArrowDown') || keys.has('KeyS');
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    return {
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
    };
  }

  function dropSkid(car) {
    const backX = car.x - Math.cos(car.angle) * 12;
    const backY = car.y - Math.sin(car.angle) * 12;
    const px = -Math.sin(car.angle);
    const py = Math.cos(car.angle);
    for (const side of [-7, 7]) {
      game.skids.push({
        x1: backX + px * side, y1: backY + py * side,
        x2: backX - car.vx * STEP + px * side, y2: backY - car.vy * STEP + py * side,
        life: 1,
      });
    }
    if (game.skids.length > 420) game.skids.splice(0, game.skids.length - 420);
  }

  /** One fixed physics step. Pure simulation: no rendering, no sound. */
  function step(dt) {
    if (game.frozen) return;
    game.animTime += dt;
    if (game.screen === SCREEN_COUNTDOWN) {
      const before = Math.ceil(game.countdown / COUNTDOWN_STEP);
      game.countdown -= dt;
      const after = Math.ceil(game.countdown / COUNTDOWN_STEP);
      game.countdownValue = Math.max(0, after);
      if (after < before && after > 0) sound.count(false);
      if (game.countdown <= 0) goRace();
      return;
    }
    if (game.screen !== SCREEN_RACE) return;
    game.raceTime += dt;
    for (const car of game.cars) {
      if (car.finished) continue;
      const input = car.isPlayer ? playerInput() : autopilotInput(car, track, car.skill);
      stepCar(car, input, track, dt);
      updateProgress(car, track, game.raceTime, TOTAL_LAPS);
      if (car.skidding) dropSkid(car);
    }
    resolveCollisions(game.cars);
    for (const skid of game.skids) skid.life -= dt * 0.12;
    game.skids = game.skids.filter((s) => s.life > 0);
    if (game.player.finished) finishRace();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
    frame.last = now;
    step(dt);
    // Live sound follows the player's speed and slides.
    if (game.screen === SCREEN_RACE) {
      sound.engine(Math.min(1, game.player.speed / 430), true);
      sound.skid(game.player.skidding);
    } else {
      sound.engine(0, false);
      sound.skid(false);
    }
    draw(ctx, game);
    requestAnimationFrame(frame);
  }

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    sound.unlock();
    if (e.code === 'KeyM') {
      sound.setMuted(!sound.isMuted());
      return;
    }
    if (e.code === 'KeyR') {
      if (game.screen !== SCREEN_TITLE) startCountdown();
      return;
    }
    if (e.code === 'KeyP') {
      if (game.screen === SCREEN_RACE) game.screen = SCREEN_PAUSED;
      else if (game.screen === SCREEN_PAUSED) game.screen = SCREEN_RACE;
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      if (game.screen === SCREEN_TITLE || game.screen === SCREEN_RESULTS) startCountdown();
      else if (game.screen === SCREEN_PAUSED) game.screen = SCREEN_RACE;
    }
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onClick() {
    sound.unlock();
    if (game.screen === SCREEN_TITLE || game.screen === SCREEN_RESULTS) startCountdown();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onClick);

  resetRace();
  requestAnimationFrame(frame);

  // Test + screenshot hooks: the same step function the live loop uses.
  game.debug = {
    state: () => ({
      screen: game.screen,
      lap: game.player.lap,
      lapsDone: game.player.lapsDone,
      speed: Math.round(game.player.speed),
      position: game.positionOf(game.player),
      raceTime: game.raceTime,
      finished: game.player.finished,
      checkpoints: [...game.player.checkpoints],
      prog: Math.round(game.player.prog),
    }),
    setAutoDrive(on) { game.autoDrive = on; },
    /** Hold the staged frame still: the live loop keeps drawing, not stepping. */
    freeze() { game.frozen = true; },
    keys() { return [...keys]; },
    fastForward(seconds) {
      const steps = Math.round(seconds / STEP);
      for (let i = 0; i < steps; i += 1) step(STEP);
    },
    skipCountdown() { if (game.screen === SCREEN_COUNTDOWN) { game.countdown = 0; goRace(); } },
  };
  return game;
}
