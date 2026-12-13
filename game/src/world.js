// Game rules for Abyss Bloom: the diver, jelly drifters, the Trench
// Leviathan, pearls, prisms, the conch key and hatch, oxygen, sonar,
// badges and the race-the-tide bonus. Rendering reads this state.

import {
  ZONES, carveMaze, distanceMap, findPath, spreadPoints,
  farthestCell, cellKey, openCells,
} from './maze.js';
import { makeRng, rngShuffle } from './random.js';

export const PEARL_TOTAL = 30;
export const BADGE_NAMES = ['CONCH', 'HATCH', 'ASCENT', 'PRISM×3', 'SURVEY 75%', 'LEVIATHAN'];

export function newRun(seed, options = {}) {
  return {
    seed,
    zoneIndex: 0,
    score: 0,
    hearts: 3,
    totalTime: 0,
    totalSteps: 0,
    badges: new Set(),
    screen: 'title', // title | play | complete | victory | gameover
    zone: null,
    banner: '',
    bannerUntil: 0,
    lastSummary: null,
    timeTrial: false,
    daily: Boolean(options.daily),
    bestTimes: loadBestTimes(),
  };
}

function loadBestTimes() {
  try {
    const raw = globalThis.localStorage && globalThis.localStorage.getItem('abyss-bloom-best');
    return raw ? JSON.parse(raw) : {};
  } catch (error) {
    return {};
  }
}

function saveBestTimes(best) {
  try {
    if (globalThis.localStorage) {
      globalThis.localStorage.setItem('abyss-bloom-best', JSON.stringify(best));
    }
  } catch (error) { /* storage is a nicety, never a requirement */ }
}

export function startZone(run, index) {
  const spec = ZONES[index];
  const seed = run.seed + index * 104729;
  const grid = carveMaze(spec.cols, spec.rows, seed);
  const portal = farthestCell(grid, 1, 1);

  // Seal the portal alcove with a conch hatch on one approach corridor.
  let hatch = null;
  for (const [dx, dy] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) {
    const hx = portal[0] + dx;
    const hy = portal[1] + dy;
    if (grid[hy] && grid[hy][hx] === 0 && !(hx === 1 && hy === 1)) {
      // Only seal if the rest of the trench stays reachable without it.
      grid[hy][hx] = 2;
      const reach = distanceMap(grid, 1, 1, false);
      const open = openCells(grid).length;
      if (reach.size >= open - 2) { hatch = [hx, hy]; break; }
      grid[hy][hx] = 0;
    }
  }

  const keySpot = spreadPoints(grid, 1, seed ^ 0x77, 14, [portal])[0] || [3, 3];
  const prismSpots = spreadPoints(grid, 3, seed ^ 0x31, 10, [portal, keySpot]);
  const ventSpots = spreadPoints(grid, 4, seed ^ 0x55, 8, [portal, keySpot]);
  const rng = makeRng(seed ^ 0xbeef);
  const pearlSpots = rngShuffle(rng, openCells(grid).filter(([x, y]) =>
    !(x === 1 && y === 1) && !(x === portal[0] && y === portal[1])))
    .slice(0, PEARL_TOTAL);
  // Hunters guard the trench, not the portal alcove: keep their posts
  // a fair swim away from the ASCENT so the exit stays reachable.
  const portalArea = [];
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) {
      if (Math.abs(x - portal[0]) + Math.abs(y - portal[1]) <= 7) portalArea.push([x, y]);
    }
  }
  const minionSpots = spreadPoints(grid, spec.minions, seed ^ 0x99, 12,
    [portal, keySpot, ...portalArea]);
  // The Leviathan guards the eastern trench, away from both the
  // entrance shallows and the portal alcove.
  const westHalf = [];
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x <= spec.cols * 0.52; x++) westHalf.push([x, y]);
  }
  const bossSpot = spreadPoints(grid, 1, seed ^ 0x4242, 16,
    [portal, keySpot, ...portalArea, ...westHalf])[0] || [spec.cols - 2, 1];

  run.zoneIndex = index;
  run.screen = 'play';
  run.zone = {
    spec, grid, seed,
    portal: { x: portal[0], y: portal[1] },
    hatch: hatch ? { x: hatch[0], y: hatch[1], open: false } : null,
    key: { x: keySpot[0], y: keySpot[1], taken: false },
    hasKey: false,
    prisms: prismSpots.map(([x, y]) => ({ x, y, taken: false })),
    prismsHeld: 0,
    pearls: pearlSpots.map(([x, y]) => ({ x, y, taken: false })),
    pearlsHeld: 0,
    vents: ventSpots.map(([x, y]) => ({ x, y })),
    player: makeSwimmer(1, 1),
    facing: 0, // radians, for the diver-cam inset
    minions: minionSpots.map(([x, y], i) => ({
      ...makeSwimmer(x, y), seed: seed + i * 17, stepTimer: 0.3 + i * 0.13,
      stunnedUntil: 0, kind: i % 2 ? 'jelly' : 'angler',
    })),
    boss: {
      ...makeSwimmer(bossSpot[0], bossSpot[1]), seed: seed ^ 0x600d,
      stepTimer: 0.2, stunnedUntil: 0, announced: false,
    },
    charted: new Set(),
    time: 0,
    steps: 0,
    oxygen: 100,
    dashStamina: 1,
    sonarReadyAt: 0,
    invulnerableUntil: 0,
    particles: [],
    walkQueue: [],
    finished: false,
    staging: false,
  };
  chartAround(run.zone, 1, 1, 5);
  announce(run, 'Find the conch key — the ASCENT portal is sealed', 3.4);
  return run.zone;
}

