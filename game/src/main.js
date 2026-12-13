// Boot and main loop for Abyss Bloom. Wires input, audio and the
// simulation together; ?shot=cover|pulse|title|complete stages a
// screenshot scene through the real rules (see shots.js).

import { newRun, startZone, updateWorld, walkTo, fireSonar, announce } from './world.js';
import { drawScene, cellFromPixel, VIEW_W, VIEW_H } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';
import { hashSeed } from './random.js';
import {
  ensureAudio, setMuted, isMuted, playPearl, playPrism, playKey,
  playSonar, playHurt, playHatch, playWin, playLose, playBossWarn, playBubble,
} from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(globalThis.location ? globalThis.location.search : '');
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));

let run;
let paused = false;
let helpOpen = false;
let camFull = false;
let lastState = null;

function dailySeed() {
  const now = new Date();
  return hashSeed('abyss-bloom-' + now.getUTCFullYear() + '-'
    + (now.getUTCMonth() + 1) + '-' + now.getUTCDate());
}

function freshRun(seed, daily = false) {
  run = newRun(seed, { daily });
  startZone(run, 0);
  run.screen = 'title';
  paused = false;
  helpOpen = false;
  camFull = false;
  lastState = snapshot();
}

function snapshot() {
  if (!run.zone) return null;
  return {
    pearls: run.zone.pearlsHeld,
    prisms: run.zone.prismsHeld,
    hasKey: run.zone.hasKey,
    hatchOpen: Boolean(run.zone.hatch && run.zone.hatch.open),
    hearts: run.hearts,
    screen: run.screen,
    bossAnnounced: run.zone.boss.announced,
  };
}

// Sound effects follow state changes, so the rules stay audio-free.
function playStateSounds() {
  const now = snapshot();
  if (!now || !lastState) { lastState = now; return; }
  if (now.pearls > lastState.pearls) playPearl();
  if (now.prisms > lastState.prisms) playPrism();
  if (now.hasKey && !lastState.hasKey) playKey();
  if (now.hatchOpen && !lastState.hatchOpen) playHatch();
  if (now.hearts < lastState.hearts) playHurt();
  if (now.bossAnnounced && !lastState.bossAnnounced) playBossWarn();
  if (now.screen !== lastState.screen) {
    if (now.screen === 'complete' || now.screen === 'victory') playWin();
    if (now.screen === 'gameover') playLose();
  }
  lastState = now;
}

if (shotName) {
  run = stageShot(shotName, seedParam || 20261213);
  lastState = snapshot();
  drawScene(ctx, run, {});
} else {
  freshRun(seedParam || 20261213);
  const input = createInput(canvas, {
    onAnyKey() { ensureAudio(); },
    onSonar() {
      if (run.screen === 'play' && fireSonar(run)) playSonar();
    },
    onConfirm() {
      ensureAudio();
      if (run.screen === 'title') {
        run.screen = 'play';
        announce(run, 'Find the conch key — the ASCENT portal is sealed', 3.4);
      } else if (run.screen === 'complete') {
        startZone(run, run.zoneIndex + 1);
      } else if (run.screen === 'victory' || run.screen === 'gameover') {
        freshRun(run.seed, run.daily);
        run.screen = 'play';
      }
    },
    onPause() { if (run.screen === 'play') paused = !paused; },
    onHelp() { helpOpen = !helpOpen; },
    onMute() { setMuted(!isMuted()); },
    onRestart() {
      const keepTrial = run.timeTrial;
      freshRun(run.seed, run.daily);
      run.timeTrial = keepTrial;
      run.screen = 'play';
    },
    onCamToggle() { camFull = !camFull; },
    onTimeTrial() {
      run.timeTrial = !run.timeTrial;
      announce(run, run.timeTrial
        ? 'Race the tide ON — pearls pay double, beat par!'
        : 'Race the tide off', 2.6);
    },
    onDaily() {
      freshRun(dailySeed(), true);
      run.screen = 'play';
      announce(run, 'Daily seed dive — same trench for everyone today', 3);
    },
    onClick(px, py) {
      ensureAudio();
      if (run.screen === 'title') { run.screen = 'play'; return; }
      if (run.screen !== 'play' || !run.zone) return;
      const cell = cellFromPixel(run.zone, px, py);
      if (cell) walkTo(run, cell[0], cell[1]);
    },
  });

  let previous = performance.now();
  let bubbleTimer = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (!paused && !helpOpen && run.screen === 'play') {
      updateWorld(run, dt, input.intent());
      playStateSounds();
      bubbleTimer -= dt;
      if (bubbleTimer <= 0) {
        bubbleTimer = 1.6 + Math.random() * 2.4;
        playBubble();
      }
    }
    drawScene(ctx, run, { paused, help: helpOpen, camFull });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
