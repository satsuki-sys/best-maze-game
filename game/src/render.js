// Rendering for Lanterndeep: the lantern-lit maze, the chart that fills
// in as you explore, the timed-and-counted HUD, and every overlay screen.

import {
  VIEW, PALETTE, DIFFICULTIES, KEY_GLYPHS, KEY_NAMES,
  formatClock, formatClockShort,
} from './config.js';
import { cellHash } from './random.js';
import { chartedFraction, effectiveTime, readBestTime, scoreRun } from './state.js';

const SERIF = 'Georgia, "Times New Roman", serif';

export function panelButtons() {
  const x = VIEW.panelX + 16;
  const w = (VIEW.panelW - 44) / 2;
  const rows = [
    ['new', 'New maze (N)'],
    ['hint', 'Hint +3s (H)'],
    ['pause', 'Pause (P)'],
    ['sound', 'Sound (M)'],
    ['help', 'How to play (?)'],
    ['restart', 'Restart (R)'],
  ];
  return rows.map(([id, label], i) => ({
    id,
    label,
    x: x + (i % 2) * (w + 12),
    y: 586 + Math.floor(i / 2) * 36,
    w,
    h: 30,
  }));
}

export function titleButtons() {
  return DIFFICULTIES.map((d, i) => ({
    id: `difficulty:${d.id}`,
    label: d.label,
    blurb: d.blurb,
    x: 300,
    y: 404 + i * 62,
    w: 420,
    h: 52,
  }));
}

export function wonButtons() {
  return [
    { id: 'next', label: 'Next maze, deeper  (Enter)', x: 430, y: 548, w: 420, h: 52 },
    { id: 'new', label: 'Same depth, new maze  (N)', x: 430, y: 612, w: 420, h: 44 },
  ];
}

