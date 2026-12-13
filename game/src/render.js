// Rendering for Abyss Bloom: dense glowing trench maze, diver-cam
// first-person inset (raycast), fog-charted minimap and the rich
// stacked side panel. Everything is drawn from live game state.

import { ZONES } from './maze.js';
import {
  BADGE_NAMES, PEARL_TOTAL, chartedPercent, objectiveText,
  formatTime, formatScore,
} from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const MAZE_RECT = { x: 14, y: 92, w: 916, h: 694 };
const PANEL_RECT = { x: 944, y: 92, w: 322, h: 694 };
const FONT = '"Trebuchet MS", "Segoe UI", Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function plate(ctx, x, y, w, h, r, fill, stroke) {
  rounded(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function text(ctx, value, x, y, size, color, align = 'left', weight = 'bold', font = FONT) {
  ctx.font = weight + ' ' + size + 'px ' + font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function mazeGeometry(zone) {
  const cell = Math.min(MAZE_RECT.w / zone.spec.cols, MAZE_RECT.h / zone.spec.rows);
  const w = cell * zone.spec.cols;
  const h = cell * zone.spec.rows;
  return {
    cell,
    ox: MAZE_RECT.x + (MAZE_RECT.w - w) / 2,
    oy: MAZE_RECT.y + (MAZE_RECT.h - h) / 2,
    w, h,
  };
}

export function cellFromPixel(zone, px, py) {
  const geo = mazeGeometry(zone);
  const gx = Math.floor((px - geo.ox) / geo.cell);
  const gy = Math.floor((py - geo.oy) / geo.cell);
  if (gx < 0 || gy < 0 || gx >= zone.spec.cols || gy >= zone.spec.rows) return null;
  return [gx, gy];
}

function drawBackground(ctx, zone) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#071a33');
  grad.addColorStop(0.55, '#0a2547');
  grad.addColorStop(1, '#051426');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting plankton motes.
  ctx.fillStyle = 'rgba(155,231,255,0.5)';
  const t = zone ? zone.time : 0;
  for (let i = 0; i < 70; i++) {
    const x = (hash2(i, 7) * VIEW_W + Math.sin(t * 0.4 + i) * 6 + VIEW_W) % VIEW_W;
    const y = (hash2(i, 13) * VIEW_H + t * (4 + (i % 5))) % VIEW_H;
    ctx.globalAlpha = 0.16 + hash2(i, 3) * 0.4;
    ctx.beginPath();
    ctx.arc(x, y, 1 + hash2(i, 5) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTopBar(ctx, run) {
  const zone = run.zone;
  text(ctx, 'ABYSS BLOOM', 18, 44, 40, '#ffe9a8', 'left', 'bold', SERIF);
  text(ctx, 'THE TRENCH MAZE', 20, 68, 15, '#9be7ff', 'left', 'bold');
  if (!zone) return;
  text(ctx, zone.spec.name, 640, 40, 27, '#ffffff', 'center', 'bold', SERIF);
  // Progress dots across the eight zones.
  for (let i = 0; i < ZONES.length; i++) {
    const x = 640 + (i - (ZONES.length - 1) / 2) * 26;
    ctx.beginPath();
    ctx.arc(x, 62, i === run.zoneIndex ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = i < run.zoneIndex ? '#7bf1e3' : i === run.zoneIndex ? '#ffe066' : '#33506e';
    ctx.fill();
  }
  text(ctx, 'TIME', 872, 26, 13, '#9be7ff', 'center');
  text(ctx, formatTime(zone.time), 872, 62, 38, '#ffffff', 'center');
  text(ctx, 'par ' + formatTime(zone.spec.par), 872, 80, 14, '#9be7ff', 'center', 'normal');
  text(ctx, 'STEPS', 972, 26, 13, '#9be7ff', 'center');
  text(ctx, String(zone.steps), 972, 62, 38, '#ffffff', 'center');
  text(ctx, 'SCORE', 1258, 26, 13, '#9be7ff', 'right');
  text(ctx, formatScore(run.score), 1258, 64, 40, '#ffe9a8', 'right');
}

function drawMaze(ctx, run) {
  const zone = run.zone;
  const spec = zone.spec;
  const geo = mazeGeometry(zone);
  const { cell, ox, oy } = geo;

  plate(ctx, MAZE_RECT.x - 4, MAZE_RECT.y - 4, MAZE_RECT.w + 8, MAZE_RECT.h + 8, 14,
    '#0a2038', 'rgba(123,241,227,0.55)');

  // Floor water with a gentle checker and speckles.
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) {
      ctx.fillStyle = (x + y) % 2 ? spec.floor : spec.floorAlt;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      if (zone.grid[y][x] === 0 && hash2(x, y) > 0.86) {
        ctx.fillStyle = 'rgba(155,231,255,0.35)';
        ctx.beginPath();
        ctx.arc(ox + (x + hash2(y, x)) * cell, oy + (y + hash2(x, y + 9)) * cell,
          1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Coral walls: thick glowing blocks with a bright crest.
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) {
      if (zone.grid[y][x] !== 1) continue;
      const px = ox + x * cell;
      const py = oy + y * cell;
      ctx.fillStyle = spec.wallDark;
      ctx.fillRect(px - 0.4, py - 0.4, cell + 0.8, cell + 0.8);
      const grad = ctx.createLinearGradient(px, py, px, py + cell);
      grad.addColorStop(0, spec.glow);
      grad.addColorStop(0.35, spec.wall);
      grad.addColorStop(1, spec.wall);
      ctx.fillStyle = grad;
      rounded(ctx, px + cell * 0.07, py + cell * 0.07, cell * 0.86, cell * 0.78, cell * 0.2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      rounded(ctx, px + cell * 0.14, py + cell * 0.11, cell * 0.72, cell * 0.14, cell * 0.07);
      ctx.fill();
      if (hash2(x * 3, y * 7) > 0.9) drawCoralSprig(ctx, px + cell / 2, py + cell * 0.62, cell, spec.accent);
    }
  }

  // Air vents: bubble columns.
  for (const vent of zone.vents) {
    const px = ox + (vent.x + 0.5) * cell;
    const py = oy + (vent.y + 0.5) * cell;
    ctx.strokeStyle = 'rgba(200,255,245,0.85)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const rise = ((zone.time * 0.7 + i / 3 + hash2(vent.x, vent.y)) % 1) * cell * 0.8;
      ctx.beginPath();
      ctx.arc(px + (i - 1) * cell * 0.16, py + cell * 0.3 - rise, cell * (0.09 + i * 0.03), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Pearls.
  for (const pearl of zone.pearls) {
    if (pearl.taken) continue;
    const px = ox + (pearl.x + 0.5) * cell;
    const py = oy + (pearl.y + 0.5) * cell + Math.sin(zone.time * 3 + pearl.x) * 1.2;
    const glow = ctx.createRadialGradient(px, py, 0, px, py, cell * 0.55);
    glow.addColorStop(0, 'rgba(255,243,196,0.95)');
    glow.addColorStop(0.35, 'rgba(255,224,130,0.55)');
    glow.addColorStop(1, 'rgba(255,224,130,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, cell * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    ctx.arc(px, py, cell * 0.21, 0, Math.PI * 2);
    ctx.fill();
  }

  // Prisms.
  for (const prism of zone.prisms) {
    if (prism.taken) continue;
    const px = ox + (prism.x + 0.5) * cell;
    const py = oy + (prism.y + 0.5) * cell + Math.sin(zone.time * 2.4 + prism.y) * 1.6;
    drawPrism(ctx, px, py, cell * 0.42, '#5eead4');
  }

  // Conch key.
  if (!zone.key.taken) {
    const px = ox + (zone.key.x + 0.5) * cell;
    const py = oy + (zone.key.y + 0.5) * cell;
    drawConchKey(ctx, px, py, cell * 0.95, zone.time);
  }

  // Conch hatch.
  if (zone.hatch && !zone.hatch.open) {
    const px = ox + zone.hatch.x * cell;
    const py = oy + zone.hatch.y * cell;
    plate(ctx, px + 1, py + 1, cell - 2, cell - 2, 5, '#8a5a2b', '#ffd166');
    ctx.strokeStyle = '#5e3c17';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + (cell * i) / 4, py + 3);
      ctx.lineTo(px + (cell * i) / 4, py + cell - 3);
      ctx.stroke();
    }
    drawConchKey(ctx, px + cell / 2, py + cell / 2, cell * 0.62, 0);
  }

  drawPortal(ctx, run, geo);
  for (const foe of zone.minions) drawMinion(ctx, zone, foe, geo);
  drawBoss(ctx, run, geo);
  drawDiver(ctx, run, geo);

  // Particles.
  for (const p of zone.particles) {
    const age = zone.time - p.born;
    const px = ox + (p.x + 0.5 + p.vx * age) * cell;
    const py = oy + (p.y + 0.5 + p.vy * age) * cell;
    ctx.globalAlpha = Math.max(0, 1 - age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Diver light: the trench darkens away from the lamp.
  const playerPx = ox + (zone.player.px + 0.5) * cell;
  const playerPy = oy + (zone.player.py + 0.5) * cell;
  const light = ctx.createRadialGradient(playerPx, playerPy, cell * 3.2,
    playerPx, playerPy, cell * 14);
  light.addColorStop(0, 'rgba(2,10,24,0)');
  light.addColorStop(1, 'rgba(2,10,24,0.34)');
  ctx.fillStyle = light;
  rounded(ctx, MAZE_RECT.x, MAZE_RECT.y, MAZE_RECT.w, MAZE_RECT.h, 12);
  ctx.fill();

  // Banner announcement pill.
  if (run.screen === 'play' && run.banner && zone.time < run.bannerUntil) {
    ctx.font = 'bold 24px ' + SERIF;
    const w = Math.min(MAZE_RECT.w - 60, ctx.measureText(run.banner).width + 56);
    const x = MAZE_RECT.x + (MAZE_RECT.w - w) / 2;
    plate(ctx, x, MAZE_RECT.y + 14, w, 46, 23, 'rgba(4,20,38,0.92)', '#ffd166');
    text(ctx, run.banner, MAZE_RECT.x + MAZE_RECT.w / 2, MAZE_RECT.y + 45, 24,
      '#ffe9a8', 'center', 'bold', SERIF);
  }
}

function drawCoralSprig(ctx, x, y, cell, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.6, cell * 0.09);
  ctx.lineCap = 'round';
  for (const lean of [-0.35, 0, 0.35]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * cell * 0.4, y - cell * 0.28,
      x + lean * cell * 0.7, y - cell * 0.5);
    ctx.stroke();
  }
}

function drawPrism(ctx, x, y, size, color) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 1.9);
  glow.addColorStop(0, 'rgba(94,234,212,0.8)');
  glow.addColorStop(1, 'rgba(94,234,212,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, size * 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.72, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * 0.72, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.72, y);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

function drawConchKey(ctx, x, y, size, time) {
  const bob = Math.sin(time * 3) * size * 0.05;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.5);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.95);
  glow.addColorStop(0, 'rgba(255,209,102,0.75)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.95, 0, Math.PI * 2);
  ctx.fill();
  // Shell spiral.
  ctx.fillStyle = '#ffb3d9';
  ctx.beginPath();
  ctx.arc(-size * 0.22, 0, size * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d95f9e';
  ctx.lineWidth = size * 0.07;
  ctx.beginPath();
  ctx.arc(-size * 0.22, 0, size * 0.19, 0.4, Math.PI * 1.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-size * 0.22, 0, size * 0.09, 0.4, Math.PI * 1.9);
  ctx.stroke();
  // Key shaft and teeth.
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = size * 0.13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.02, 0);
  ctx.lineTo(size * 0.52, 0);
  ctx.stroke();
  ctx.lineWidth = size * 0.1;
  ctx.beginPath();
  ctx.moveTo(size * 0.38, 0);
  ctx.lineTo(size * 0.38, size * 0.22);
  ctx.moveTo(size * 0.52, 0);
  ctx.lineTo(size * 0.52, size * 0.3);
  ctx.stroke();
  ctx.restore();
}

function drawPortal(ctx, run, geo) {
  const zone = run.zone;
  const { cell, ox, oy } = geo;
  const px = ox + (zone.portal.x + 0.5) * cell;
  const py = oy + (zone.portal.y + 0.5) * cell;
  const open = zone.hasKey;
  const pulse = 1 + Math.sin(zone.time * 3.2) * 0.08;
  const glow = ctx.createRadialGradient(px, py, 0, px, py, cell * 1.7 * pulse);
  glow.addColorStop(0, open ? 'rgba(123,241,227,0.9)' : 'rgba(255,143,171,0.75)');
  glow.addColorStop(1, 'rgba(123,241,227,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, cell * 1.7 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // Standing ring portal.
  ctx.strokeStyle = open ? '#7bf1e3' : '#ff8fab';
  ctx.lineWidth = Math.max(2.4, cell * 0.16);
  ctx.beginPath();
  ctx.ellipse(px, py, cell * 0.42 * pulse, cell * 0.58 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = open ? 'rgba(200,255,245,0.85)' : 'rgba(120,40,70,0.8)';
  ctx.beginPath();
  ctx.ellipse(px, py, cell * 0.3 * pulse, cell * 0.46 * pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!open) {
    // Padlock.
    plate(ctx, px - cell * 0.2, py - cell * 0.05, cell * 0.4, cell * 0.34, 4, '#ffd166');
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = Math.max(2, cell * 0.1);
    ctx.beginPath();
    ctx.arc(px, py - cell * 0.05, cell * 0.15, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#5e3c17';
    ctx.beginPath();
    ctx.arc(px, py + cell * 0.12, cell * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  // Label plate above the portal.
  ctx.font = 'bold 15px ' + FONT;
  const label = 'ASCENT';
  const w = ctx.measureText(label).width + 22;
  plate(ctx, Math.max(MAZE_RECT.x + 4, Math.min(px - w / 2, MAZE_RECT.x + MAZE_RECT.w - w - 4)), Math.max(MAZE_RECT.y + 4, py - cell * 1.55), w, 24, 12, 'rgba(4,20,38,0.92)',
    open ? '#7bf1e3' : '#ff8fab');
  text(ctx, label, Math.max(MAZE_RECT.x + w / 2 + 4, Math.min(px, MAZE_RECT.x + MAZE_RECT.w - w / 2 - 4)), Math.max(MAZE_RECT.y + 21, py - cell * 1.55 + 17), 15, '#ffffff', 'center');
}

function drawMinion(ctx, zone, foe, geo) {
  const { cell, ox, oy } = geo;
  const px = ox + (foe.px + 0.5) * cell;
  const py = oy + (foe.py + 0.5) * cell + Math.sin(zone.time * 4 + foe.seed) * 1.6;
  const stunned = zone.time < foe.stunnedUntil;
  ctx.save();
  ctx.translate(px, py);
  if (foe.kind === 'jelly') {
    ctx.fillStyle = stunned ? '#b8c9d9' : '#c084fc';
    ctx.beginPath();
    ctx.arc(0, -cell * 0.08, cell * 0.36, Math.PI, 0);
    ctx.quadraticCurveTo(cell * 0.36, cell * 0.22, cell * 0.18, cell * 0.14);
    ctx.quadraticCurveTo(0, cell * 0.3, -cell * 0.18, cell * 0.14);
    ctx.quadraticCurveTo(-cell * 0.36, cell * 0.22, -cell * 0.36, -cell * 0.08);
    ctx.fill();
    ctx.strokeStyle = stunned ? '#8fa5b8' : '#a855f7';
    ctx.lineWidth = 2;
    for (const lean of [-0.2, 0, 0.2]) {
      ctx.beginPath();
      ctx.moveTo(lean * cell, cell * 0.18);
      ctx.quadraticCurveTo(lean * cell + Math.sin(zone.time * 6 + lean * 9) * 3,
        cell * 0.4, lean * cell, cell * 0.55);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = stunned ? '#9db4c6' : '#3b6ea5';
    ctx.beginPath();
    ctx.ellipse(0, 0, cell * 0.44, cell * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-foe.facing * cell * 0.4, 0);
    ctx.lineTo(-foe.facing * cell * 0.72, -cell * 0.28);
    ctx.lineTo(-foe.facing * cell * 0.72, cell * 0.28);
    ctx.closePath();
    ctx.fill();
    // Lure.
    ctx.strokeStyle = '#9be7ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(foe.facing * cell * 0.2, -cell * 0.28);
    ctx.quadraticCurveTo(foe.facing * cell * 0.5, -cell * 0.62, foe.facing * cell * 0.62, -cell * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(foe.facing * cell * 0.62, -cell * 0.5, cell * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  // Eyes.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-cell * 0.13, -cell * 0.12, cell * 0.1, 0, Math.PI * 2);
  ctx.arc(cell * 0.13, -cell * 0.12, cell * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14213d';
  const look = foe.facing * cell * 0.04;
  ctx.beginPath();
  ctx.arc(-cell * 0.13 + look, -cell * 0.12, cell * 0.05, 0, Math.PI * 2);
  ctx.arc(cell * 0.13 + look, -cell * 0.12, cell * 0.05, 0, Math.PI * 2);
  ctx.fill();
  if (stunned) text(ctx, '✦ ✦', 0, -cell * 0.62, 13, '#ffe066', 'center');
  ctx.restore();
}

function drawBoss(ctx, run, geo) {
  const zone = run.zone;
  const boss = zone.boss;
  const { cell, ox, oy } = geo;
  const px = ox + (boss.px + 0.5) * cell;
  const py = oy + (boss.py + 0.5) * cell + Math.sin(zone.time * 2.2) * 2;
  const stunned = zone.time < boss.stunnedUntil;
  const size = cell * 1.55;
  const glow = ctx.createRadialGradient(px, py, 0, px, py, size * 1.5);
  glow.addColorStop(0, 'rgba(255,224,102,0.4)');
  glow.addColorStop(1, 'rgba(255,224,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, size * 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(px, py);
  ctx.scale(boss.facing, 1);
  // Tail.
  ctx.fillStyle = stunned ? '#7d93a8' : '#274b73';
  ctx.beginPath();
  ctx.moveTo(-size * 0.55, 0);
  ctx.quadraticCurveTo(-size * 1.05, -size * 0.55, -size * 0.95, -size * 0.05);
  ctx.quadraticCurveTo(-size * 1.1, size * 0.4, -size * 0.55, size * 0.22);
  ctx.closePath();
  ctx.fill();
  // Body.
  const bodyGrad = ctx.createLinearGradient(0, -size * 0.7, 0, size * 0.7);
  bodyGrad.addColorStop(0, stunned ? '#a8bfd2' : '#3f74a8');
  bodyGrad.addColorStop(1, stunned ? '#6d869c' : '#1d3f63');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.78, size * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  // Belly.
  ctx.fillStyle = 'rgba(200,230,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(size * 0.12, size * 0.3, size * 0.5, size * 0.28, 0, 0, Math.PI);
  ctx.fill();
  // Fin.
  ctx.fillStyle = stunned ? '#8fa5b8' : '#2c5a86';
  ctx.beginPath();
  ctx.moveTo(-size * 0.1, -size * 0.55);
  ctx.quadraticCurveTo(size * 0.15, -size * 1.0, size * 0.42, -size * 0.6);
  ctx.quadraticCurveTo(size * 0.1, -size * 0.42, -size * 0.1, -size * 0.55);
  ctx.fill();
  // Jaw and teeth.
  ctx.fillStyle = '#5e1030';
  ctx.beginPath();
  ctx.ellipse(size * 0.52, size * 0.22, size * 0.34, size * 0.24, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) {
    const tx = size * (0.3 + i * 0.13);
    ctx.beginPath();
    ctx.moveTo(tx, size * 0.06);
    ctx.lineTo(tx + size * 0.05, size * 0.26);
    ctx.lineTo(tx + size * 0.1, size * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tx, size * 0.42);
    ctx.lineTo(tx + size * 0.05, size * 0.24);
    ctx.lineTo(tx + size * 0.1, size * 0.42);
    ctx.closePath();
    ctx.fill();
  }
  // Eye.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(size * 0.34, -size * 0.28, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14213d';
  ctx.beginPath();
  ctx.arc(size * 0.38, -size * 0.28, size * 0.07, 0, Math.PI * 2);
  ctx.fill();
  // Glowing lure on a stalk — the Leviathan's crown of light.
  ctx.strokeStyle = '#9be7ff';
  ctx.lineWidth = Math.max(2.4, size * 0.05);
  ctx.beginPath();
  ctx.moveTo(size * 0.1, -size * 0.58);
  ctx.quadraticCurveTo(size * 0.55, -size * 1.25, size * 0.85, -size * 0.95);
  ctx.stroke();
  const lureGlow = ctx.createRadialGradient(size * 0.85, -size * 0.95, 0,
    size * 0.85, -size * 0.95, size * 0.42);
  lureGlow.addColorStop(0, 'rgba(255,240,170,0.95)');
  lureGlow.addColorStop(1, 'rgba(255,224,102,0)');
  ctx.fillStyle = lureGlow;
  ctx.beginPath();
  ctx.arc(size * 0.85, -size * 0.95, size * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(size * 0.85, -size * 0.95, size * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Name plate.
  const label = 'TRENCH LEVIATHAN';
  ctx.font = 'bold 16px ' + FONT;
  const w = ctx.measureText(label).width + 26;
  plate(ctx, Math.max(MAZE_RECT.x + 4, Math.min(px - w / 2, MAZE_RECT.x + MAZE_RECT.w - w - 4)), Math.max(MAZE_RECT.y + 56, py - size * 1.62), w, 27, 13, 'rgba(4,20,38,0.92)', '#ffe066');
  text(ctx, label, Math.max(MAZE_RECT.x + w / 2 + 4, Math.min(px, MAZE_RECT.x + MAZE_RECT.w - w / 2 - 4)), Math.max(MAZE_RECT.y + 75, py - size * 1.62 + 19), 16, '#ffe9a8', 'center');
  if (stunned) text(ctx, '✦ STUNNED ✦', px, py + size * 1.05, 15, '#7bf1e3', 'center');
}

function drawDiver(ctx, run, geo) {
  const zone = run.zone;
  const player = zone.player;
  const { cell, ox, oy } = geo;
  const px = ox + (player.px + 0.5) * cell;
  const py = oy + (player.py + 0.5) * cell + Math.sin(zone.time * 5) * 1.4;
  const size = cell * 1.05;
  const blink = zone.time < zone.invulnerableUntil && Math.floor(zone.time * 8) % 2 === 0;
  ctx.save();
  ctx.globalAlpha = blink ? 0.45 : 1;
  ctx.translate(px, py);
  ctx.scale(player.facing, 1);
  // Lamp glow.
  const glow = ctx.createRadialGradient(size * 0.5, -size * 0.2, 0, size * 0.5, -size * 0.2, size * 1.6);
  glow.addColorStop(0, 'rgba(255,243,196,0.55)');
  glow.addColorStop(1, 'rgba(255,243,196,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(size * 0.5, -size * 0.2, size * 1.6, 0, Math.PI * 2);
  ctx.fill();
  // Flippers.
  ctx.fillStyle = '#ffd166';
  const kick = Math.sin(zone.time * 9) * size * 0.1;
  ctx.beginPath();
  ctx.ellipse(-size * 0.42, size * 0.34 + kick, size * 0.3, size * 0.12, 0.5, 0, Math.PI * 2);
  ctx.ellipse(-size * 0.42, size * 0.52 - kick, size * 0.3, size * 0.12, 0.9, 0, Math.PI * 2);
  ctx.fill();
  // Suit body.
  ctx.fillStyle = '#ff8fab';
  rounded(ctx, -size * 0.34, -size * 0.05, size * 0.62, size * 0.62, size * 0.26);
  ctx.fill();
  ctx.fillStyle = '#e56b93';
  rounded(ctx, -size * 0.34, size * 0.3, size * 0.62, size * 0.27, size * 0.13);
  ctx.fill();
  // Air tank.
  ctx.fillStyle = '#c8fff5';
  rounded(ctx, -size * 0.52, -size * 0.28, size * 0.24, size * 0.62, size * 0.12);
  ctx.fill();
  // Helmet dome.
  const dome = ctx.createRadialGradient(size * 0.02, -size * 0.52, size * 0.08,
    size * 0.05, -size * 0.42, size * 0.5);
  dome.addColorStop(0, 'rgba(230,250,255,0.95)');
  dome.addColorStop(0.55, 'rgba(155,231,255,0.55)');
  dome.addColorStop(1, 'rgba(90,180,230,0.75)');
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.arc(size * 0.05, -size * 0.42, size * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = Math.max(2, size * 0.07);
  ctx.stroke();
  // Face.
  ctx.fillStyle = '#ffd9b3';
  ctx.beginPath();
  ctx.arc(size * 0.08, -size * 0.4, size * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5b3a29';
  ctx.beginPath();
  ctx.arc(size * 0.08, -size * 0.55, size * 0.27, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  ctx.fillStyle = '#14213d';
  ctx.beginPath();
  ctx.arc(size * 0.0, -size * 0.4, size * 0.045, 0, Math.PI * 2);
  ctx.arc(size * 0.19, -size * 0.4, size * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#14213d';
  ctx.lineWidth = Math.max(1.6, size * 0.04);
  ctx.beginPath();
  ctx.arc(size * 0.1, -size * 0.3, size * 0.1, 0.15 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  // Lamp in hand.
  ctx.strokeStyle = '#ff8fab';
  ctx.lineWidth = size * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.24, size * 0.16);
  ctx.lineTo(size * 0.52, size * 0.02);
  ctx.stroke();
  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.arc(size * 0.58, 0, size * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // YOU plate, clear of the helmet dome.
  plate(ctx, px - 27, py - size * 1.62, 54, 23, 11, 'rgba(4,20,38,0.92)', '#7bf1e3');
  text(ctx, 'YOU', px, py - size * 1.62 + 16, 14, '#ffffff', 'center');
}

function drawChart(ctx, run, x, y, w, h) {
  const zone = run.zone;
  const spec = zone.spec;
  plate(ctx, x, y, w, h, 10, '#06182e', 'rgba(123,241,227,0.5)');
  const cellW = w / spec.cols;
  const cellH = h / spec.rows;
  for (let gy = 0; gy < spec.rows; gy++) {
    for (let gx = 0; gx < spec.cols; gx++) {
      if (!zone.charted.has(gx + ',' + gy)) continue;
      ctx.fillStyle = zone.grid[gy][gx] === 1 ? spec.wall : 'rgba(155,231,255,0.22)';
      ctx.fillRect(x + gx * cellW, y + gy * cellH, cellW + 0.4, cellH + 0.4);
    }
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + (cx + 0.5) * cellW, y + (cy + 0.5) * cellH, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (zone.charted.has(zone.portal.x + ',' + zone.portal.y)) dot(zone.portal.x, zone.portal.y, '#7bf1e3', 4);
  if (!zone.key.taken && zone.charted.has(zone.key.x + ',' + zone.key.y)) dot(zone.key.x, zone.key.y, '#ffd166', 3.4);
  for (const prism of zone.prisms) {
    if (!prism.taken && zone.charted.has(prism.x + ',' + prism.y)) dot(prism.x, prism.y, '#5eead4', 3);
  }
  dot(zone.boss.px, zone.boss.py, '#ff6b81', 4.4);
  dot(zone.player.px, zone.player.py, '#ffffff', 4);
  ctx.strokeStyle = '#ffe066';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(x + (zone.player.px + 0.5) * cellW, y + (zone.player.py + 0.5) * cellH, 6.5, 0, Math.PI * 2);
  ctx.stroke();
}

// Raycast first-person view from the diver's eyes, for the inset.
export function drawDiverCam(ctx, run, x, y, w, h) {
  const zone = run.zone;
  const spec = zone.spec;
  ctx.save();
  rounded(ctx, x, y, w, h, 10);
  ctx.clip();
  const sky = ctx.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, '#0d3a5c');
  sky.addColorStop(0.5, '#0a2c4a');
  sky.addColorStop(1, '#06182e');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  // Light rays from the surface.
  ctx.fillStyle = 'rgba(155,231,255,0.10)';
  for (let i = 0; i < 4; i++) {
    const rx = x + w * (0.14 + i * 0.24);
    ctx.beginPath();
    ctx.moveTo(rx, y);
    ctx.lineTo(rx + w * 0.09, y);
    ctx.lineTo(rx + w * 0.2, y + h * 0.72);
    ctx.lineTo(rx + w * 0.02, y + h * 0.72);
    ctx.closePath();
    ctx.fill();
  }
  const px = zone.player.px + 0.5;
  const py = zone.player.py + 0.5;
  const angle = zone.facing;
  const fov = 1.15;
  const rays = 96;
  const depths = [];
  for (let i = 0; i < rays; i++) {
    const rayAngle = angle - fov / 2 + (i / (rays - 1)) * fov;
    const dx = Math.cos(rayAngle);
    const dy = Math.sin(rayAngle);
    let mapX = Math.floor(px);
    let mapY = Math.floor(py);
    const deltaX = Math.abs(1 / (dx || 1e-9));
    const deltaY = Math.abs(1 / (dy || 1e-9));
    let stepX; let stepY; let sideX; let sideY;
    if (dx < 0) { stepX = -1; sideX = (px - mapX) * deltaX; }
    else { stepX = 1; sideX = (mapX + 1 - px) * deltaX; }
    if (dy < 0) { stepY = -1; sideY = (py - mapY) * deltaY; }
    else { stepY = 1; sideY = (mapY + 1 - py) * deltaY; }
    let side = 0;
    let guard = 0;
    while (guard++ < 64) {
      if (sideX < sideY) { sideX += deltaX; mapX += stepX; side = 0; }
      else { sideY += deltaY; mapY += stepY; side = 1; }
      if (mapX < 0 || mapY < 0 || mapX >= spec.cols || mapY >= spec.rows) break;
      if (zone.grid[mapY][mapX] === 1) break;
    }
    const rawDist = side === 0 ? sideX - deltaX : sideY - deltaY;
    const dist = Math.max(0.12, rawDist * Math.cos(rayAngle - angle));
    depths.push(dist);
    const wallH = Math.min(h * 1.6, (h * 1.05) / dist);
    const shade = Math.max(0.18, 1 - dist / 13) * (side === 1 ? 0.72 : 1);
    ctx.fillStyle = shadeColor(spec.wall, shade);
    const sliceW = w / rays + 1;
    ctx.fillRect(x + (i * w) / rays, y + (h - wallH) / 2, sliceW, wallH);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.22 * shade) + ')';
    ctx.fillRect(x + (i * w) / rays, y + (h - wallH) / 2, sliceW, Math.max(2, wallH * 0.06));
  }
  // Sprites in view: boss first, then minions, prisms, portal.
  const sprites = [
    { x: zone.boss.px + 0.5, y: zone.boss.py + 0.5, kind: 'boss', scale: 1.5 },
    ...zone.minions.map((m) => ({ x: m.px + 0.5, y: m.py + 0.5, kind: m.kind, scale: 0.8 })),
    ...zone.prisms.filter((p) => !p.taken)
      .map((p) => ({ x: p.x + 0.5, y: p.y + 0.5, kind: 'prism', scale: 0.55 })),
    { x: zone.portal.x + 0.5, y: zone.portal.y + 0.5, kind: 'portal', scale: 1.1 },
  ].map((s) => ({ ...s, dist: Math.hypot(s.x - px, s.y - py) }))
    .sort((a, b) => b.dist - a.dist);
  for (const sprite of sprites) {
    if (sprite.dist < 0.4 || sprite.dist > 14) continue;
    let rel = Math.atan2(sprite.y - py, sprite.x - px) - angle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > fov * 0.62) continue;
    const screenX = x + w / 2 + (rel / fov) * w;
    const col = Math.max(0, Math.min(rays - 1, Math.floor(((screenX - x) / w) * rays)));
    if (depths[col] < sprite.dist - 0.4) continue;
    const size = Math.min(h * 0.98, (h * 1.05 * sprite.scale) / sprite.dist);
    const cy = y + h / 2 + size * 0.08;
    drawCamSprite(ctx, sprite.kind, screenX, cy, size, zone);
  }
  ctx.restore();
  rounded(ctx, x, y, w, h, 10);
  ctx.strokeStyle = 'rgba(255,209,102,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function shadeColor(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor + 8));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor + 14));
  const b = Math.min(255, Math.round((n & 255) * factor + 24));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function drawCamSprite(ctx, kind, x, y, size, zone) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'boss') {
    const grad = ctx.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
    grad.addColorStop(0, '#3f74a8');
    grad.addColorStop(1, '#1d3f63');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.52, size * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5e1030';
    ctx.beginPath();
    ctx.ellipse(0, size * 0.2, size * 0.34, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) {
      const tx = -size * 0.3 + i * size * 0.12;
      ctx.beginPath();
      ctx.moveTo(tx, size * 0.05);
      ctx.lineTo(tx + size * 0.05, size * 0.26);
      ctx.lineTo(tx + size * 0.1, size * 0.05);
      ctx.closePath();
      ctx.fill();
    }
    for (const ex of [-0.24, 0.24]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex * size, -size * 0.2, size * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#14213d';
      ctx.beginPath();
      ctx.arc(ex * size, -size * 0.2, size * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#9be7ff';
    ctx.lineWidth = Math.max(2, size * 0.03);
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.44);
    ctx.quadraticCurveTo(size * 0.3, -size * 0.85, size * 0.42, -size * 0.62);
    ctx.stroke();
    const glow = ctx.createRadialGradient(size * 0.42, -size * 0.62, 0,
      size * 0.42, -size * 0.62, size * 0.34);
    glow.addColorStop(0, 'rgba(255,240,170,0.95)');
    glow.addColorStop(1, 'rgba(255,224,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(size * 0.42, -size * 0.62, size * 0.34, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'jelly') {
    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.arc(0, -size * 0.1, size * 0.34, Math.PI, 0);
    ctx.quadraticCurveTo(size * 0.34, size * 0.2, 0, size * 0.12);
    ctx.quadraticCurveTo(-size * 0.34, size * 0.2, -size * 0.34, -size * 0.1);
    ctx.fill();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = Math.max(2, size * 0.04);
    for (const lean of [-0.18, 0, 0.18]) {
      ctx.beginPath();
      ctx.moveTo(lean * size, size * 0.14);
      ctx.quadraticCurveTo(lean * size + Math.sin(zone.time * 6 + lean * 9) * size * 0.05,
        size * 0.36, lean * size, size * 0.52);
      ctx.stroke();
    }
  } else if (kind === 'angler') {
    ctx.fillStyle = '#3b6ea5';
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.42, size * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(size * 0.3, -size * 0.44, size * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'prism') {
    drawPrism(ctx, 0, 0, size * 0.4, '#5eead4');
  } else if (kind === 'portal') {
    ctx.strokeStyle = '#7bf1e3';
    ctx.lineWidth = Math.max(3, size * 0.07);
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.3, size * 0.46, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(200,255,245,0.8)';
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.2, size * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHeart(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.fillStyle = filled ? '#ff5d8f' : 'rgba(255,93,143,0.25)';
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-13, -4, -7, -14, 0, -7);
  ctx.bezierCurveTo(7, -14, 13, -4, 0, 7);
  ctx.fill();
  ctx.restore();
}

function drawPanel(ctx, run) {
  const zone = run.zone;
  const { x, y, w, h } = PANEL_RECT;
  plate(ctx, x, y, w, h, 14, 'rgba(6,24,46,0.94)', 'rgba(123,241,227,0.55)');
  const innerX = x + 16;
  const innerW = w - 32;
  let cy = y + 14;

  text(ctx, 'TRENCH CHART', innerX, cy + 18, 19, '#ffe9a8', 'left', 'bold', SERIF);
  text(ctx, chartedPercent(zone) + '% surveyed', x + w - 16, cy + 18, 16, '#9be7ff', 'right');
  cy += 28;
  drawChart(ctx, run, innerX, cy, innerW, 142);
  cy += 150;

  // Diver-cam inset with label pill.
  drawDiverCam(ctx, run, innerX, cy, innerW, 110);
  plate(ctx, innerX + 8, cy + 8, 196, 26, 13, 'rgba(4,20,38,0.88)');
  text(ctx, 'DIVER CAM · FIRST-PERSON', innerX + 18, cy + 26, 13.5, '#ffe9a8');
  cy += 118;

  text(ctx, 'OBJECTIVE', innerX, cy + 16, 15, '#ffd166');
  cy += 22;
  wrapText(ctx, objectiveText(run), innerX, cy + 18, innerW, 21, 19, '#ffffff');
  cy += 48;

  text(ctx, 'VITALITY', innerX, cy + 16, 14, '#9be7ff');
  for (let i = 0; i < 3; i++) drawHeart(ctx, innerX + 118 + i * 34, cy + 12, 24, i < run.hearts);
  cy += 30;

  // Pearls and prisms.
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(innerX + 10, cy + 12, 9, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'PEARLS', innerX + 26, cy + 18, 15, '#9be7ff');
  text(ctx, zone.pearlsHeld + ' / ' + PEARL_TOTAL, innerX + 118, cy + 20, 21, '#ffffff');
  drawPrism(ctx, innerX + 196, cy + 12, 11, '#5eead4');
  text(ctx, 'PRISMS', innerX + 214, cy + 18, 15, '#9be7ff');
  text(ctx, String(zone.prismsHeld), x + w - 20, cy + 20, 21, '#ffffff', 'right');
  cy += 34;

  text(ctx, 'CONCH KEY', innerX, cy + 18, 15, '#9be7ff');
  ctx.globalAlpha = zone.hasKey ? 1 : 0.28;
  drawConchKey(ctx, innerX + 128, cy + 12, 34, 0);
  ctx.globalAlpha = 1;
  text(ctx, zone.hasKey ? 'IN HAND' : 'MISSING', innerX + 162, cy + 18, 15,
    zone.hasKey ? '#7bf1e3' : '#ff8fab');
  cy += 36;

  text(ctx, 'OXYGEN', innerX, cy + 14, 14, '#9be7ff');
  cy += 20;
  plate(ctx, innerX, cy, innerW, 20, 10, '#12314f');
  const oxyW = Math.max(0, innerW * zone.oxygen / 100);
  if (oxyW > 4) {
    const grad = ctx.createLinearGradient(innerX, cy, innerX + innerW, cy);
    grad.addColorStop(0, '#38b6e3');
    grad.addColorStop(1, '#7bf1e3');
    plate(ctx, innerX, cy, oxyW, 20, 10, grad);
  }
  text(ctx, Math.round(zone.oxygen) + '%', innerX + innerW / 2, cy + 15, 14, '#04263b', 'center');
  cy += 32;

  text(ctx, 'BADGES', innerX, cy + 14, 14, '#9be7ff');
  cy += 20;
  const badgeW = (innerW - 16) / 3;
  BADGE_NAMES.forEach((name, i) => {
    const bx = innerX + (i % 3) * (badgeW + 8);
    const by = cy + Math.floor(i / 3) * 34;
    const earned = run.badges.has(name);
    plate(ctx, bx, by, badgeW, 28, 14, earned ? '#ffd166' : 'rgba(51,80,110,0.55)',
      earned ? '#ffe9a8' : 'rgba(155,231,255,0.35)');
    text(ctx, name, bx + badgeW / 2, by + 19, 12.5, earned ? '#4a2f05' : '#7d9bb8', 'center');
  });
  cy += 72;

  text(ctx, run.timeTrial ? 'RACE THE TIDE · ON — DOUBLE PEARLS' : 'RACE THE TIDE · DOUBLE PEARLS',
    innerX, cy + 14, 14.5, '#ffd166');
  cy += 22;
  text(ctx, 'WASD / arrows swim · click = swim there', innerX, cy + 13, 13.5, '#b9d9ef', 'left', 'normal');
  text(ctx, 'Shift dash · Space sonar · V diver cam', innerX, cy + 31, 13.5, '#b9d9ef', 'left', 'normal');
  text(ctx, 'T race the tide · Y daily · P pause · M mute', innerX, cy + 49, 13.5, '#b9d9ef', 'left', 'normal');
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, size, color) {
  ctx.font = 'bold ' + size + 'px ' + FONT;
  const words = value.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, ly, size, color);
      line = word;
      ly += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) text(ctx, line, x, ly, size, color);
}

function drawBackdrop(ctx, run) {
  drawBackground(ctx, run.zone);
  // The full live scene behind overlays keeps every shot honest and
  // dense: top bar, maze and panel, dimmed under the plate.
  if (run.zone) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    drawTopBar(ctx, run);
    drawMaze(ctx, run);
    drawPanel(ctx, run);
    ctx.restore();
  }
}

function drawTitle(ctx, run) {
  drawBackdrop(ctx, run);
  plate(ctx, 165, 168, 700, 464, 26, 'rgba(5,22,42,0.94)', '#7bf1e3');
  text(ctx, 'ABYSS BLOOM', 515, 268, 76, '#ffe9a8', 'center', 'bold', SERIF);
  text(ctx, 'THE TRENCH MAZE', 515, 308, 24, '#9be7ff', 'center');
  wrapText(ctx, 'Dive eight glowing trenches. Find the conch key, gather pearls and prisms, ' +
    'chart the maze, and slip past the Trench Leviathan to the ASCENT portal before your oxygen runs out.',
    275, 356, 480, 27, 20, '#e8f6ff');
  const lines = [
    'WASD / arrows — swim        Click — swim there',
    'Shift — dash        Space — sonar ping (stuns hunters)',
    'V — diver cam        T — race the tide        Y — daily seed',
    'P — pause        H — help        R — restart        M — mute',
  ];
  lines.forEach((line, i) => text(ctx, line, 515, 462 + i * 30, 18, '#b9d9ef', 'center', 'normal'));
  plate(ctx, 365, 592, 300, 52, 26, '#ffd166');
  text(ctx, 'PRESS ENTER TO DIVE', 515, 626, 21, '#4a2f05', 'center');
}

function drawSummary(ctx, run) {
  drawBackdrop(ctx, run);
  const s = run.lastSummary;
  const title = run.screen === 'victory' ? 'YOU REACHED THE SUNLIGHT!'
    : run.screen === 'gameover' ? 'THE TRENCH KEEPS YOU'
      : 'ZONE CLEARED!';
  plate(ctx, 340, 138, 600, 536, 26, 'rgba(5,22,42,0.95)', '#ffd166');
  text(ctx, title, 640, 212, 42, '#ffe9a8', 'center', 'bold', SERIF);
  text(ctx, s.zoneName, 640, 248, 22, '#9be7ff', 'center');
  const rows = [
    ['Time', formatTime(s.time) + '  (par ' + formatTime(s.par) + ')' + (s.isBest ? '  ★ best' : '')],
    ['Steps', String(s.steps)],
    ['Pearls', s.pearls + ' / ' + PEARL_TOTAL],
    ['Prisms', s.prisms + ' / 3'],
    ['Charted', s.charted + '%'],
    ['Par bonus', '+' + s.parBonus],
    ['Vitality bonus', '+' + s.heartBonus],
    ['Pearl bonus', '+' + s.pearlBonus],
    ['Zone bonus', '+' + s.gained],
    ['SCORE', formatScore(s.score)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 292 + i * 29;
    text(ctx, label, 440, y, 19, '#9be7ff', 'left', 'normal');
    text(ctx, value, 840, y, 20, i === rows.length - 1 ? '#ffe066' : '#ffffff', 'right');
  });
  const prompt = run.screen === 'complete' ? 'PRESS ENTER FOR THE NEXT ZONE'
    : 'PRESS ENTER TO DIVE AGAIN';
  plate(ctx, 465, 596, 350, 48, 24, '#ffd166');
  text(ctx, prompt, 640, 627, 18, '#4a2f05', 'center');
}

export function drawScene(ctx, run, options = {}) {
  drawBackground(ctx, run.zone);
  if (run.screen === 'title') { drawTitle(ctx, run); return; }
  if (run.screen === 'complete' || run.screen === 'victory' || run.screen === 'gameover') {
    drawSummary(ctx, run);
    return;
  }
  drawTopBar(ctx, run);
  drawMaze(ctx, run);
  drawPanel(ctx, run);
  if (options.paused) {
    plate(ctx, 440, 330, 400, 140, 22, 'rgba(5,22,42,0.95)', '#7bf1e3');
    text(ctx, 'PAUSED', 640, 392, 44, '#ffe9a8', 'center', 'bold', SERIF);
    text(ctx, 'Press P to keep swimming', 640, 430, 19, '#b9d9ef', 'center', 'normal');
  }
  if (options.help) {
    plate(ctx, 340, 190, 600, 420, 24, 'rgba(5,22,42,0.96)', '#7bf1e3');
    text(ctx, 'HOW TO DIVE', 640, 252, 38, '#ffe9a8', 'center', 'bold', SERIF);
    const lines = [
      'Find the conch key, open the hatch, reach the ASCENT portal.',
      'Pearls and prisms raise your score; prisms refill oxygen.',
      'Air vents refill oxygen fully. Watch the meter!',
      'Jelly drifters and the Trench Leviathan hunt by corridor.',
      'Sonar (Space) charts the trench and stuns nearby hunters.',
      'Dash (Shift) is fast but burns oxygen. Race the tide (T)',
      'doubles pearl pay. V shows the diver cam full-screen.',
    ];
    lines.forEach((line, i) =>
      text(ctx, line, 640, 302 + i * 34, 19, '#e8f6ff', 'center', 'normal'));
    text(ctx, 'Press H to close', 640, 568, 18, '#ffd166', 'center');
  }
  if (options.camFull && run.zone) {
    drawDiverCam(ctx, run, MAZE_RECT.x, MAZE_RECT.y, MAZE_RECT.w, MAZE_RECT.h);
    plate(ctx, MAZE_RECT.x + 16, MAZE_RECT.y + 16, 300, 36, 18, 'rgba(4,20,38,0.9)', '#ffd166');
    text(ctx, 'DIVER CAM · FIRST-PERSON', MAZE_RECT.x + 32, MAZE_RECT.y + 40, 17, '#ffe9a8');
  }
}
