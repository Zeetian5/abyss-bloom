// Hand-in program for Abyss Bloom: copies game/ and screenshots/ to
// the output directory and writes dossier.json with the kit library.
// It also enforces the screenshot gate itself — 3 to 4 images, each at
// most 256 KiB, long side at most 1280, short side at least 480 — and
// refuses to hand in anything that would fail it on the server.

import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = new URL('.', import.meta.url).pathname;
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const MAX_SHOT_BYTES = 256 * 1024;
const MAX_LONG_SIDE = 1280;
const MIN_SHORT_SIDE = 480;

function pngSize(bytes: Buffer): [number, number] {
  // IHDR width and height sit at fixed offsets in a PNG.
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

function jpegSize(bytes: Buffer): [number, number] {
  // Walk JPEG segments until a start-of-frame marker carries the size.
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return [bytes.readUInt16BE(offset + 7), bytes.readUInt16BE(offset + 5)];
    }
    offset += 2 + length;
  }
  throw new Error('could not read JPEG dimensions');
}

function checkScreenshots(dir: string): string[] {
  const names = readdirSync(dir)
    .filter((name) => !name.startsWith('.'))
    .sort();
  if (names.length < 3 || names.length > 4) {
    throw new Error('screenshots/ must hold 3 to 4 images, found ' + names.length);
  }
  for (const name of names) {
    const path = join(dir, name);
    const bytes = readFileSync(path);
    if (bytes.length > MAX_SHOT_BYTES) {
      throw new Error(name + ' is ' + bytes.length + ' bytes, over the 256 KiB gate');
    }
    const lower = name.toLowerCase();
    const [width, height] = lower.endsWith('.png') ? pngSize(bytes) : jpegSize(bytes);
    const longSide = Math.max(width, height);
    const shortSide = Math.min(width, height);
    if (longSide > MAX_LONG_SIDE) {
      throw new Error(name + ' long side ' + longSide + ' exceeds ' + MAX_LONG_SIDE);
    }
    if (shortSide < MIN_SHORT_SIDE) {
      throw new Error(name + ' short side ' + shortSide + ' under ' + MIN_SHORT_SIDE);
    }
    console.log('screenshot ok:', name, width + 'x' + height, bytes.length, 'bytes');
  }
  return names;
}

const shotsDir = join(repoDir, 'screenshots');
checkScreenshots(shotsDir);

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: MAX_SHOT_BYTES },
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log('dossier.json written:', dossier.length, 'bytes');
console.log('game files handed in from', join(repoDir, 'game'),
  '(' + statSync(join(repoDir, 'game', 'index.html')).size + ' byte index)');
