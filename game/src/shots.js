// Screenshot staging: a greedy autopilot actually swims each scene —
// collecting pearls, prisms and the conch key through the real rules —
// so time, steps, score and chart percentage are earned, not typed in.

import {
  newRun, startZone, updateWorld, walkTo, fireSonar, announce,
  chartedPercent,
} from './world.js';
import { findPath } from './maze.js';

const DT = 1 / 30;

function swimTo(run, goalX, goalY, maxTicks = 6000) {
  walkTo(run, goalX, goalY);
  let ticks = 0;
  while (run.screen === 'play' && ticks++ < maxTicks) {
    updateWorld(run, DT, { dir: null, dash: false });
    if (!run.zone.walkQueue.length && !run.zone.player.moving) break;
  }
}

function clearSight(zone, x0, y0, x1, y1) {
  const steps = 40;
  for (let i = 1; i < steps; i++) {
    const x = Math.floor(x0 + (x1 - x0) * (i / steps));
    const y = Math.floor(y0 + (y1 - y0) * (i / steps));
    if (zone.grid[y] && zone.grid[y][x] === 1) return false;
  }
  return true;
}

function swimNearBoss(run) {
  const zone = run.zone;
  const path = findPath(zone.grid, zone.player.x, zone.player.y,
    zone.boss.x, zone.boss.y, zone.hasKey);
  if (!path || path.length < 2) return;
  // Stop a few cells short, at a cell with a clear view of the boss so
  // the diver cam frames it instead of a blank wall.
  let stop = path[Math.max(1, path.length - 4)];
  for (let i = path.length - 3; i >= 1; i--) {
    const [cx, cy] = path[i];
    const dist = Math.hypot(cx - zone.boss.x, cy - zone.boss.y);
    if (dist >= 2.4 && dist <= 5 && clearSight(zone, cx + 0.5, cy + 0.5,
      zone.boss.x + 0.5, zone.boss.y + 0.5)) {
      stop = path[i];
      break;
    }
  }
  swimTo(run, stop[0], stop[1]);
  // Face the Leviathan for the diver cam, and hold the hunters still
  // for the portrait moment.
  zone.facing = Math.atan2(zone.boss.py - zone.player.py, zone.boss.px - zone.player.px);
  zone.player.facing = zone.boss.px >= zone.player.px ? 1 : -1;
  zone.boss.stepTimer = 999;
  for (const foe of zone.minions) foe.stepTimer = 999;
}

function collectTour(run, pearlGoal, prismGoal) {
  const zone = run.zone;
  let guard = 0;
  while (guard++ < 80) {
    if (zone.pearlsHeld >= pearlGoal && zone.prismsHeld >= prismGoal && zone.hasKey) break;
    const targets = [];
    if (!zone.hasKey) targets.push([zone.key.x, zone.key.y]);
    if (zone.prismsHeld < prismGoal) {
      for (const prism of zone.prisms) if (!prism.taken) targets.push([prism.x, prism.y]);
    }
    if (zone.pearlsHeld < pearlGoal) {
      for (const pearl of zone.pearls) if (!pearl.taken) targets.push([pearl.x, pearl.y]);
    }
    if (!targets.length) break;
    targets.sort((a, b) =>
      (Math.abs(a[0] - zone.player.x) + Math.abs(a[1] - zone.player.y))
      - (Math.abs(b[0] - zone.player.x) + Math.abs(b[1] - zone.player.y)));
    const [tx, ty] = targets[0];
    swimTo(run, tx, ty);
    if (guard % 6 === 0) {
      zone.sonarReadyAt = 0;
      fireSonar(run);
    }
    if (run.screen !== 'play') break;
  }
}

function freezeHunters(run) {
  // Portrait staging: hunters hold their posts while the autopilot
  // tours, so the boss is met at its guard post, not in a corner.
  run.zone.boss.stepTimer = 99999;
  for (const foe of run.zone.minions) foe.stepTimer = 99999;
}

export function stageShot(name, seed) {
  const run = newRun(seed);
  if (name === 'title') {
    startZone(run, 4);
    run.zone.staging = true;
    collectTour(run, 6, 1);
    run.screen = 'title';
    return run;
  }
  if (name === 'complete') {
    startZone(run, 1);
    run.zone.staging = true;
    collectTour(run, 12, 2);
    swimTo(run, run.zone.portal.x, run.zone.portal.y);
    return run;
  }
  if (name === 'pulse') {
    // Search a few seeds for a guard post away from the edges, so the
    // sonar portrait frames diver, Leviathan and diver cam cleanly.
    for (let attempt = 0; attempt < 24; attempt++) {
      const trial = newRun(seed + attempt * 6151);
      startZone(trial, 2);
      trial.zone.staging = true;
      freezeHunters(trial);
      collectTour(trial, 10, 2);
      swimNearBoss(trial);
      const zone = trial.zone;
      const bossDist = Math.hypot(zone.boss.px - zone.player.px, zone.boss.py - zone.player.py);
      const framed = zone.boss.x > 4 && zone.boss.x < zone.spec.cols - 5
        && zone.boss.y > 4 && zone.boss.y < zone.spec.rows - 5
        && bossDist >= 2.2 && bossDist <= 5.5
        && clearSight(zone, zone.player.px + 0.5, zone.player.py + 0.5,
          zone.boss.px + 0.5, zone.boss.py + 0.5);
      if (!framed && attempt < 23) continue;
      zone.sonarReadyAt = 0;
      fireSonar(trial);
      // A few ticks so the sonar ring particles bloom.
      for (let i = 0; i < 10; i++) updateWorld(trial, DT, { dir: null, dash: false });
      return trial;
    }
    return run;
  }
  // Cover: deep zone, key in hand, two prisms, a fat pearl haul, and
  // the Leviathan looming in the east trench.
  startZone(run, 4);
  run.zone.staging = true;
  freezeHunters(run);
  collectTour(run, 17, 2);
  swimNearBoss(run);
  const side = run.zone.boss.x > run.zone.player.x ? 'east' : 'west';
  announce(run, 'The Trench Leviathan guards the ' + side + ' trench!', 99);
  run.zone.oxygen = Math.max(38, Math.min(86, run.zone.oxygen));
  return run;
}

export function shotReport(run) {
  const zone = run.zone;
  return {
    screen: run.screen,
    zone: zone ? zone.spec.name : null,
    time: zone ? Math.round(zone.time) : 0,
    steps: zone ? zone.steps : 0,
    pearls: zone ? zone.pearlsHeld : 0,
    prisms: zone ? zone.prismsHeld : 0,
    hasKey: zone ? zone.hasKey : false,
    charted: zone ? chartedPercent(zone) : 0,
    oxygen: zone ? Math.round(zone.oxygen) : 0,
    score: run.score,
    badges: [...run.badges],
  };
}
