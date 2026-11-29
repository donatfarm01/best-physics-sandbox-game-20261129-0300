# Tumbleworks — Physics Sandbox

[![Make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/donatfarm01/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/donatfarm01/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A complete 2D physics sandbox game for the
[best physics sandbox game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300):
build towers, bridges and machines from balls, crates, planks and wheels,
grab and throw them, blow them apart — and knock the three star targets off
their pedestals to score.

## Play it

Serve `game/` with any static server and open `game/index.html` in a desktop
browser (Chrome recommended). No build step, no network requests, no assets
to download: every script, sound and pixel is generated in code.

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

## Tools (toolbar, keys 1–7)

| Tool | What it does |
| --- | --- |
| Grab (1) | Drag parts around with a mouse spring — throw them |
| Ball (2) | Drop a bouncy ball |
| Box (3) | Drop a crate |
| Plank (4) | Drop a beam |
| Wheel (5) | Drop a rolling wheel |
| Bomb (6) | Blast everything nearby apart |
| Erase (7) | Remove a part |

Plus: **Wind** (`W`), **Gravity** Earth / Moon / Zero-G (`G`), **Scene**
(`C`: Tower, Wrecker, Bridge, Rubble), **Reset** (`R`), **Pause** (Space).

## The goal

Three star targets sit on pedestals at the right of every scene. Knock a
star off its pedestal for **+100 points**; snapping a jointed beam earns
**+25**. Knock all three stars down to win the range.

## How it is built

- `game/src/physics.js` — a rigid-body engine written from scratch:
  circles and oriented boxes, gravity, stacking, friction, restitution,
  a sequential-impulse solver and breakable distance joints.
- `game/src/tools.js` — the seven tools, the mouse spring and spawning.
- `game/src/scenes.js` — the four demo scenes (Tower, Wrecker, Bridge,
  Rubble) and the star-target goal.
- `game/src/render.js` — flat vector-art canvas drawing: sky, ground,
  joints, particles, score popups, wind streaks.
- `game/src/sound.js` — synthesised WebAudio thuds, pops and booms.
- `game/src/config.js` — every tuning number in one place.
- `game/src/main.js` — the fixed-step game loop, input and HUD.
- `game/index.html` — the page, toolbar and scoreboard.

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with
`buildDossier` from `vendor/makefun-game.ts`.

## Screenshots

`screenshots/` holds four real renders of the game running in a headless
browser: the tower scene, the wrecking ball mid-collapse, the wheel crossing
the bridge, and the rubble aftermath with the score on the board. The first
by name is the cover.

## License

MIT — see `LICENSE`.