function makeSwimmer(x, y) {
  return { x, y, px: x, py: y, fromX: x, fromY: y, toX: x, toY: y, t: 1, moving: false, facing: 1 };
}

export function announce(run, text, seconds) {
  run.banner = text;
  run.bannerUntil = (run.zone ? run.zone.time : 0) + seconds;
}

function chartAround(zone, cx, cy, radius) {
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= zone.spec.cols || y >= zone.spec.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= radius) zone.charted.add(cellKey(x, y));
    }
  }
}

export function chartedPercent(zone) {
  return Math.round(100 * zone.charted.size / (zone.spec.cols * zone.spec.rows));
}

export function objectiveText(run) {
  const zone = run.zone;
  if (!zone) return '';
  if (zone.hasKey) return 'Conch key in hand — reach the ASCENT portal!';
  if (zone.prismsHeld >= 3) return 'All prisms found — now hunt the conch key!';
  return 'Find the conch key to unseal the ASCENT portal';
}

function tryStep(zone, swimmer, dx, dy, isPlayer) {
  const nx = swimmer.x + dx;
  const ny = swimmer.y + dy;
  if (nx < 0 || ny < 0 || nx >= zone.spec.cols || ny >= zone.spec.rows) return false;
  const tile = zone.grid[ny][nx];
  if (tile === 1) return false;
  if (tile === 2) {
    if (!isPlayer) return false;
    if (!zone.hasKey) return false;
    zone.grid[ny][nx] = 0;
    if (zone.hatch) zone.hatch.open = true;
  }
  swimmer.fromX = swimmer.x;
  swimmer.fromY = swimmer.y;
  swimmer.toX = nx;
  swimmer.toY = ny;
  swimmer.x = nx;
  swimmer.y = ny;
  swimmer.t = 0;
  swimmer.moving = true;
  if (dx !== 0) swimmer.facing = dx;
  return true;
}

function advanceSwimmer(swimmer, dt, speed) {
  if (!swimmer.moving) { swimmer.px = swimmer.x; swimmer.py = swimmer.y; return true; }
  swimmer.t = Math.min(1, swimmer.t + dt * speed);
  swimmer.px = swimmer.fromX + (swimmer.toX - swimmer.fromX) * swimmer.t;
  swimmer.py = swimmer.fromY + (swimmer.toY - swimmer.fromY) * swimmer.t;
  if (swimmer.t >= 1) { swimmer.moving = false; return true; }
  return false;
}

export function walkTo(run, goalX, goalY) {
  const zone = run.zone;
  if (!zone || !zone.grid[goalY] || zone.grid[goalY][goalX] === 1) return;
  const path = findPath(zone.grid, zone.player.x, zone.player.y, goalX, goalY, zone.hasKey);
  if (path && path.length > 1) zone.walkQueue = path.slice(1);
}

export function fireSonar(run) {
  const zone = run.zone;
  if (!zone || zone.time < zone.sonarReadyAt) return false;
  zone.sonarReadyAt = zone.time + 8;
  chartAround(zone, zone.player.x, zone.player.y, 9);
  let stunned = 0;
  for (const foe of [...zone.minions, zone.boss]) {
    if (Math.hypot(foe.x - zone.player.x, foe.y - zone.player.y) <= 4) {
      foe.stunnedUntil = zone.time + 3;
      stunned++;
    }
  }
  burst(zone, zone.player.px, zone.player.py, '#7bf1e3', 30, 3);
  announce(run, stunned ? 'Sonar ping! ' + stunned + ' hunter' + (stunned > 1 ? 's' : '') + ' stunned'
    : 'Sonar ping! The chart blooms open', 2.2);
  checkBadges(run);
  return true;
}

export function burst(zone, x, y, color, count, power) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + zone.time * 2;
    zone.particles.push({
      x, y, vx: Math.cos(angle) * power * (0.4 + (i % 5) / 6),
      vy: Math.sin(angle) * power * (0.4 + (i % 5) / 6),
      born: zone.time, life: 0.8, color, size: 1.6 + (i % 3),
    });
  }
}

