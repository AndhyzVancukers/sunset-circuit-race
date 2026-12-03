// Sunset Circuit — everything the eye sees: grass, kerbs and tarmac, the cars,
// skid marks, the HUD and every screen. Canvas 2D, flat colours, drawn in the
// order a spectator would see them: ground first, cars last, interface on top.

import { HALF_WIDTH, TRACK_WIDTH } from './track.js';
import { CAR_LENGTH, CAR_WIDTH, MAX_SPEED } from './cars.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const W = 1280;
const H = 720;

function tracePath(ctx, track) {
  ctx.beginPath();
  ctx.moveTo(track.points[0][0], track.points[0][1]);
  for (let i = 1; i < track.count; i += 1) ctx.lineTo(track.points[i][0], track.points[i][1]);
  ctx.closePath();
}

function fmtTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function drawTrack(ctx, track, decor) {
  // Grass with a faint mow pattern.
  ctx.fillStyle = '#4d8a3f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let x = 0; x < W; x += 96) ctx.fillRect(x, 0, 48, H);
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let y = 0; y < H; y += 96) ctx.fillRect(0, y, W, 48);

  // Grandstands: stepped rows with a crowd of dots.
  for (const st of decor.stands) {
    ctx.fillStyle = '#5b4a68';
    ctx.fillRect(st.x - 6, st.y - 6, st.w + 12, st.h + 12);
    for (let r = 0; r < 3; r += 1) {
      ctx.fillStyle = ['#7a5f8c', '#6b5478', '#5d4866'][r];
      ctx.fillRect(st.x, st.y + r * (st.h / 3), st.w, st.h / 3 - 2);
    }
    const cols = ['#ffd166', '#ef476f', '#06d6a0', '#f8f9fa', '#118ab2'];
    for (let i = 0; i < 90; i += 1) {
      const px = st.x + 8 + ((i * 37) % (st.w - 16));
      const py = st.y + 5 + ((i * 23) % (st.h - 10));
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(px, py, 4, 4);
    }
  }

  // Trees: dark canopy, lighter crown, little trunk shadow.
  for (const t of decor.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(t.x + 4, t.y + 5, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.shade > 0.5 ? '#2f6b2a' : '#357a30';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Kerbs: a red ring and a white ring, dashed out of phase, hugging the tarmac.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePath(ctx, track);
  ctx.strokeStyle = '#d23b2e';
  ctx.lineWidth = TRACK_WIDTH + 12;
  ctx.setLineDash([30, 30]);
  ctx.stroke();
  tracePath(ctx, track);
  ctx.strokeStyle = '#f2ede2';
  ctx.lineWidth = TRACK_WIDTH + 12;
  ctx.setLineDash([30, 30]);
  ctx.lineDashOffset = 30;
  ctx.stroke();
  ctx.setLineDash([]);

  // Tarmac, then the dashed centre line.
  tracePath(ctx, track);
  ctx.strokeStyle = '#3d4149';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  tracePath(ctx, track);
  ctx.strokeStyle = 'rgba(240,240,230,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([20, 26]);
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx, track);
}

/** The chequered start/finish band across the road at arc length 0. */
function drawStartLine(ctx, track) {
  const p = track.points[0];
  const a = track.angles[0];
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  const cols = 8;
  const rows = 2;
  const cellW = TRACK_WIDTH / cols;
  const cellH = 9;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const off = (c - cols / 2 + 0.5) * cellW;
      const along = (r - rows / 2 + 0.5) * cellH;
      const x = p[0] + nx * off + Math.cos(a) * along;
      const y = p[1] + ny * off + Math.sin(a) * along;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2e8' : '#151515';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.fillRect(-cellW / 2, -cellH / 2, cellW, cellH);
      ctx.restore();
    }
  }
}

