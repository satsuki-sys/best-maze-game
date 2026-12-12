// Deterministic screenshot staging (?shot=cover|play|gate|won&seed=...).
//
// Each scene drives the real game state along real routes through the
// maze — walking the solution, collecting what lies on it, charting the
// corridors passed — so the screenshots are honest renders of play at
// four moments: the title over a half-charted maze, mid-run with a hint
// lit, arriving at the Dawn Gate with all three keys, and the dawn
// results screen. Nothing here runs during normal play.

import { findPath, nearestObjective } from './maze.js';
import { arriveAtCell, chartAround } from './state.js';

function walkRoute(run, route, collect) {
  const events = [];
  for (const cell of route) {
    run.player.x = cell.x;
    run.player.y = cell.y;
    run.player.px = cell.x;
    run.player.py = cell.y;
    if (collect) arriveAtCell(run, cell.x, cell.y, events);
    else chartAround(run, cell.x, cell.y);
    if (run.screen === 'won') break;
  }
  return events;
}

function routeThroughObjectives(run, stops) {
  let cursor = { x: run.player.x, y: run.player.y };
  const full = [];
  for (const stop of stops) {
    const leg = findPath(run.maze, cursor, stop) ?? [];
    full.push(...leg.slice(full.length ? 1 : 0));
    cursor = stop;
  }
  return full;
}

export function stageShot(run, shot) {
  const { maze } = run;
  run.screen = 'playing';
  const keyStops = maze.keys.map((k) => ({ x: k.x, y: k.y }));

  if (shot === 'cover') {
    // Title over a maze already partly charted, keeper mid-corridor.
    const route = routeThroughObjectives(run, [keyStops[0], maze.gate]);
    walkRoute(run, route.slice(0, Math.floor(route.length * 0.42)), true);
    run.time = 74.4;
    run.screen = 'title';
    return run;
  }

  if (shot === 'play') {
    // Mid-run: one key held, gems gathered, hint route glowing.
    const route = routeThroughObjectives(run, [keyStops[0], keyStops[1]]);
    walkRoute(run, route.slice(0, Math.floor(route.length * 0.78)), true);
    run.time = 132.7;
    run.penaltySeconds = 5;
    run.hintsUsed = 1;
    const objective = nearestObjective(maze, { x: run.player.x, y: run.player.y }, run.keysHeld);
    run.hintPath = objective.path;
    run.hintUntil = run.time + 99;
    run.message = 'The hint thread glows — follow the teal dots';
    run.messageUntil = run.time + 99;
    // Bring a wisp into view so the danger reads in the frame.
    const near = route[Math.max(0, route.length - 14)] ?? maze.gate;
    if (run.wisps[0]) {
      run.wisps[0].x = near.x;
      run.wisps[0].y = near.y;
      run.wisps[0].px = near.x;
      run.wisps[0].py = near.y;
    }
    return run;
  }

  if (shot === 'gate') {
    // All three keys gathered, standing a few steps from the open gate.
    const route = routeThroughObjectives(run, [...keyStops, maze.gate]);
    walkRoute(run, route.slice(0, Math.max(1, route.length - 5)), true);
    run.time = 238.2;
    run.message = 'All three keys — the Dawn Gate stands open!';
    run.messageUntil = run.time + 99;
    return run;
  }

  if (shot === 'won') {
    const route = routeThroughObjectives(run, [...keyStops, maze.gate]);
    walkRoute(run, route, true);
    run.time = 254.6;
    run.penaltySeconds = 2;
    run.hintsUsed = 1;
    run.wispHits = 1;
    run.screen = 'won';
    run.finishedAt = run.time + run.penaltySeconds;
    return run;
  }

  return run;
}

export function shotFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  return {
    shot,
    seed: params.get('seed') || 'ember-tide-421',
    difficulty: params.get('difficulty') || 'keeper',
  };
}
