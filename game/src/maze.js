// Maze generation and route-finding for Lanterndeep.
//
// The maze is a grid of cells; 1 is crystal wall, 0 is open corridor.
// A recursive-backtracker carves a perfect maze, then a few walls are
// knocked through ("braiding") so wrong turns loop back instead of
// always dead-ending. Keys, gems, portals, wisps and the Dawn Gate are
// placed by corridor distance from the start, so the gate is far, the
// keys sit in far corners of different regions, and nothing important
// spawns on top of the player.

import { makeRng } from './random.js';

export const DIRS = [
  { name: 'up', dx: 0, dy: -1 },
  { name: 'right', dx: 1, dy: 0 },
  { name: 'down', dx: 0, dy: 1 },
  { name: 'left', dx: -1, dy: 0 },
];

export function dirByName(name) {
  return DIRS.find((d) => d.name === name) ?? null;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function isOpen(maze, x, y) {
  return inBounds(maze, x, y) && maze.grid[y][x] === 0;
}

function carvePerfectMaze(cols, rows, rng) {
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(1));
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = 0;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = current.x + dir.dx * 2;
      const ny = current.y + dir.dy * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === 1) {
        options.push({ dir, nx, ny });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const chosen = rng.pick(options);
    grid[current.y + chosen.dir.dy][current.x + chosen.dir.dx] = 0;
    grid[chosen.ny][chosen.nx] = 0;
    stack.push({ x: chosen.nx, y: chosen.ny });
  }
  return grid;
}

function braidLoops(grid, cols, rows, loops, rng) {
  let opened = 0;
  let guard = loops * 40;
  while (opened < loops && guard > 0) {
    guard -= 1;
    const x = rng.int(1, cols - 2);
    const y = rng.int(1, rows - 2);
    if (grid[y][x] !== 1) continue;
    const horizontal = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
    const vertical = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
    if (horizontal !== vertical) {
      grid[y][x] = 0;
      opened += 1;
    }
  }
}

