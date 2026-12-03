// Sunset Circuit — bootstrap: build the race, then either stage a screenshot
// scene (?shot=start|play|finish|end) or leave the title screen up to play.

import { createGame } from './game.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const game = createGame(canvas);

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  const screen = stageShot(shot, game);
  game.screen = screen;
  game.debug.freeze();
  window.__shotReady = true;
}

window.__race = game;
