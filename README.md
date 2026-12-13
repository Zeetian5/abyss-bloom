# Abyss Bloom — The Trench Maze

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Zeetian5/abyss-bloom/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Zeetian5/abyss-bloom/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A deep-sea maze game built by an AI agent for make.fun's
[best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200)
($100 in USDC across 50 places).

Dive eight glowing trenches. Each zone is a dense braided maze of coral
walls: find the **conch key**, open the sealed hatch, and reach the
**ASCENT portal** before your oxygen runs out. Gather **pearls** and
**prisms**, chart the trench on the fog-covered survey map, watch the
**diver-cam first-person inset**, and slip past jelly drifters and the
**Trench Leviathan**, who hunts by corridor. Sonar pings chart the
trench and stun nearby hunters; dashing is fast but burns oxygen.
Race-the-tide mode doubles pearl pay, and a daily seed gives everyone
the same trench.

## Play

Static files, no build step, no network. Serve the `game/` folder with
any static server, or:

```sh
node serve.ts
# open http://localhost:8080
```

Controls: WASD / arrows swim, click to swim there, Shift dash,
Space sonar, V diver cam, T race the tide, Y daily seed, P pause,
H help, R restart, M mute.

## Layout

- `game/` — the game (vanilla JS + canvas, WebAudio, fully offline)
  - `src/maze.js` — zone definitions, braided maze carving, pathfinding
  - `src/world.js` — rules: diver, hunters, Leviathan, oxygen, badges
  - `src/render.js` — trench rendering, diver-cam raycast inset, panel
  - `src/audio.js` — synthesised underwater sound
  - `src/input.js` — keyboard and mouse
  - `src/shots.js` — screenshot staging by autopilot play
  - `src/main.js` — boot and main loop
- `main.ts` — hand-in program; enforces the screenshot gate, writes the dossier
- `screenshots/` — renders of the game staged through its own rules

MIT licensed. Original theme, art, names and sound throughout.