export function corridorDistances(maze, from) {
  const dist = Array.from({ length: maze.rows }, () => new Array(maze.cols).fill(-1));
  const queue = [from];
  dist[from.y][from.x] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (isOpen(maze, nx, ny) && dist[ny][nx] === -1) {
        dist[ny][nx] = dist[cell.y][cell.x] + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

export function findPath(maze, from, to) {
  if (!isOpen(maze, to.x, to.y)) return null;
  const prev = new Map();
  const key = (x, y) => y * maze.cols + x;
  const queue = [from];
  prev.set(key(from.x, from.y), null);
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) break;
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (isOpen(maze, nx, ny) && !prev.has(key(nx, ny))) {
        prev.set(key(nx, ny), cell);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  if (!prev.has(key(to.x, to.y))) return null;
  const path = [];
  let cursor = { x: to.x, y: to.y };
  while (cursor) {
    path.push(cursor);
    cursor = prev.get(key(cursor.x, cursor.y));
  }
  return path.reverse();
}

function openCellsByDistance(maze, dist) {
  const cells = [];
  for (let y = 1; y < maze.rows - 1; y += 1) {
    for (let x = 1; x < maze.cols - 1; x += 1) {
      if (maze.grid[y][x] === 0 && dist[y][x] > 0) {
        cells.push({ x, y, dist: dist[y][x] });
      }
    }
  }
  return cells.sort((a, b) => b.dist - a.dist);
}

function deadEnds(maze) {
  const ends = [];
  for (let y = 1; y < maze.rows - 1; y += 1) {
    for (let x = 1; x < maze.cols - 1; x += 1) {
      if (maze.grid[y][x] !== 0) continue;
      const open = DIRS.filter((d) => isOpen(maze, x + d.dx, y + d.dy)).length;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}

export function generateMaze(difficulty, seedText) {
  const rng = makeRng(`${seedText}:${difficulty.id}`);
  const { cols, rows } = difficulty;
  const grid = carvePerfectMaze(cols, rows, rng);
  braidLoops(grid, cols, rows, difficulty.loops, rng);

  const maze = { cols, rows, grid, seedText, difficultyId: difficulty.id };
  const start = { x: 1, y: 1 };
  const dist = corridorDistances(maze, start);
  const ranked = openCellsByDistance(maze, dist);
  const farthest = ranked[0].dist;

  // The Dawn Gate: the single farthest corridor cell from the start.
  const gate = { x: ranked[0].x, y: ranked[0].y };

  const taken = new Set([`${start.x},${start.y}`, `${gate.x},${gate.y}`]);
  const claim = (cell) => taken.add(`${cell.x},${cell.y}`);
  const free = (cell) => !taken.has(`${cell.x},${cell.y}`);

  // Three keys in far, mutually distant regions: greedily maximise the
  // smallest distance to the start, the gate, and keys already placed.
  const keys = [];
  const keyCandidates = ranked.filter((c) => c.dist > farthest * 0.38 && free(c));
  while (keys.length < 3 && keyCandidates.length > 0) {
    let best = null;
    let bestScore = -1;
    for (const candidate of keyCandidates) {
      if (!free(candidate)) continue;
      const anchors = [start, gate, ...keys];
      const nearest = Math.min(
        ...anchors.map((a) => Math.abs(a.x - candidate.x) + Math.abs(a.y - candidate.y)),
      );
      const score = nearest * 2 + candidate.dist * 0.35 + rng.next() * 4;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (!best) break;
    keys.push({ x: best.x, y: best.y, taken: false });
    claim(best);
  }

  // Gems reward dead ends first, then scattered mid-distance corridors.
  const gems = [];
  const gemSpots = rng.shuffle(deadEnds(maze).filter(free));
  for (const spot of gemSpots) {
    if (gems.length >= Math.ceil(difficulty.gems * 0.55)) break;
    if (dist[spot.y][spot.x] < 4) continue;
    gems.push({ x: spot.x, y: spot.y, taken: false });
    claim(spot);
  }
  const scattered = rng.shuffle(ranked.filter((c) => c.dist >= 5 && free(c)));
  for (const spot of scattered) {
    if (gems.length >= difficulty.gems) break;
    if (gems.some((g) => Math.abs(g.x - spot.x) + Math.abs(g.y - spot.y) < 3)) continue;
    gems.push({ x: spot.x, y: spot.y, taken: false });
    claim(spot);
  }

  // One portal pair linking two distant wings of the maze.
  const portalCandidates = ranked.filter((c) => c.dist > farthest * 0.45 && free(c));
  let portals = [];
  if (portalCandidates.length >= 2) {
    const a = portalCandidates[rng.int(0, Math.min(6, portalCandidates.length - 1))];
    const b = portalCandidates
      .filter((c) => Math.abs(c.x - a.x) + Math.abs(c.y - a.y) > (cols + rows) / 3)
      .sort((p, q) => q.dist - p.dist)[0];
    if (b) {
      portals = [
        { x: a.x, y: a.y, pair: 1 },
        { x: b.x, y: b.y, pair: 0 },
      ];
      portals.forEach(claim);
    }
  }

  // Wisps start far from the player so the opening seconds are safe.
  const wispSpawns = [];
  const wispCandidates = rng.shuffle(ranked.filter((c) => c.dist > farthest * 0.5 && free(c)));
  for (const spot of wispCandidates) {
    if (wispSpawns.length >= difficulty.wisps) break;
    if (wispSpawns.some((w) => Math.abs(w.x - spot.x) + Math.abs(w.y - spot.y) < 6)) continue;
    wispSpawns.push({ x: spot.x, y: spot.y });
    claim(spot);
  }

  const solution = findPath(maze, start, gate) ?? [];
  return {
    ...maze,
    start,
    gate,
    keys,
    gems,
    portals,
    wispSpawns,
    solutionLength: Math.max(0, solution.length - 1),
    farthest,
  };
}

export function nearestObjective(maze, from, keysHeld) {
  const targets = maze.keys
    .filter((k) => !k.taken)
    .map((k) => ({ x: k.x, y: k.y, kind: 'key' }));
  if (keysHeld >= 3 || targets.length === 0) {
    targets.push({ x: maze.gate.x, y: maze.gate.y, kind: 'gate' });
  }
  let best = null;
  let bestPath = null;
  for (const target of targets) {
    const path = findPath(maze, from, target);
    if (path && (!bestPath || path.length < bestPath.length)) {
      best = target;
      bestPath = path;
    }
  }
  return { target: best, path: bestPath };
}