function checkBadges(run) {
  const zone = run.zone;
  if (zone.hasKey) run.badges.add('CONCH');
  if (zone.hatch && zone.hatch.open) run.badges.add('HATCH');
  if (zone.prismsHeld >= 3) run.badges.add('PRISM×3');
  if (chartedPercent(zone) >= 75) run.badges.add('SURVEY 75%');
  if (zone.boss.stunnedUntil > zone.time) run.badges.add('LEVIATHAN');
}

function foeNextStep(zone, foe, huntRadius) {
  const player = zone.player;
  const distToPlayer = distanceMap(zone.grid, player.x, player.y, false);
  const here = distToPlayer.get(cellKey(foe.x, foe.y));
  const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [foe.x + dx, foe.y + dy, dx, dy])
    .filter(([x, y]) => x >= 0 && y >= 0 && x < zone.spec.cols && y < zone.spec.rows
      && zone.grid[y][x] === 0);
  if (!options.length) return;
  let choice;
  if (here !== undefined && here <= huntRadius) {
    options.sort((a, b) =>
      (distToPlayer.get(cellKey(a[0], a[1])) ?? 99) - (distToPlayer.get(cellKey(b[0], b[1])) ?? 99));
    choice = options[0];
  } else {
    const rng = makeRng(foe.seed + Math.floor(zone.time * 2) * 131);
    choice = options[Math.floor(rng() * options.length)];
  }
  tryStep(zone, foe, choice[2], choice[3], false);
}

function onPlayerArrive(run) {
  const zone = run.zone;
  const player = zone.player;
  chartAround(zone, player.x, player.y, 5);
  for (const pearl of zone.pearls) {
    if (!pearl.taken && pearl.x === player.x && pearl.y === player.y) {
      pearl.taken = true;
      zone.pearlsHeld++;
      run.score += run.timeTrial ? 20 : 10;
      burst(zone, player.px, player.py, '#fff3c4', 6, 1.2);
    }
  }
  for (const prism of zone.prisms) {
    if (!prism.taken && prism.x === player.x && prism.y === player.y) {
      prism.taken = true;
      zone.prismsHeld++;
      zone.oxygen = Math.min(100, zone.oxygen + 18);
      run.score += 120;
      burst(zone, player.px, player.py, '#7bf1e3', 18, 2);
      announce(run, 'Prism ' + zone.prismsHeld + ' of 3 — oxygen topped up', 2.2);
    }
  }
  if (!zone.key.taken && zone.key.x === player.x && zone.key.y === player.y) {
    zone.key.taken = true;
    zone.hasKey = true;
    run.score += 200;
    burst(zone, player.px, player.py, '#ffd166', 22, 2.2);
    announce(run, 'Conch key in hand — reach the ASCENT portal!', 3.2);
  }
  for (const vent of zone.vents) {
    if (vent.x === player.x && vent.y === player.y && zone.oxygen < 92) {
      zone.oxygen = 100;
      announce(run, 'Air vent — oxygen refilled', 1.8);
    }
  }
  checkBadges(run);
  if (player.x === zone.portal.x && player.y === zone.portal.y) {
    if (zone.hasKey) finishZone(run);
    else announce(run, 'The ASCENT portal is sealed — find the conch key', 2.4);
  }
}

function finishZone(run) {
  const zone = run.zone;
  zone.finished = true;
  run.badges.add('ASCENT');
  const parBonus = Math.max(0, Math.round((zone.spec.par - zone.time) * 8));
  const heartBonus = run.hearts * 100;
  const pearlBonus = zone.pearlsHeld * 15;
  const gained = 400 + parBonus + heartBonus + pearlBonus;
  run.score += gained;
  run.totalTime += zone.time;
  run.totalSteps += zone.steps;
  const key = String(run.zoneIndex);
  const previousBest = run.bestTimes[key];
  const isBest = previousBest === undefined || zone.time < previousBest;
  if (isBest) {
    run.bestTimes[key] = Math.round(zone.time * 10) / 10;
    saveBestTimes(run.bestTimes);
  }
  run.lastSummary = {
    zoneName: zone.spec.name, time: zone.time, par: zone.spec.par,
    steps: zone.steps, pearls: zone.pearlsHeld, prisms: zone.prismsHeld,
    charted: chartedPercent(zone), parBonus, heartBonus, pearlBonus,
    gained, score: run.score, isBest,
  };
  run.screen = run.zoneIndex >= ZONES.length - 1 ? 'victory' : 'complete';
}