export function buttonsFor(run) {
  if (run.screen === 'title') return [...titleButtons(), ...panelButtons()];
  if (run.screen === 'won') return [...wonButtons(), ...panelButtons()];
  return panelButtons();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, { size = 16, colour = PALETTE.parchment, align = 'left', weight = 'normal', spacing = 0 } = {}) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${SERIF}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(value, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

export function cameraFor(run) {
  const { maze, player } = run;
  const viewCols = VIEW.mazeW / VIEW.cell;
  const viewRows = VIEW.mazeH / VIEW.cell;
  const clampAxis = (focus, view, total) => {
    if (total <= view) return (total - view) / 2;
    return Math.max(0, Math.min(total - view, focus - view / 2));
  };
  return {
    x: clampAxis(player.px, viewCols, maze.cols),
    y: clampAxis(player.py, viewRows, maze.rows),
  };
}

export function cellToScreen(run, camera, cx, cy) {
  return {
    x: VIEW.mazeX + (cx - camera.x) * VIEW.cell + VIEW.cell / 2,
    y: VIEW.mazeY + (cy - camera.y) * VIEW.cell + VIEW.cell / 2,
  };
}

export function screenToCell(run, camera, sx, sy) {
  return {
    x: Math.floor(camera.x + (sx - VIEW.mazeX) / VIEW.cell),
    y: Math.floor(camera.y + (sy - VIEW.mazeY) / VIEW.cell),
  };
}

function drawFloorAndWalls(ctx, run, camera, now) {
  const { maze } = run;
  const cell = VIEW.cell;
  const x0 = Math.max(0, Math.floor(camera.x) - 1);
  const y0 = Math.max(0, Math.floor(camera.y) - 1);
  const x1 = Math.min(maze.cols - 1, Math.ceil(camera.x + VIEW.mazeW / cell) + 1);
  const y1 = Math.min(maze.rows - 1, Math.ceil(camera.y + VIEW.mazeH / cell) + 1);

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const sx = VIEW.mazeX + (x - camera.x) * cell;
      const sy = VIEW.mazeY + (y - camera.y) * cell;
      const charted = run.charted.has(`${x},${y}`);
      if (maze.grid[y][x] === 0) {
        ctx.fillStyle = charted
          ? ((x + y) % 2 === 0 ? PALETTE.floorSeen : '#22336c')
          : ((x + y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB);
        ctx.fillRect(sx, sy, cell, cell);
        const speck = cellHash(x, y, maze.seedText);
        if (speck > 0.72) {
          ctx.fillStyle = 'rgba(160, 190, 255, 0.20)';
          ctx.beginPath();
          ctx.arc(sx + 8 + speck * 30, sy + 10 + ((speck * 97) % 28), 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const grad = ctx.createLinearGradient(sx, sy, sx, sy + cell);
        grad.addColorStop(0, charted ? '#5a71ba' : PALETTE.wallTop);
        grad.addColorStop(0.45, PALETTE.wallFace);
        grad.addColorStop(1, PALETTE.wallShade);
        ctx.fillStyle = grad;
        roundRect(ctx, sx + 1.5, sy + 1.5, cell - 3, cell - 3, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(150, 180, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Crystal glints set into some walls, fixed by the maze seed.
        const glint = cellHash(x * 3 + 1, y * 5 + 2, maze.seedText);
        if (glint > 0.62) {
          const gx = sx + 10 + glint * 26;
          const gy = sy + 12 + ((glint * 131) % 24);
          const twinkle = 0.55 + 0.45 * Math.sin(now * 2.2 + glint * 40);
          ctx.fillStyle = glint > 0.85
            ? `rgba(64, 224, 208, ${0.75 * twinkle})`
            : `rgba(154, 123, 255, ${0.7 * twinkle})`;
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(Math.PI / 4);
          const s = glint > 0.85 ? 5 : 3.6;
          ctx.fillRect(-s / 2, -s / 2, s, s);
          ctx.restore();
        }
      }
      if (!charted) {
        ctx.fillStyle = 'rgba(4, 7, 18, 0.24)';
        ctx.fillRect(sx, sy, cell, cell);
      }
    }
  }
}

function drawTrailAndHint(ctx, run, camera, now) {
  ctx.fillStyle = 'rgba(255, 199, 95, 0.34)';
  const recent = run.trail.slice(-140);
  for (const step of recent) {
    const p = cellToScreen(run, camera, step.x, step.y);
    if (p.x < VIEW.mazeX || p.y < VIEW.mazeY || p.x > VIEW.mazeX + VIEW.mazeW || p.y > VIEW.mazeY + VIEW.mazeH) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (run.hintPath && run.time < run.hintUntil) {
    const fade = Math.min(1, (run.hintUntil - run.time) / 1.2);
    run.hintPath.forEach((step, i) => {
      const p = cellToScreen(run, camera, step.x, step.y);
      const pulse = 0.65 + 0.35 * Math.sin(now * 6 - i * 0.55);
      ctx.fillStyle = `rgba(64, 224, 208, ${0.85 * fade * pulse})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(230, 255, 250, ${0.9 * fade})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

function drawGate(ctx, run, camera, now) {
  const { gate } = run.maze;
  const p = cellToScreen(run, camera, gate.x, gate.y);
  const open = run.keysHeld >= 3;
  const pulse = 0.75 + 0.25 * Math.sin(now * 3.4);
  const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 58);
  glow.addColorStop(0, open ? `rgba(255, 227, 161, ${0.85 * pulse})` : 'rgba(255, 125, 156, 0.5)');
  glow.addColorStop(1, 'rgba(255, 199, 95, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 58, 0, Math.PI * 2);
  ctx.fill();

  // Stone arch with a sunrise inside it.
  ctx.strokeStyle = open ? PALETTE.goldBright : '#8d7bb8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 4, 19, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - 17, p.y + 4);
  ctx.lineTo(p.x - 17, p.y + 19);
  ctx.moveTo(p.x + 17, p.y + 4);
  ctx.lineTo(p.x + 17, p.y + 19);
  ctx.stroke();
  const sun = ctx.createRadialGradient(p.x, p.y + 8, 1, p.x, p.y + 8, 15);
  sun.addColorStop(0, open ? '#fff6d8' : '#cdb9e8');
  sun.addColorStop(1, open ? 'rgba(255, 159, 67, 0.15)' : 'rgba(120, 100, 180, 0.15)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 8, 14, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  if (!open) {
    // Three empty keyholes say exactly what the gate wants.
    for (let i = 0; i < 3; i += 1) {
      const kx = p.x + (i - 1) * 13;
      ctx.fillStyle = i < run.keysHeld ? PALETTE.gold : 'rgba(20, 26, 54, 0.9)';
      ctx.beginPath();
      ctx.arc(kx, p.y - 22, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  text(ctx, open ? 'DAWN GATE — OPEN' : 'DAWN GATE', Math.max(VIEW.mazeX + 86, Math.min(VIEW.mazeX + VIEW.mazeW - 86, p.x)), p.y - 38, {
    size: 13, colour: open ? PALETTE.goldBright : '#d9c8ff', align: 'center', weight: 'bold', spacing: 1,
  });
}

function drawPickups(ctx, run, camera, now) {
  const { maze } = run;
  for (const gem of maze.gems) {
    if (gem.taken) continue;
    const p = cellToScreen(run, camera, gem.x, gem.y);
    const bob = Math.sin(now * 3 + gem.x * 1.7 + gem.y) * 2.5;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALETTE.teal;
    ctx.shadowColor = PALETTE.teal;
    ctx.shadowBlur = 10;
    ctx.fillRect(-5.5, -5.5, 11, 11);
    ctx.fillStyle = '#d9fffa';
    ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
    ctx.restore();
  }
  maze.keys.forEach((sunKey, i) => {
    if (sunKey.taken) return;
    const p = cellToScreen(run, camera, sunKey.x, sunKey.y);
    const bob = Math.sin(now * 2.6 + i * 2.1) * 3;
    const glow = ctx.createRadialGradient(p.x, p.y + bob, 1, p.x, p.y + bob, 30);
    glow.addColorStop(0, 'rgba(255, 199, 95, 0.8)');
    glow.addColorStop(1, 'rgba(255, 199, 95, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(p.x - 6, p.y + bob - 4, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + bob + 1);
    ctx.lineTo(p.x + 13, p.y + bob + 13);
    ctx.moveTo(p.x + 8, p.y + bob + 8);
    ctx.lineTo(p.x + 13, p.y + bob + 3);
    ctx.moveTo(p.x + 12, p.y + bob + 12);
    ctx.lineTo(p.x + 17, p.y + bob + 7);
    ctx.stroke();
    text(ctx, KEY_GLYPHS[i], p.x - 6, p.y + bob - 4, { size: 11, colour: PALETTE.goldBright, align: 'center', weight: 'bold' });
  });
  for (const portal of maze.portals) {
    const p = cellToScreen(run, camera, portal.x, portal.y);
    for (let ring = 0; ring < 3; ring += 1) {
      const r = 7 + ring * 6 + Math.sin(now * 4 + ring) * 1.6;
      ctx.strokeStyle = `rgba(154, 123, 255, ${0.85 - ring * 0.24})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, now * (1.4 + ring * 0.5), now * (1.4 + ring * 0.5) + Math.PI * 1.45);
      ctx.stroke();
    }
    ctx.fillStyle = '#e6dcff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWisps(ctx, run, camera, now) {
  for (const wisp of run.wisps) {
    const p = cellToScreen(run, camera, wisp.px, wisp.py);
    if (p.x < VIEW.mazeX - 40 || p.y < VIEW.mazeY - 40 || p.x > VIEW.mazeX + VIEW.mazeW + 40 || p.y > VIEW.mazeY + VIEW.mazeH + 40) continue;
    const flicker = 0.8 + 0.2 * Math.sin(now * 9 + wisp.phase * 7);
    const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 34);
    glow.addColorStop(0, `rgba(255, 93, 115, ${0.65 * flicker})`);
    glow.addColorStop(1, 'rgba(255, 93, 115, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd7de';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 2, 9.5 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.danger;
    ctx.beginPath();
    ctx.moveTo(p.x - 8, p.y + 5);
    ctx.quadraticCurveTo(p.x - 3, p.y + 17 + Math.sin(now * 7 + wisp.phase) * 3, p.x, p.y + 7);
    ctx.quadraticCurveTo(p.x + 3, p.y + 18, p.x + 8, p.y + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3d0a18';
    ctx.beginPath();
    ctx.arc(p.x - 3.4, p.y - 3.5, 1.9, 0, Math.PI * 2);
    ctx.arc(p.x + 3.4, p.y - 3.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawKeeper(ctx, run, camera, now) {
  const { player } = run;
  const p = cellToScreen(run, camera, player.px, player.py);
  const walking = player.moving !== null;
  const bob = walking ? Math.abs(Math.sin(now * 11)) * 2.4 : Math.sin(now * 2.4) * 0.8;
  const blink = run.time < player.invulnerableUntil && Math.floor(now * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;

  const halo = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 74);
  halo.addColorStop(0, 'rgba(255, 214, 130, 0.5)');
  halo.addColorStop(0.55, 'rgba(255, 176, 66, 0.16)');
  halo.addColorStop(1, 'rgba(255, 176, 66, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 74, 0, Math.PI * 2);
  ctx.fill();

  // Cloak, hood, and the lantern held out toward the facing side.
  const lean = { up: [0, -2], down: [0, 2], left: [-2.5, 0], right: [2.5, 0] }[player.facing] ?? [0, 0];
  ctx.fillStyle = '#0e7c74';
  ctx.beginPath();
  ctx.moveTo(p.x + lean[0], p.y - 15 - bob);
  ctx.quadraticCurveTo(p.x + 13, p.y + 2 - bob, p.x + 10, p.y + 17);
  ctx.quadraticCurveTo(p.x, p.y + 21, p.x - 10, p.y + 17);
  ctx.quadraticCurveTo(p.x - 13, p.y + 2 - bob, p.x + lean[0], p.y - 15 - bob);
  ctx.fill();
  ctx.strokeStyle = 'rgba(64, 224, 208, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#ffe0b8';
  ctx.beginPath();
  ctx.arc(p.x + lean[0], p.y - 8 - bob, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14335c';
  ctx.beginPath();
  ctx.arc(p.x + lean[0] - 2.2, p.y - 8.5 - bob, 1.3, 0, Math.PI * 2);
  ctx.arc(p.x + lean[0] + 2.2, p.y - 8.5 - bob, 1.3, 0, Math.PI * 2);
  ctx.fill();

  const lanternSide = player.facing === 'left' ? -1 : 1;
  const lx = p.x + lanternSide * 15;
  const ly = p.y + 3 - bob + Math.sin(now * 3.2) * 1.6;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x + lanternSide * 7, p.y + 2 - bob);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  ctx.fillStyle = '#fff0bf';
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 16;
  roundRect(ctx, lx - 5, ly - 7, 10, 13, 3);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#8a5a12';
  ctx.lineWidth = 1.4;
  roundRect(ctx, lx - 5, ly - 7, 10, 13, 3);
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, run, camera) {
  for (const particle of run.particles) {
    const age = run.time - particle.born;
    const p = cellToScreen(run, camera, particle.x, particle.y);
    ctx.globalAlpha = Math.max(0, 1 - age / particle.life);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMazeView(ctx, run, now) {
  const camera = cameraFor(run);
  ctx.save();
  roundRect(ctx, VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH, 14);
  ctx.clip();
  ctx.fillStyle = '#0b1230';
  ctx.fillRect(VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH);
  drawFloorAndWalls(ctx, run, camera, now);
  drawTrailAndHint(ctx, run, camera, now);
  drawPickups(ctx, run, camera, now);
  drawGate(ctx, run, camera, now);
  drawWisps(ctx, run, camera, now);
  drawKeeper(ctx, run, camera, now);
  drawParticles(ctx, run, camera);

  // Lantern falloff: the maze stays readable, the edges sink into dark.
  const keeper = cellToScreen(run, camera, run.player.px, run.player.py);
  const shade = ctx.createRadialGradient(
    keeper.x, keeper.y, VIEW.cell * 3.4,
    keeper.x, keeper.y, VIEW.cell * 10.5,
  );
  shade.addColorStop(0, 'rgba(3, 5, 14, 0)');
  shade.addColorStop(1, 'rgba(3, 5, 14, 0.34)');
  ctx.fillStyle = shade;
  ctx.fillRect(VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH);
  if (run.time < run.flashUntil) {
    ctx.fillStyle = 'rgba(255, 93, 115, 0.22)';
    ctx.fillRect(VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 199, 95, 0.45)';
  ctx.lineWidth = 2;
  roundRect(ctx, VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH, 14);
  ctx.stroke();

  // Seed plaque: the maze you are in, named so it can be replayed.
  ctx.fillStyle = 'rgba(7, 11, 24, 0.78)';
  roundRect(ctx, VIEW.mazeX + 14, VIEW.mazeY + 14, 330, 34, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 199, 95, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, `${run.difficulty.label}  ·  seed ${run.seedText}`, VIEW.mazeX + 28, VIEW.mazeY + 32, {
    size: 15, colour: PALETTE.parchmentDim,
  });

  if (run.message && run.time < run.messageUntil && run.screen === 'playing') {
    ctx.fillStyle = 'rgba(7, 11, 24, 0.85)';
    const w = Math.max(320, run.message.length * 9.4 + 44);
    roundRect(ctx, VIEW.mazeX + (VIEW.mazeW - w) / 2, VIEW.mazeY + VIEW.mazeH - 62, w, 42, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 199, 95, 0.55)';
    ctx.stroke();
    text(ctx, run.message, VIEW.mazeX + VIEW.mazeW / 2, VIEW.mazeY + VIEW.mazeH - 40, {
      size: 19, colour: PALETTE.goldBright, align: 'center', weight: 'bold',
    });
  }
  return camera;
}

function drawMinimap(ctx, run, now) {
  const { maze } = run;
  const boxX = VIEW.panelX + 16;
  const boxY = 318;
  const boxW = VIEW.panelW - 32;
  const boxH = 196;
  ctx.fillStyle = '#0a1128';
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const scale = Math.min((boxW - 16) / maze.cols, (boxH - 16) / maze.rows);
  const originX = boxX + (boxW - maze.cols * scale) / 2;
  const originY = boxY + (boxH - maze.rows * scale) / 2;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!run.charted.has(`${x},${y}`)) continue;
      ctx.fillStyle = maze.grid[y][x] === 1 ? '#33457e' : '#cfe8d8';
      ctx.fillRect(originX + x * scale, originY + y * scale, Math.ceil(scale), Math.ceil(scale));
    }
  }
  const dot = (x, y, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(originX + (x + 0.5) * scale, originY + (y + 0.5) * scale, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const portal of maze.portals) {
    if (run.charted.has(`${portal.x},${portal.y}`)) dot(portal.x, portal.y, PALETTE.violet, 3.4);
  }
  maze.keys.forEach((sunKey) => {
    if (!sunKey.taken && run.charted.has(`${sunKey.x},${sunKey.y}`)) {
      dot(sunKey.x, sunKey.y, PALETTE.gold, 4);
    }
  });
  if (run.charted.has(`${maze.gate.x},${maze.gate.y}`) || run.keysHeld >= 3) {
    const pulse = 4.4 + Math.sin(now * 4) * 1.1;
    dot(maze.gate.x, maze.gate.y, run.keysHeld >= 3 ? PALETTE.goldBright : PALETTE.rose, pulse);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(originX + (maze.gate.x + 0.5) * scale, originY + (maze.gate.y + 0.5) * scale, pulse + 3.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  dot(run.player.x, run.player.y, '#ffffff', 4.6);
  dot(run.player.x, run.player.y, PALETTE.gold, 3);
}

function drawCompass(ctx, run, objectiveAngle, objectiveKind) {
  const cx = VIEW.panelX + VIEW.panelW - 52;
  const cy = 250;
  ctx.fillStyle = '#0a1128';
  ctx.beginPath();
  ctx.arc(cx, cy, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, 'N', cx, cy - 21, { size: 11, colour: PALETTE.parchmentDim, align: 'center', weight: 'bold' });
  if (objectiveAngle !== null) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(objectiveAngle);
    ctx.fillStyle = objectiveKind === 'gate' ? PALETTE.goldBright : PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.lineTo(-7, -6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  text(ctx, objectiveKind === 'gate' ? 'to gate' : 'to key', cx, cy + 36, {
    size: 12, colour: PALETTE.parchmentDim, align: 'center',
  });
}

function drawPanel(ctx, run, now, objective) {
  const x = VIEW.panelX;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, VIEW.mazeY, VIEW.panelW, VIEW.mazeH, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 199, 95, 0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();

  text(ctx, 'LANTERNDEEP', x + 20, 58, { size: 27, colour: PALETTE.goldBright, weight: 'bold', spacing: 3 });
  text(ctx, 'three keys · one gate · beat the dark', x + 20, 84, { size: 14.5, colour: PALETTE.parchmentDim });

  // The run, timed and counted, impossible to miss.
  ctx.fillStyle = '#0a1128';
  roundRect(ctx, x + 16, 102, 196, 76, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  text(ctx, 'TIME', x + 32, 122, { size: 13, colour: PALETTE.parchmentDim, weight: 'bold', spacing: 2 });
  text(ctx, formatClock(effectiveTime(run)), x + 32, 152, { size: 38, colour: '#ffffff', weight: 'bold' });
  if (run.penaltySeconds > 0) {
    text(ctx, `incl. +${Math.round(run.penaltySeconds)}s penalties`, x + 132, 122, { size: 12, colour: PALETTE.rose });
  }

  ctx.fillStyle = '#0a1128';
  roundRect(ctx, x + 224, 102, 112, 76, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  text(ctx, 'STEPS', x + 240, 122, { size: 13, colour: PALETTE.parchmentDim, weight: 'bold', spacing: 2 });
  text(ctx, String(run.steps), x + 240, 152, { size: 38, colour: '#ffffff', weight: 'bold' });

  // Keys, gems, charted share.
  for (let i = 0; i < 3; i += 1) {
    const kx = x + 38 + i * 56;
    ctx.fillStyle = i < run.keysHeld ? 'rgba(255, 199, 95, 0.22)' : '#0a1128';
    roundRect(ctx, kx - 24, 192, 48, 48, 10);
    ctx.fill();
    ctx.strokeStyle = i < run.keysHeld ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = i < run.keysHeld ? 2.2 : 1.2;
    ctx.stroke();
    text(ctx, KEY_GLYPHS[i], kx, 210, {
      size: 22, colour: i < run.keysHeld ? PALETTE.goldBright : '#55648f', align: 'center', weight: 'bold',
    });
    text(ctx, i < run.keysHeld ? 'held' : KEY_NAMES[i].split(' ')[0].toLowerCase(), kx, 230, {
      size: 11, colour: i < run.keysHeld ? PALETTE.gold : PALETTE.parchmentDim, align: 'center',
    });
  }
  text(ctx, `\u25c6 ${run.gemsHeld}/${run.maze.gems.length} gems`, x + 196, 206, { size: 19, colour: PALETTE.teal, weight: 'bold' });
  text(ctx, `charted ${Math.round(chartedFraction(run) * 100)}%`, x + 196, 232, { size: 16, colour: PALETTE.parchment });
  const best = readBestTime(run.difficulty.id);
  text(ctx, best ? `best ${formatClockShort(best)} · par ${formatClockShort(run.difficulty.parSeconds)}` : `par ${formatClockShort(run.difficulty.parSeconds)}`, x + 20, 262, {
    size: 15, colour: PALETTE.parchmentDim,
  });
  drawCompass(ctx, run, objective?.angle ?? null, objective?.kind ?? 'key');

  text(ctx, 'YOUR CHART — FILLS AS YOU GO', x + 16, 300, {
    size: 13.5, colour: PALETTE.parchmentDim, weight: 'bold', spacing: 1,
  });
  drawMinimap(ctx, run, now);

  const legend = [
    [PALETTE.gold, 'you / keys'],
    [PALETTE.rose, 'gate (locked)'],
    [PALETTE.teal, 'gem −1s'],
    [PALETTE.violet, 'portal'],
    [PALETTE.danger, 'wisp +5s'],
  ];
  legend.forEach(([colour, label], i) => {
    const lx = x + 20 + (i % 3) * 112;
    const ly = 534 + Math.floor(i / 3) * 26;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(lx + 5, ly, 5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, label, lx + 16, ly, { size: 13.5, colour: PALETTE.parchment });
  });

  for (const button of panelButtons()) drawButton(ctx, button, false);
}

export function drawButton(ctx, button, primary, hovered = false) {
  ctx.fillStyle = primary ? '#8a5a12' : (hovered ? '#1d2a5c' : '#141f45');
  roundRect(ctx, button.x, button.y, button.w, button.h, 10);
  ctx.fill();
  ctx.strokeStyle = primary ? PALETTE.goldBright : 'rgba(255, 199, 95, 0.5)';
  ctx.lineWidth = primary ? 2.4 : 1.4;
  ctx.stroke();
  text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + (button.blurb ? -9 : 0), {
    size: button.blurb ? 21 : 15.5,
    colour: primary ? '#fff6d8' : PALETTE.parchment,
    align: 'center',
    weight: 'bold',
  });
  if (button.blurb) {
    text(ctx, button.blurb, button.x + button.w / 2, button.y + button.h / 2 + 15, {
      size: 14, colour: PALETTE.parchmentDim, align: 'center',
    });
  }
}

function overlayShade(ctx, alpha = 0.55) {
  ctx.fillStyle = `rgba(5, 8, 18, ${alpha})`;
  roundRect(ctx, VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH, 14);
  ctx.fill();
}

function drawTitle(ctx, run, hoveredId) {
  overlayShade(ctx, 0.44);
  const cx = VIEW.mazeX + VIEW.mazeW / 2;
  text(ctx, '\u2726', cx, 108, { size: 34, colour: PALETTE.gold, align: 'center' });
  text(ctx, 'LANTERNDEEP', cx, 162, { size: 64, colour: PALETTE.goldBright, align: 'center', weight: 'bold', spacing: 6 });
  text(ctx, 'Carry the lantern. Gather the Sun, Moon and Star keys.', cx, 208, { size: 21, colour: PALETTE.parchment, align: 'center' });
  text(ctx, 'Chart the maze as you go — then slip out of the Dawn Gate.', cx, 238, { size: 21, colour: PALETTE.parchment, align: 'center' });
  text(ctx, 'Wisps steal 5 seconds. Gems give 1 back. The clock never stops.', cx, 272, { size: 17, colour: PALETTE.parchmentDim, align: 'center' });
  text(ctx, 'CHOOSE YOUR DEPTH', cx, 366, { size: 15, colour: PALETTE.parchmentDim, align: 'center', weight: 'bold', spacing: 3 });
  for (const button of titleButtons()) {
    const chosen = button.id === `difficulty:${run.difficulty.id}`;
    drawButton(ctx, button, chosen, hoveredId === button.id);
  }
  text(ctx, 'WASD / arrows to walk · click a corridor to pathfind · H hint · P pause', cx, 632, {
    size: 16, colour: PALETTE.parchmentDim, align: 'center',
  });
}

function drawHelp(ctx) {
  overlayShade(ctx, 0.66);
  const cx = VIEW.mazeX + VIEW.mazeW / 2;
  ctx.fillStyle = 'rgba(13, 20, 48, 0.96)';
  roundRect(ctx, cx - 330, 92, 660, 536, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'HOW TO PLAY', cx, 134, { size: 32, colour: PALETTE.goldBright, align: 'center', weight: 'bold', spacing: 3 });
  const lines = [
    ['Goal', 'Find the Sun, Moon and Star keys, then reach the Dawn Gate.'],
    ['Move', 'WASD or arrow keys. Click any corridor and you will walk there.'],
    ['Touch', 'Swipe, or use the on-screen pad on touch screens.'],
    ['Chart', 'Corridors you pass are inked onto your chart, top right.'],
    ['Compass', 'The needle points to the nearest key, then to the gate.'],
    ['Hint (H)', 'Shows the true route for a few seconds. Costs +3 seconds.'],
    ['Gems', 'Each teal gem refunds 1 second of penalties.'],
    ['Portals', 'Violet rings swap you between two wings of the maze.'],
    ['Wisps', 'Red wisps hunt the corridors. A touch costs +5 seconds.'],
    ['Score', 'Time, steps, gems and charted share decide your stars.'],
    ['Keys', 'N new maze · R restart · P pause · M sound · ? this page'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 182 + i * 40;
    text(ctx, head, cx - 292, y, { size: 18, colour: PALETTE.gold, weight: 'bold' });
    text(ctx, body, cx - 168, y, { size: 17.5, colour: PALETTE.parchment });
  });
  text(ctx, 'Press ? or Esc to return', cx, 600, { size: 16, colour: PALETTE.parchmentDim, align: 'center' });
}

function drawPaused(ctx) {
  overlayShade(ctx);
  const cx = VIEW.mazeX + VIEW.mazeW / 2;
  text(ctx, 'PAUSED', cx, 320, { size: 54, colour: PALETTE.goldBright, align: 'center', weight: 'bold', spacing: 6 });
  text(ctx, 'The lantern waits. The clock is stopped.', cx, 372, { size: 20, colour: PALETTE.parchment, align: 'center' });
  text(ctx, 'Press P or click Pause to keep walking', cx, 410, { size: 17, colour: PALETTE.parchmentDim, align: 'center' });
}

function drawWon(ctx, run, hoveredId) {
  overlayShade(ctx);
  const cx = VIEW.mazeX + VIEW.mazeW / 2;
  const score = scoreRun(run);
  text(ctx, '\u2600', cx, 104, { size: 40, colour: PALETTE.goldBright, align: 'center' });
  text(ctx, 'OUT INTO THE DAWN', cx, 152, { size: 46, colour: PALETTE.goldBright, align: 'center', weight: 'bold', spacing: 3 });
  text(ctx, score.title, cx, 192, { size: 22, colour: PALETTE.parchment, align: 'center' });
  for (let i = 0; i < 3; i += 1) {
    text(ctx, i < score.stars ? '\u2605' : '\u2606', cx + (i - 1) * 56, 238, {
      size: 44, colour: i < score.stars ? PALETTE.gold : '#55648f', align: 'center',
    });
  }
  const rows = [
    ['Time', formatClock(score.seconds)],
    ['Steps', `${run.steps}  (shortest route ${run.maze.solutionLength})`],
    ['Keys', `${run.keysHeld} / 3`],
    ['Gems', `${run.gemsHeld} / ${run.maze.gems.length}`],
    ['Charted', `${Math.round(chartedFraction(run) * 100)}% of the maze`],
    ['Hints / wisp hits', `${run.hintsUsed} / ${run.wispHits}`],
    ['Score', String(score.total)],
  ];
  rows.forEach(([head, value], i) => {
    const y = 292 + i * 34;
    text(ctx, head, cx - 210, y, { size: 19, colour: PALETTE.parchmentDim });
    text(ctx, value, cx + 210, y, { size: 19, colour: '#ffffff', align: 'right', weight: 'bold' });
  });
  for (const button of wonButtons()) drawButton(ctx, button, button.id === 'next', hoveredId === button.id);
}

export function renderGame(ctx, run, now, objective, hoveredId = null) {
  const bg = ctx.createLinearGradient(0, 0, VIEW.width, VIEW.height);
  bg.addColorStop(0, '#0c1430');
  bg.addColorStop(0.55, '#080d20');
  bg.addColorStop(1, '#05070f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const camera = drawMazeView(ctx, run, now);
  drawPanel(ctx, run, now, objective);
  if (run.screen === 'title') drawTitle(ctx, run, hoveredId);
  if (run.screen === 'help') drawHelp(ctx);
  if (run.screen === 'paused') drawPaused(ctx);
  if (run.screen === 'won') drawWon(ctx, run, hoveredId);
  return camera;
}
