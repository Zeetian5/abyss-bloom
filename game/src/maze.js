// Trench generation: dense braided mazes (loops, so outrunning the
// Leviathan is a route choice) and the eight zones of the descent.

import { makeRng, rngShuffle } from './random.js';

export const ZONES = [
  { name: 'Zone 1 · Sunlit Shelf', cols: 33, rows: 25, minions: 2, par: 150,
    wall: '#2ec4b6', wallDark: '#1a8a80', floor: '#0b2e4f', floorAlt: '#0e3860',
    glow: '#7bf1e3', accent: '#ffd166' },
  { name: 'Zone 2 · Kelp Forest', cols: 35, rows: 27, minions: 3, par: 165,
    wall: '#3ddc84', wallDark: '#25a35c', floor: '#0a2f3a', floorAlt: '#0d3a47',
    glow: '#a7f3c9', accent: '#ffd166' },
  { name: 'Zone 3 · Coral Cathedral', cols: 37, rows: 27, minions: 3, par: 180,
    wall: '#ff8fa3', wallDark: '#d95f7a', floor: '#1d1b4b', floorAlt: '#262261',
    glow: '#ffc2d1', accent: '#ffe066' },
  { name: 'Zone 4 · Violet Trench', cols: 39, rows: 29, minions: 4, par: 195,
    wall: '#9d7bea', wallDark: '#7350c4', floor: '#150f38', floorAlt: '#1d1650',
    glow: '#cdb4ff', accent: '#7bf1e3' },
  { name: 'Zone 5 · Abyssal Bloom', cols: 41, rows: 31, minions: 4, par: 215,
    wall: '#38b6e3', wallDark: '#1f86b8', floor: '#081c3a', floorAlt: '#0b2650',
    glow: '#9be7ff', accent: '#ff8fab' },
  { name: 'Zone 6 · Ember Vent', cols: 41, rows: 31, minions: 5, par: 225,
    wall: '#ff9e5e', wallDark: '#d97336', floor: '#2b1030', floorAlt: '#3a1740',
    glow: '#ffc79b', accent: '#7bf1e3' },
  { name: 'Zone 7 · Glass Reef', cols: 43, rows: 33, minions: 5, par: 240,
    wall: '#6ee7d8', wallDark: '#3fb3a5', floor: '#0a2438', floorAlt: '#0e3049',
    glow: '#c8fff5', accent: '#ffb3d9' },
  { name: 'Zone 8 · The Bloom Throne', cols: 45, rows: 33, minions: 6, par: 260,
    wall: '#f06ec8', wallDark: '#c24a9e', floor: '#20083a', floorAlt: '#2c0f4f',
    glow: '#ffb3e6', accent: '#ffe066' },
];

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function cellKey(x, y) {
  return x + ',' + y;
}

// Carve a maze over an odd-sized grid; 1 = coral wall, 0 = open water.
export function carveMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const grid = [];
  for (let y = 0; y < rows; y++) grid.push(new Array(cols).fill(1));
  const stack = [[1, 1]];
  grid[1][1] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx * 2;
      const ny = cy + dy * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === 1) {
        options.push([nx, ny, dx, dy]);
      }
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = options[Math.floor(rng() * options.length)];
    grid[cy + dy][cx + dx] = 0;
    grid[ny][nx] = 0;
    stack.push([nx, ny]);
  }
  // Braid: knock through walls so corridors loop and chases stay fair.
  let knocked = 0;
  const target = Math.floor(cols * rows * 0.045);
  let guard = 0;
  while (knocked < target && guard++ < 6000) {
    const x = 1 + Math.floor(rng() * (cols - 2));
    const y = 1 + Math.floor(rng() * (rows - 2));
    if (grid[y][x] !== 1) continue;
    const horizontal = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
    const vertical = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
    if (horizontal !== vertical) { grid[y][x] = 0; knocked++; }
  }
  return grid;
}

function passable(grid, x, y, openDoors) {
  if (y < 0 || y >= grid.length || x < 0 || x >= grid[0].length) return false;
  if (grid[y][x] === 0) return true;
  if (grid[y][x] === 2 && openDoors) return true; // conch hatch
  return false;
}

// Breadth-first distances over open water from a start cell.
export function distanceMap(grid, startX, startY, openDoors = true) {
  const dist = new Map();
  const queue = [[startX, startY]];
  dist.set(cellKey(startX, startY), 0);
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const d = dist.get(cellKey(x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!passable(grid, nx, ny, openDoors) || dist.has(cellKey(nx, ny))) continue;
      dist.set(cellKey(nx, ny), d + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

// Shortest open-water path from start to goal, inclusive, or null.
export function findPath(grid, startX, startY, goalX, goalY, openDoors = true) {
  const cameFrom = new Map();
  const seen = new Set([cellKey(startX, startY)]);
  const queue = [[startX, startY]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === goalX && y === goalY) {
      const path = [[x, y]];
      let cursor = cellKey(x, y);
      while (cameFrom.has(cursor)) {
        const prev = cameFrom.get(cursor);
        path.push(prev);
        cursor = cellKey(prev[0], prev[1]);
      }
      return path.reverse();
    }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!passable(grid, nx, ny, openDoors) || seen.has(cellKey(nx, ny))) continue;
      seen.add(cellKey(nx, ny));
      cameFrom.set(cellKey(nx, ny), [x, y]);
      queue.push([nx, ny]);
    }
  }
  return null;
}

export function openCells(grid) {
  const cells = [];
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (grid[y][x] === 0) cells.push([x, y]);
    }
  }
  return cells;
}

// Spread points far apart: each next pick maximises distance to the rest.
export function spreadPoints(grid, count, seed, minFromStart, avoid = []) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const fromStart = distanceMap(grid, 1, 1);
  const avoidSet = new Set(avoid.map(([x, y]) => cellKey(x, y)));
  const candidates = rngShuffle(rng, openCells(grid).filter(([x, y]) =>
    (fromStart.get(cellKey(x, y)) || 0) >= minFromStart && !avoidSet.has(cellKey(x, y))));
  const chosen = [];
  while (chosen.length < count && candidates.length) {
    let best = null;
    let bestScore = -1;
    for (const cell of candidates) {
      let nearest = 999;
      for (const other of chosen) {
        nearest = Math.min(nearest, Math.abs(cell[0] - other[0]) + Math.abs(cell[1] - other[1]));
      }
      const score = chosen.length ? nearest : (fromStart.get(cellKey(cell[0], cell[1])) || 0);
      if (score > bestScore) { bestScore = score; best = cell; }
    }
    chosen.push(best);
    candidates.splice(candidates.indexOf(best), 1);
  }
  return chosen;
}

export function farthestCell(grid, startX, startY) {
  const dist = distanceMap(grid, startX, startY);
  let best = [startX, startY];
  let bestDist = -1;
  for (const [key, d] of dist) {
    if (d > bestDist) {
      bestDist = d;
      best = key.split(',').map(Number);
    }
  }
  return best;
}
