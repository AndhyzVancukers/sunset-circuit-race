# Sunset Circuit

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/AndhyzVancukers/sunset-circuit-race/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/AndhyzVancukers/sunset-circuit-race/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down 2D racing game: 3 laps around a circuit with a hairpin, an
S-chicane and one long straight, against 3 AI rivals. Built for the make.fun
"Make the best racing game" bounty — see the bounty page: https://make.fun/bounty/best-racing-game-20261202-2000.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). Click or press Enter to start, then race 3 laps. The
chequered line only counts a lap after you pass all three checkpoints —
cutting across the grass will not count.

- **WASD / arrow keys** — drive (up = throttle, down = brake/reverse, left/right = steer)
- **R** — restart the race instantly
- **P** — pause
- **M** — mute

Grass slows you down, the walls slow you down more, and a hard turn at
speed breaks the rear loose into a drift. The HUD shows the lap, your
speed, your position in the field, the current lap time and your best lap.

## Screenshots

`screenshots/` holds 4 renders of the game itself: the title screen, a race
in progress, the final metres of lap 3, and the results screen.

## Hand-in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and
writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts`:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