function drawSkids(ctx, skids) {
  ctx.strokeStyle = 'rgba(20,20,20,0.4)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const s of skids) {
    ctx.globalAlpha = Math.max(0, s.life);
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#141414';
  for (const [wx, wy] of [[-11, -10], [11, -10], [-11, 10], [11, 10]]) {
    ctx.fillRect(wx - 5, wy - 3, 10, 6);
  }
  // Body: nose, cockpit, spoiler, racing number.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  ctx.fillStyle = car.accent;
  ctx.beginPath();
  ctx.roundRect(CAR_LENGTH / 2 - 12, -CAR_WIDTH / 2 + 2, 10, CAR_WIDTH - 4, 4);
  ctx.fill();
  ctx.fillStyle = '#20242c';
  ctx.beginPath();
  ctx.roundRect(-4, -CAR_WIDTH / 2 + 3, 10, CAR_WIDTH - 6, 4);
  ctx.fill();
  ctx.fillStyle = car.accent;
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 1, 4, CAR_WIDTH - 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -12, 0);
  if (isPlayer) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 3, CAR_LENGTH + 6, CAR_WIDTH + 6, 9);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHud(ctx, game) {
  const p = game.player;
  const kmh = Math.round((p.speed / MAX_SPEED) * 235);
  ctx.fillStyle = 'rgba(12,14,20,0.82)';
  ctx.beginPath();
  ctx.roundRect(10, 10, 1260, 58, 10);
  ctx.fill();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`LAP ${Math.min(game.totalLaps, p.lap)}/${game.totalLaps}`, 28, 40);
  ctx.fillStyle = '#f8f9fa';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${kmh}`, 640, 34);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#adb5bd';
  ctx.fillText('km/h', 640, 56);
  ctx.textAlign = 'right';
  ctx.fillStyle = ordinal(game.positionOf(p)) === '1st' ? '#ffd166' : '#f8f9fa';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(ordinal(game.positionOf(p)), 760, 40);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#adb5bd';
  ctx.font = '15px sans-serif';
  ctx.fillText(`LAP ${fmtTime(game.raceTime - p.lapStart)}`, 800, 32);
  ctx.fillText(`BEST ${fmtTime(p.bestLap)}`, 800, 54);
  // Mini-map: the whole circuit in a small panel under the HUD bar, cars as dots.
  const mapX = 1108;
  const mapY = 74;
  const scale = 0.11;
  ctx.fillStyle = 'rgba(12,14,20,0.82)';
  ctx.beginPath();
  ctx.roundRect(mapX - 8, mapY - 8, 158, 96, 10);
  ctx.fill();
  ctx.save();
  ctx.translate(mapX, mapY);
  ctx.scale(scale, scale);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 92 * 0.9;
  ctx.lineJoin = 'round';
  tracePath(ctx, game.track);
  ctx.stroke();
  for (const c of game.cars) {
    ctx.fillStyle = c.isPlayer ? '#ffd166' : c.color;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.isPlayer ? 30 : 20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(248,249,250,0.75)';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / arrows — drive   •   R restart   •   P pause   •   M mute', 28, 700);
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(10,10,18,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('SUNSET CIRCUIT', 640, 250);
  ctx.fillStyle = '#f8f9fa';
  ctx.font = '26px sans-serif';
  ctx.fillText('3 laps around the hairpin, the chicane and the long straight', 640, 300);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('Beat 3 rivals to the chequered flag', 640, 336);
  const blink = Math.floor(game.animTime * 2) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Click or press ENTER to race', 640, 420);
  }
  ctx.fillStyle = '#ced4da';
  ctx.font = '17px sans-serif';
  ctx.fillText('WASD / arrows to drive  •  R restart  •  P pause  •  M mute', 640, 470);
  ctx.fillText('Grass slows you down — stay on the tarmac, brake early for the hairpin', 640, 500);
}

function drawCountdown(ctx, game) {
  const n = game.countdownValue;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 150px sans-serif';
  ctx.fillText(n > 0 ? String(n) : 'GO!', 640, 380);
  ctx.fillStyle = '#f8f9fa';
  ctx.font = '22px sans-serif';
  ctx.fillText('Get ready…', 640, 460);
}

function drawResults(ctx, game) {
  const p = game.player;
  ctx.fillStyle = 'rgba(10,10,18,0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#15181f';
  ctx.beginPath();
  ctx.roundRect(340, 110, 600, 500, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(game.positionOf(p) === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(game.positionOf(p)).toUpperCase()}`, 640, 180);
  ctx.fillStyle = '#f8f9fa';
  ctx.font = '24px sans-serif';
  ctx.fillText(`Total time   ${fmtTime(p.finishTime)}`, 640, 250);
  ctx.fillText(`Best lap   ${fmtTime(p.bestLap)}`, 640, 292);
  ctx.fillStyle = '#adb5bd';
  ctx.font = '19px sans-serif';
  p.lapTimes.forEach((t, i) => ctx.fillText(`Lap ${i + 1}   ${fmtTime(t)}`, 640, 340 + i * 30));
  const others = game.cars.filter((c) => !c.isPlayer).sort((a, b) => (a.finishTime ?? 9999) - (b.finishTime ?? 9999));
  others.forEach((c, i) => {
    ctx.fillStyle = c.color;
    ctx.fillText(`${ordinal(game.positionOf(c))}  ${c.name}   ${fmtTime(c.finishTime)}`, 640, 460 + i * 28);
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Press R to race again', 640, 580);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,10,18,0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8f9fa';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('PAUSED', 640, 350);
  ctx.font = '20px sans-serif';
  ctx.fillText('Press P to keep racing', 640, 400);
}

/** Draw one frame for the game's current screen. */
export function draw(ctx, game) {
  drawTrack(ctx, game.track, game.decor);
  drawSkids(ctx, game.skids);
  for (const car of game.cars) drawCar(ctx, car, car.isPlayer);
  if (game.screen === SCREEN_TITLE) drawTitle(ctx, game);
  if (game.screen === SCREEN_COUNTDOWN) {
    drawHud(ctx, game);
    drawCountdown(ctx, game);
  }
  if (game.screen === SCREEN_RACE) drawHud(ctx, game);
  if (game.screen === SCREEN_PAUSED) {
    drawHud(ctx, game);
    drawPaused(ctx);
  }
  if (game.screen === SCREEN_RESULTS) drawResults(ctx, game);
}