function hurtPlayer(run, byBoss) {
  const zone = run.zone;
  if (zone.staging) { zone.invulnerableUntil = zone.time + 2; return; }
  run.hearts--;
  zone.invulnerableUntil = zone.time + 2.6;
  zone.walkQueue = [];
  burst(zone, zone.player.px, zone.player.py, '#ff6b81', 18, 2.2);
  if (run.hearts <= 0) {
    run.screen = 'gameover';
    run.lastSummary = {
      zoneName: zone.spec.name, time: zone.time, par: zone.spec.par,
      steps: zone.steps, pearls: zone.pearlsHeld, prisms: zone.prismsHeld,
      charted: chartedPercent(zone), parBonus: 0, heartBonus: 0,
      pearlBonus: 0, gained: 0, score: run.score, isBest: false,
    };
    return;
  }
  const player = zone.player;
  player.x = 1; player.y = 1; player.px = 1; player.py = 1;
  player.fromX = 1; player.fromY = 1; player.toX = 1; player.toY = 1;
  player.moving = false;
  chartAround(zone, 1, 1, 5);
  announce(run, byBoss ? 'The Leviathan bonked you back to the shallows!'
    : 'Bonked back to the shallows — key and pearls kept', 2.8);
}

// One simulation tick. intent: { dir:[dx,dy]|null, dash:boolean }
export function updateWorld(run, dt, intent) {
  const zone = run.zone;
  if (!zone || run.screen !== 'play') return;
  zone.time += dt;
  const player = zone.player;

  zone.oxygen = Math.max(0, zone.oxygen - dt * (intent.dash && player.moving ? 1.5 : 0.55));
  if (zone.oxygen <= 0 && zone.time >= zone.invulnerableUntil) {
    zone.oxygen = 45;
    hurtPlayer(run, false);
    if (run.screen !== 'play') return;
  }

  const dashing = intent.dash && zone.dashStamina > 0.02;
  if (dashing && player.moving) zone.dashStamina = Math.max(0, zone.dashStamina - dt * 0.5);
  else zone.dashStamina = Math.min(1, zone.dashStamina + dt * 0.32);

  if (advanceSwimmer(player, dt, dashing ? 11 : 6.4)) {
    let stepped = false;
    if (intent.dir) {
      const before = zone.grid[player.y + intent.dir[1]]
        && zone.grid[player.y + intent.dir[1]][player.x + intent.dir[0]];
      stepped = tryStep(zone, player, intent.dir[0], intent.dir[1], true);
      if (stepped) {
        zone.walkQueue = [];
        zone.facing = Math.atan2(intent.dir[1], intent.dir[0]);
        if (before === 2) {
          run.badges.add('HATCH');
          announce(run, 'Conch hatch opened!', 2.2);
          burst(zone, player.px, player.py, '#ffd166', 16, 1.8);
        }
      } else if (before === 2 && !zone.hasKey) {
        announce(run, 'Sealed conch hatch — it needs the conch key', 2);
      }
    }
    if (!stepped && zone.walkQueue.length) {
      const [nx, ny] = zone.walkQueue[0];
      const dx = nx - player.x;
      const dy = ny - player.y;
      if (tryStep(zone, player, dx, dy, true)) {
        zone.walkQueue.shift();
        zone.facing = Math.atan2(dy, dx);
        stepped = true;
      } else {
        zone.walkQueue = [];
      }
    }
    if (stepped) {
      zone.steps++;
      onPlayerArrive(run);
      if (run.screen !== 'play') return;
    }
  }

  const bossDist = Math.hypot(zone.boss.px - player.px, zone.boss.py - player.py);
  if (!zone.boss.announced && bossDist < 9) {
    zone.boss.announced = true;
    const side = zone.boss.x > player.x ? 'east' : 'west';
    announce(run, 'The Trench Leviathan guards the ' + side + ' trench!', 3.4);
  }

  for (const foe of zone.minions) {
    if (advanceSwimmer(foe, dt, 3.4) && zone.time >= foe.stunnedUntil) {
      foe.stepTimer -= dt;
      if (foe.stepTimer <= 0) { foe.stepTimer = 0.3; foeNextStep(zone, foe, 8); }
    }
  }
  const boss = zone.boss;
  if (advanceSwimmer(boss, dt, 2.9) && zone.time >= boss.stunnedUntil) {
    boss.stepTimer -= dt;
    if (boss.stepTimer <= 0) { boss.stepTimer = 0.26; foeNextStep(zone, boss, 11); }
  }

  for (const foe of [...zone.minions, boss]) {
    const touching = Math.hypot(foe.px - player.px, foe.py - player.py) < 0.55;
    if (touching && zone.time >= foe.stunnedUntil
      && zone.time >= zone.invulnerableUntil && run.screen === 'play') {
      hurtPlayer(run, foe === boss);
      break;
    }
  }

  zone.particles = zone.particles.filter((p) => zone.time - p.born < p.life);
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
}

export function formatScore(score) {
  return score.toLocaleString('en-US');
}
