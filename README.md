# 🏮 Lantern Pier — One Day's Catch

[![make.fun](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/sata333/fishing-game-01/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/sata333/fishing-game-01/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)

A dawn-to-dusk fishing game on a lantern-lit pier. The lake is shown in
cross-section, so you can watch every fish swim, investigate your lure, and
fight on the line. Land catches to fill the creel and the species log, earn
coins, upgrade your tackle at the pier shop, and see what each day was worth
when the sun goes down. Golden hours and rainy days bring out the rare ones —
including the Golden Koi and the Emberfin Leviathan.

## How to play

- **Aim & cast** — ↑/↓ (or mouse) to aim, **hold Space / mouse** to charge
  the power meter, release to cast. The dotted arc shows where the lure lands.
- **Work the lure** — ↑/↓ steer its depth, ←/→ drift. Fish notice it from
  farther away with a better lure, and rarer fish investigate better bait.
  A curious fish shows a `?`, nibbles, then **BITE!** — strike with Space /
  click before it spits the lure out. Striking early in the window is a
  *Perfect Hook* and builds a coin combo.
- **Win the fight** — hold Space / mouse to reel, release to ease off. Keep
  the tension needle in the green zone: too hot and the line snaps, too slack
  and the fish shakes free. Watch for surges — ease off while it runs.
- **Shop (B)** — spend coins on rod, line, lure and bait upgrades (keys 1–4
  or click). **Species log (L)** — 12 species to discover, with counts and
  best weights.
- **The day** — 06:00 to 19:00, with changing light, weather (clear, breeze,
  soft rain, morning mist) and a dusk earnings summary. Press Enter for
  tomorrow; your gear, coins and log carry over.

Everything is generated in code: canvas-drawn art and a WebAudio synth
(cast whoosh, splashes, reel clicks, catch jingles, ambient waves).
No assets, no network.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` through any static file server.
Screenshot scenes are deterministic: `?shot=cover|cast|catch|shop`.

## Layout

- `game/` — the static game (`index.html`, `styles.css`, `src/*.js`)
- `main.ts` — bundle entry: copies `game/` + `screenshots/` to
  `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json`
- `serve.ts` — tiny local static server
- `shots.json` — screenshot scene list
- `vendor/makefun-game.ts` — vendored make.fun kit code (byte-identical)

MIT licensed.
