// Sunset Circuit — the screenshot scenes behind ?shot=start|play|finish|end.
// Each one plays the real race forward from a fresh grid with the autopilot
// driving the player, so every frame is what a real race looks like and the
// same seed always gives the same frame.

import { SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;
const PLAY_SECONDS = 16;
const FINISH_GAP = 260; // px before the line the finish scene starts from
const END_GAP = 60; // px before the line the results scene starts from

/** Run the race forward `seconds` with the autopilot at the wheel. */
function drive(game, seconds) {
  game.debug.setAutoDrive(true);
  game.debug.fastForward(seconds);
}

/**
 * Put `game` in the named scene and return the screen to show. The race is
 * always staged from a real grid: title over the parked grid, mid-race after
 * a stretch of driving, the last metres of lap 3, and the results after the
 * player actually crosses the line.
 */
export function stageShot(name, game) {
  game.debug.setAutoDrive(false);
  if (name === 'play') {
    game.screen = SCREEN_COUNTDOWN;
    game.debug.skipCountdown();
    drive(game, PLAY_SECONDS);
    game.debug.setAutoDrive(false);
    return SCREEN_RACE;
  }
  if (name === 'finish' || name === 'end') {
    game.screen = SCREEN_COUNTDOWN;
    game.debug.skipCountdown();
    // Two full laps behind us, then the player is dropped just short of the
    // line on lap 3 with the field close behind.
    game.debug.setAutoDrive(true);
    const gap = name === 'finish' ? FINISH_GAP : END_GAP;
    const target = game.track.total * 3 - gap;
    let guard = 0;
    // Small steps: one big step could jump the car clean over the line.
    while (game.player.prog < target && guard < 60 * 480) {
      game.debug.fastForward(0.25);
      guard += 1;
    }
    game.debug.setAutoDrive(false);
    if (name === 'finish') return SCREEN_RACE;
    // Keep driving until the player crosses the line and the results show.
    game.debug.setAutoDrive(true);
    guard = 0;
    while (game.screen !== SCREEN_RESULTS && guard < 60 * 30) {
      game.debug.fastForward(0.5);
      guard += 1;
    }
    game.debug.setAutoDrive(false);
    return SCREEN_RESULTS;
  }
  return SCREEN_TITLE;
}
