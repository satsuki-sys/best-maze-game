// Run state for Lanterndeep: the clock, the step counter, the charted
// map, scoring, and everything that changes while a run is live.

import { RULES, difficultyById } from './config.js';
import { generateMaze, isOpen, DIRS } from './maze.js';

export function createRun(difficultyId, seedText) {
  const difficulty = difficultyById(difficultyId);
  const maze = generateMaze(difficulty, seedText);
  const run = {
    difficulty,
    seedText,
    maze,
    screen: 'title', // title | playing | paused | help | won
    time: 0,
    penaltySeconds: 0,
    steps: 0,
    revisits: 0,
    keysHeld: 0,
    gemsHeld: 0,
    hintsUsed: 0,
    wispHits: 0,
    portalsUsed: 0,
    player: {
      x: maze.start.x,
      y: maze.start.y,
      px: maze.start.x,
      py: maze.start.y,
      facing: 'right',
      moving: null,
      queued: null,
      path: [],
      invulnerableUntil: 0,
      portalReadyAt: 0,
    },
    wisps: maze.wispSpawns.map((spawn, i) => ({
      x: spawn.x,
      y: spawn.y,
      px: spawn.x,
      py: spawn.y,
      path: [],
      repathAt: i * 0.7,
      phase: i * 1.37,
    })),
    charted: new Set(),
    visited: new Set([`${maze.start.x},${maze.start.y}`]),
    trail: [{ x: maze.start.x, y: maze.start.y }],
    hintPath: null,
    hintUntil: 0,
    message: '',
    messageUntil: 0,
    flashUntil: 0,
    particles: [],
    startedAt: null,
    finishedAt: null,
    gateOpenAnnounced: false,
  };
  chartAround(run, maze.start.x, maze.start.y);
  return run;
}

export function chartAround(run, cx, cy) {
  const radius = RULES.chartRadiusCells;
  for (let y = cy - radius; y <= cy + radius; y += 1) {
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) continue;
      if (Math.abs(x - cx) + Math.abs(y - cy) <= radius + 1) {
        run.charted.add(`${x},${y}`);
      }
    }
  }
}

export function chartedFraction(run) {
  const total = run.maze.cols * run.maze.rows;
  return Math.min(1, run.charted.size / total);
}

export function effectiveTime(run) {
  return run.time + run.penaltySeconds;
}

export function say(run, message, seconds = 2.6) {
  run.message = message;
  run.messageUntil = run.time + seconds;
}

export function burst(run, x, y, colour, count = 16, speed = 2.2) {
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    run.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed * (0.4 + Math.random() * 0.8),
      vy: Math.sin(angle) * speed * (0.4 + Math.random() * 0.8),
      born: run.time,
      life: 0.55 + Math.random() * 0.5,
      colour,
      size: 2 + Math.random() * 3,
    });
  }
}

export function stepParticles(run, dt) {
  run.particles = run.particles.filter((p) => run.time - p.born < p.life);
  for (const p of run.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
  }
}

export function arriveAtCell(run, x, y, events) {
  const { maze } = run;
  run.steps += 1;
  const key = `${x},${y}`;
  if (run.visited.has(key)) run.revisits += 1;
  run.visited.add(key);
  run.trail.push({ x, y });
  if (run.trail.length > 900) run.trail.splice(0, run.trail.length - 900);
  chartAround(run, x, y);

  for (const [index, sunKey] of maze.keys.entries()) {
    if (!sunKey.taken && sunKey.x === x && sunKey.y === y) {
      sunKey.taken = true;
      run.keysHeld += 1;
      burst(run, x, y, '#ffc75f', 26, 2.8);
      events.push({ type: 'key', index, keysHeld: run.keysHeld });
      if (run.keysHeld >= RULES.sunKeysNeeded && !run.gateOpenAnnounced) {
        run.gateOpenAnnounced = true;
        events.push({ type: 'gate-open' });
      }
    }
  }

  for (const gem of maze.gems) {
    if (!gem.taken && gem.x === x && gem.y === y) {
      gem.taken = true;
      run.gemsHeld += 1;
      run.penaltySeconds = Math.max(0, run.penaltySeconds - RULES.gemSecondsBack);
      burst(run, x, y, '#40e0d0', 12, 1.8);
      events.push({ type: 'gem', gemsHeld: run.gemsHeld });
    }
  }

  const portal = maze.portals.find((p) => p.x === x && p.y === y);
  if (portal && run.time >= run.player.portalReadyAt) {
    const other = maze.portals[portal.pair];
    run.player.x = other.x;
    run.player.y = other.y;
    run.player.px = other.x;
    run.player.py = other.y;
    run.player.path = [];
    run.player.portalReadyAt = run.time + RULES.portalCooldownSeconds;
    run.portalsUsed += 1;
    chartAround(run, other.x, other.y);
    burst(run, other.x, other.y, '#9a7bff', 22, 2.4);
    events.push({ type: 'portal' });
  }

  if (x === maze.gate.x && y === maze.gate.y) {
    if (run.keysHeld >= RULES.sunKeysNeeded) {
      run.screen = 'won';
      run.finishedAt = effectiveTime(run);
      burst(run, x, y, '#ffe3a1', 60, 3.6);
      events.push({ type: 'won' });
    } else {
      events.push({ type: 'gate-locked', missing: RULES.sunKeysNeeded - run.keysHeld });
    }
  }
}

export function openNeighbours(maze, x, y) {
  return DIRS.filter((d) => isOpen(maze, x + d.dx, y + d.dy));
}

export function scoreRun(run) {
  const seconds = effectiveTime(run);
  const par = run.difficulty.parSeconds;
  const gemBonus = run.gemsHeld * 40;
  const chartBonus = Math.round(chartedFraction(run) * 300);
  const timeScore = Math.max(0, Math.round(1200 * (par / Math.max(20, seconds))));
  const stepScore = Math.max(
    0,
    Math.round(600 * (run.maze.solutionLength / Math.max(1, run.steps))),
  );
  const total = timeScore + stepScore + gemBonus + chartBonus;
  let stars = 1;
  if (seconds <= par && run.steps <= run.maze.solutionLength * 2.6) stars = 2;
  if (seconds <= par * 0.72 && run.steps <= run.maze.solutionLength * 1.9) stars = 3;
  if (seconds <= par * 0.52 && run.wispHits === 0 && run.hintsUsed === 0) stars = 3;
  const titles = {
    1: 'Out by lantern-light',
    2: 'A keeper\u2019s pace',
    3: 'Dawn-chaser',
  };
  return {
    seconds,
    total,
    stars,
    title: titles[stars],
    timeScore,
    stepScore,
    gemBonus,
    chartBonus,
  };
}

export function bestTimeKey(difficultyId) {
  return `lanterndeep-best-${difficultyId}`;
}

export function readBestTime(difficultyId) {
  try {
    const raw = localStorage.getItem(bestTimeKey(difficultyId));
    const value = raw === null ? null : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function recordBestTime(run) {
  const seconds = effectiveTime(run);
  const previous = readBestTime(run.difficulty.id);
  if (previous === null || seconds < previous) {
    try {
      localStorage.setItem(bestTimeKey(run.difficulty.id), String(seconds));
    } catch {
      // Private browsing can refuse storage; the run still counts.
    }
    return { best: seconds, improved: true };
  }
  return { best: previous, improved: false };
}
