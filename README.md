# Lanterndeep

[![Make the best maze game](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Rank](https://make.fun/badge/best-maze-game-20261212-1200/satsuki-sys/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Reward](https://make.fun/badge/best-maze-game-20261212-1200/satsuki-sys/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Carry your lantern through a crystal maze. Gather the Sun, Moon and Star
keys, chart the corridors onto your map as you pass them, dodge the red
wisps that steal five seconds at a touch, and slip out of the Dawn Gate.
Every run is timed and step-counted, and every maze carries its seed on
screen so a good one can be replayed.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no network requests, no libraries — vanilla canvas and
WebAudio, with every sound synthesised live.

- **Move:** WASD or arrow keys (hold to glide, tap to queue a turn),
  click any corridor to pathfind there, swipe or use the pad on touch.
- **Goal:** three keys unlock the Dawn Gate, marked on your chart once
  you have seen it — or the moment the third key is yours.
- **Chart:** the map in the panel inks in every corridor you explore,
  with keys, portals and the gate marked as you find them.
- **Compass:** the needle points to the nearest key, then to the gate.
- **Hint (H):** lights the true route for a few seconds, for +3 seconds.
- **Gems** refund a second of penalties; **violet portals** fold you
  between two wings of the maze; **wisps** hunt and cost +5 seconds.
- **Depths:** Novice Drift (21×15), Keeper's Run (31×21), The Deep
  Below (41×27) — more wisps, longer routes, tighter par times.
- **Score:** time against par, steps against the shortest route, gems
  and charted share decide your stars. Best times are kept per depth.

Keys: `N` new maze · `R` restart · `H` hint · `P` pause · `M` sound ·
`?` how to play · `1/2/3` choose depth.

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/` modules:
  config, seeded random, maze generation and route-finding, run state,
  synthesised audio, rendering, input, screenshot staging).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/`
  to the output directory and writes `dossier.json` with the kit's
  `buildDossier` from `vendor/makefun-game.ts` (unchanged).
- `screenshots/` — four real renders of the game (title, mid-run with
  hint, the open gate, the dawn results).
- `shots.json` + `serve.ts` — the deterministic screenshot scenes and
  the tiny static server used to capture them.

## Verify the hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/game/`, `out/screenshots/` and `out/dossier.json`;
running it twice produces identical bytes.

## License

MIT — see [LICENSE](LICENSE).
