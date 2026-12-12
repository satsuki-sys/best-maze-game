// Lanterndeep: carry your lantern through a crystal maze, gather the
// Sun, Moon and Star keys, chart the corridors as you pass, dodge the
// wisps, and slip out of the Dawn Gate. Every run is timed and counted.
//
// This module owns the live game: smooth grid movement with a queued
// turn, click-to-pathfind, wisp hunting, hints, penalties, screens,
// and the requestAnimationFrame loop that ties state to rendering.

import { RULES, KEY_NAMES, difficultyById } from './config.js';
import { randomSeedText } from './random.js';
import { dirByName, findPath, isOpen, nearestObjective } from './maze.js';
import {
  createRun, arriveAtCell, say, burst, stepParticles, recordBestTime,
} from './state.js';
import { LanternAudio } from './audio.js';
import { renderGame } from './render.js';
import { attachInput } from './input.js';
import { stageShot, shotFromLocation } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
document.getElementById('fallback')?.remove();

class LanterndeepGame {
  constructor() {
    this.audio = new LanternAudio();
    this.camera = null;
    this.hoveredId = null;
    this.heldDirs = [];
    this.lastFrame = performance.now();
    this.staged = shotFromLocation();
    if (this.staged) {
      this.run = createRun(this.staged.difficulty, this.staged.seed);
      stageShot(this.run, this.staged.shot);
    } else {
      this.run = createRun('keeper', randomSeedText());
    }
    attachInput(canvas, this);
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---- run lifecycle -------------------------------------------------

  startRun(difficultyId, seedText) {
    this.run = createRun(difficultyId, seedText);
    this.run.screen = 'playing';
    this.heldDirs = [];
    say(this.run, 'Find the Sun, Moon and Star keys', 3.2);
  }

  newMaze() {
    this.audio.wake();
    this.audio.click();
    this.startRun(this.run.difficulty.id, randomSeedText());
  }

  restartMaze() {
    this.audio.wake();
    this.audio.click();
    this.startRun(this.run.difficulty.id, this.run.seedText);
  }

  chooseDifficulty(difficultyId) {
    this.audio.wake();
    this.audio.click();
    if (this.run.screen === 'title') {
      const seed = this.run.seedText;
      this.run = createRun(difficultyId, seed);
      this.run.screen = 'title';
      // Preview the chosen depth behind the title, partly charted.
      stageShot(this.run, 'cover');
      return;
    }
    this.startRun(difficultyId, randomSeedText());
  }

  nextDeeperMaze() {
    const order = ['novice', 'keeper', 'deep'];
    const index = order.indexOf(this.run.difficulty.id);
    const next = order[Math.min(order.length - 1, index + 1)];
    this.startRun(next, randomSeedText());
  }

  confirm() {
    this.audio.wake();
    if (this.run.screen === 'title') this.startRun(this.run.difficulty.id, this.run.seedText);
    else if (this.run.screen === 'won') this.nextDeeperMaze();
    else if (this.run.screen === 'paused' || this.run.screen === 'help') this.togglePauseOrHelp();
  }

  pressButton(id) {
    this.audio.wake();
    if (id.startsWith('difficulty:')) {
      const difficultyId = id.slice('difficulty:'.length);
      if (this.run.screen === 'title' && difficultyId === this.run.difficulty.id) {
        this.audio.click();
        this.startRun(difficultyId, this.run.seedText);
      } else {
        this.chooseDifficulty(difficultyId);
      }
      return;
    }
    if (id === 'new') this.newMaze();
    else if (id === 'restart') this.restartMaze();
    else if (id === 'hint') this.useHint();
    else if (id === 'pause') this.togglePauseOrHelp();
    else if (id === 'sound') this.toggleSound();
    else if (id === 'help') this.toggleHelp();
    else if (id === 'next') this.nextDeeperMaze();
  }

  togglePauseOrHelp() {
    if (this.run.screen === 'playing') {
      this.run.screen = 'paused';
      this.audio.click();
    } else if (this.run.screen === 'paused' || this.run.screen === 'help') {
      this.run.screen = 'playing';
      this.audio.click();
    }
  }

  toggleHelp() {
    if (this.run.screen === 'playing' || this.run.screen === 'title') {
      this.helpReturn = this.run.screen;
      this.run.screen = 'help';
      this.audio.click();
    } else if (this.run.screen === 'help') {
      this.run.screen = this.helpReturn ?? 'playing';
      this.audio.click();
    }
  }

  toggleSound() {
    this.audio.wake();
    const muted = this.audio.toggleMute();
    if (this.run.screen === 'playing') say(this.run, muted ? 'Sound off' : 'Sound on', 1.4);
  }

  // ---- movement ------------------------------------------------------

  pressDirection(dir) {
    this.audio.wake();
    if (this.run.screen === 'title') {
      this.startRun(this.run.difficulty.id, this.run.seedText);
    }
    if (this.run.screen !== 'playing') return;
    this.heldDirs = [dir, ...this.heldDirs.filter((d) => d !== dir)];
    this.run.player.path = [];
    this.run.player.queued = dir;
    this.tryStep(dir);
  }

  releaseDirection(dir, stillHeld) {
    this.heldDirs = stillHeld;
    if (this.run.player.queued === dir) {
      this.run.player.queued = stillHeld[0] ?? null;
    }
  }

  swipeDirection(dir) {
    this.pressDirection(dir);
    window.setTimeout(() => this.releaseDirection(dir, []), 260);
  }

  clickCell(x, y) {
    this.audio.wake();
    if (this.run.screen === 'title') {
      this.startRun(this.run.difficulty.id, this.run.seedText);
      return;
    }
    if (this.run.screen !== 'playing') return;
    const { player, maze } = this.run;
    if (!isOpen(maze, x, y)) {
      this.audio.bump();
      return;
    }
    const path = findPath(maze, { x: player.x, y: player.y }, { x, y });
    if (path && path.length > 1) {
      player.path = path.slice(1);
      player.queued = null;
      this.heldDirs = [];
      this.audio.click();
    }
  }

  tryStep(dirName) {
    const { player, maze } = this.run;
    if (player.moving) return false;
    const dir = dirByName(dirName);
    if (!dir) return false;
    player.facing = dirName;
    const nx = player.x + dir.dx;
    const ny = player.y + dir.dy;
    if (!isOpen(maze, nx, ny)) {
      this.audio.bump();
      return false;
    }
    player.moving = { fromX: player.x, fromY: player.y, toX: nx, toY: ny, t: 0 };
    return true;
  }

  stepTowardNextPathCell() {
    const { player } = this.run;
    const next = player.path[0];
    if (!next) return;
    const dx = next.x - player.x;
    const dy = next.y - player.y;
    const dirName = dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up';
    if (this.tryStep(dirName)) player.path.shift();
    else player.path = [];
  }

  updatePlayer(dt) {
    const { player } = this.run;
    if (!player.moving) {
      if (player.path.length > 0) this.stepTowardNextPathCell();
      else if (player.queued) this.tryStep(player.queued);
      else if (this.heldDirs.length > 0) this.tryStep(this.heldDirs[0]);
      if (!player.moving) return;
    }
    const move = player.moving;
    move.t += dt * RULES.playerCellsPerSecond;
    if (move.t >= 1) {
      player.x = move.toX;
      player.y = move.toY;
      player.px = move.toX;
      player.py = move.toY;
      player.moving = null;
      this.audio.step();
      const events = [];
      arriveAtCell(this.run, player.x, player.y, events);
      this.handleEvents(events);
      // Chain straight into the next step so holding a key glides.
      if (this.run.screen === 'playing') {
        if (player.path.length > 0) this.stepTowardNextPathCell();
        else if (player.queued) this.tryStep(player.queued);
        else if (this.heldDirs.length > 0) this.tryStep(this.heldDirs[0]);
      }
    } else {
      player.px = move.fromX + (move.toX - move.fromX) * move.t;
      player.py = move.fromY + (move.toY - move.fromY) * move.t;
    }
  }

  handleEvents(events) {
    for (const event of events) {
      if (event.type === 'key') {
        this.audio.key();
        say(this.run, `${KEY_NAMES[event.index]} held — ${event.keysHeld} of 3 keys`, 2.8);
      } else if (event.type === 'gate-open') {
        this.audio.gateOpen();
        say(this.run, 'All three keys — the Dawn Gate stands open!', 3.6);
      } else if (event.type === 'gem') {
        this.audio.gem();
      } else if (event.type === 'portal') {
        this.audio.portal();
        say(this.run, 'The portal folds the maze around you', 2.2);
      } else if (event.type === 'gate-locked') {
        this.audio.locked();
        say(this.run, `The gate needs ${event.missing} more key${event.missing === 1 ? '' : 's'}`, 2.6);
      } else if (event.type === 'won') {
        this.audio.win();
        recordBestTime(this.run);
      }
    }
  }

  // ---- wisps ----------------------------------------------------------

  updateWisps(dt) {
    const { maze, player } = this.run;
    for (const wisp of this.run.wisps) {
      if (this.run.time >= wisp.repathAt || wisp.path.length === 0) {
        wisp.repathAt = this.run.time + 2.4 + Math.random() * 1.6;
        // Hunt the keeper's neighbourhood, not the exact cell, so a
        // quick turn can shake a wisp off.
        const jitterX = Math.max(1, Math.min(maze.cols - 2, player.x + Math.round((Math.random() - 0.5) * 6)));
        const jitterY = Math.max(1, Math.min(maze.rows - 2, player.y + Math.round((Math.random() - 0.5) * 6)));
        const target = isOpen(maze, jitterX, jitterY)
          ? { x: jitterX, y: jitterY }
          : { x: player.x, y: player.y };
        const path = findPath(maze, { x: wisp.x, y: wisp.y }, target);
        wisp.path = path ? path.slice(1) : [];
      }
      const next = wisp.path[0];
      if (next) {
        const dx = next.x - wisp.px;
        const dy = next.y - wisp.py;
        const distance = Math.hypot(dx, dy);
        const travel = RULES.wispCellsPerSecond * dt;
        if (distance <= travel) {
          wisp.px = next.x;
          wisp.py = next.y;
          wisp.x = next.x;
          wisp.y = next.y;
          wisp.path.shift();
        } else {
          wisp.px += (dx / distance) * travel;
          wisp.py += (dy / distance) * travel;
        }
      }
      const touching = Math.hypot(wisp.px - player.px, wisp.py - player.py) < 0.55;
      if (touching && this.run.time >= player.invulnerableUntil && this.run.screen === 'playing') {
        this.run.penaltySeconds += RULES.wispPenaltySeconds;
        this.run.wispHits += 1;
        this.run.flashUntil = this.run.time + 0.35;
        player.invulnerableUntil = this.run.time + 2.2;
        burst(this.run, player.x, player.y, '#ff5d73', 24, 2.6);
        this.audio.wispHit();
        say(this.run, `A wisp dims your lantern — +${RULES.wispPenaltySeconds} seconds`, 2.8);
        // The wisp spends itself and reforms far away.
        const spawns = maze.wispSpawns;
        const spawn = spawns[Math.floor(Math.random() * spawns.length)];
        wisp.x = spawn.x;
        wisp.y = spawn.y;
        wisp.px = spawn.x;
        wisp.py = spawn.y;
        wisp.path = [];
        wisp.repathAt = this.run.time + 1.5;
      }
    }
  }

  // ---- hint -----------------------------------------------------------

  useHint() {
    this.audio.wake();
    if (this.run.screen !== 'playing') return;
    const { player, maze } = this.run;
    const objective = nearestObjective(maze, { x: player.x, y: player.y }, this.run.keysHeld);
    if (!objective.path) return;
    this.run.hintPath = objective.path;
    this.run.hintUntil = this.run.time + RULES.hintSecondsShown;
    this.run.hintsUsed += 1;
    this.run.penaltySeconds += RULES.hintPenaltySeconds;
    this.audio.hint();
    say(
      this.run,
      objective.target.kind === 'gate'
        ? 'The hint thread runs to the Dawn Gate'
        : 'The hint thread runs to the nearest key',
      2.6,
    );
  }

  objectiveCompass() {
    const { player, maze } = this.run;
    const objective = nearestObjective(maze, { x: player.x, y: player.y }, this.run.keysHeld);
    if (!objective.target) return null;
    const angle = Math.atan2(objective.target.y - player.py, objective.target.x - player.px);
    return { angle, kind: objective.target.kind };
  }

  // ---- frame ----------------------------------------------------------

  frame(nowMs) {
    const dt = Math.min(0.05, (nowMs - this.lastFrame) / 1000);
    this.lastFrame = nowMs;
    const now = nowMs / 1000;
    if (this.run.screen === 'playing' && !this.staged) {
      this.run.time += dt;
      this.updatePlayer(dt);
      this.updateWisps(dt);
      stepParticles(this.run, dt);
    } else if (this.run.screen === 'won' && !this.staged) {
      this.run.time += dt;
      stepParticles(this.run, dt);
    }
    this.camera = renderGame(ctx, this.run, this.staged ? 12.5 : now, this.objectiveCompass(), this.hoveredId);
    if (this.staged) {
      document.title = `Lanterndeep shot ${this.staged.shot} ready`;
      window.__lanterndeepShotReady = true;
    }
    requestAnimationFrame((t) => this.frame(t));
  }
}

export const game = new LanterndeepGame();
window.__lanterndeep = game;
export { difficultyById };
