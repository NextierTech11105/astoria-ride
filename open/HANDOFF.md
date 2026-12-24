# Open City: handoff to the VS Code window

**State:** merged and joined to the ride on December 24, 2026, under the game's new name, SubQUEST. Steps 1 to 3 below are done: the join patch is applied and its file is gone. Steps 5 (a real phone) and 6 (lock the map key) are still open. On a Radeon Vega 8 laptop the street ran at 21 frames a second with every effect on; the game now drops shadows first on a slow machine (`EASE` in `open/open.js`) and holds 30 or better. To measure without opening a window: `node open/play.cjs --fps`.

**What it is:** `city.html`, a third-person game across all of New York on live Mapbox streets. Walk, take any car, run jobs, get chased by the police, lose them in the subway, ride any of 38 train patterns to any of 495 stations. It uses the ride's own engine, people, movements and save, so Rae, Dex or Ortiz walks off the N and onto the street.

**Owner after the merge:** this window, for all of it. Nothing is being built anywhere else.

| Yours, untouched by the PR | New in the PR |
|---|---|
| `index.html`, `game/`, `sw.js`, `CREDITS.md`, `assets/`, the classic ride, Android | `city.html`, `open/`, one added step in `.github/workflows/pages.yml` |

---

## Do this, in order

### 1. Play it on this laptop, before the merge

Let the review agents land first and see `main` green. Then:

```bash
git fetch origin
git worktree add ../open-city origin/claude/open-city
npm i --no-save --prefix .. playwright      # one folder up, so both checkouts find it
cd ../open-city
node open/play.cjs --window --shots
node open/play.cjs --window --phone
```

**Expect:** 14 PASS lines, one SKIP (the stairs, joined in step 3), then `ALL PASSED`. The script serves the folder itself and drives the Chrome already on this laptop. With no Chrome installed, run `node ../node_modules/playwright/cli.js install chromium` once.

This run is the first time the city is drawn with real Mapbox buildings on a real graphics card. Open the four `open-city-*.jpg` pictures and look at them.

If only a frame-rate line fails, turn these down in `open/open.js`, one at a time, and run again:

| Setting | Where | Now | Try |
|---|---|---|---|
| Resolution cap | `startScene`, `setPixelRatio` | 1.75 | 1.25 |
| Film finish (glow, grade) | `boot`, `new Finish` | on for desktop | off |
| Shadow detail | `startScene`, `mapSize` | 2048 | 1024 |
| Detailed cars | `boot`, `new Garage` | 46 | 30 |

### 2. Merge

```bash
gh pr ready 1 && gh pr merge 1 --squash
```

A push to main publishes. The new page goes live at `/city.html`, but nothing links to it until step 3.

### 3. Join the two games

```bash
git switch main && git pull
git show HEAD:open/dock.patch | git apply --3way -
node --test story.test.cjs open/open.test.cjs      # 19 pass
node open/play.cjs                                 # 13 PASS, no SKIP
git rm -q open/dock.patch
git commit -am "Join Astoria Ride and Open City" && git push
```

Use `git show` exactly as written. A Windows checkout changes the patch file's line endings and `git apply open/dock.patch` then fails; that was tested.

If a reviewer changed the same lines, git leaves conflict markers. These are the only four changes:

| File | Change |
|---|---|
| `game/main.js` | `goUp()` saves and opens `city.html?stop=<id>`. A new action by the platform stairs, "Go up to the street". Both city links are removed inside the Android app. |
| `index.html` | A "Walk the whole city" button under Continue. |
| `sw.js` | The service worker leaves `/open/` alone, so an old script never meets a new page after a publish. |
| `CREDITS.md` | Credits for Mapbox, OpenStreetMap and the MTA. |

### 4. Prove it is live

```bash
node open/play.cjs https://nextiertech11105.github.io/astoria-ride/      # 13 PASS
```

Then open `https://nextiertech11105.github.io/astoria-ride/city.html?check`. It walks robots through eight neighborhoods on live map data. **Expect** `FINISHED with 3 problems`: the three known spots listed below. A fourth is new.

### 5. Try it on a real phone

Load it, walk, take a car, press GAS, go down into a station, ride one stop. No real phone has run this yet.

### 6. Tommy's press: lock the map key

The key sits in a public page, so anyone can spend it.

1. In [Mapbox access tokens](https://console.mapbox.com/account/access-tokens/), create a new public token. The default token cannot be locked.
2. Allow `https://nextiertech11105.github.io` and the localhost address used for testing.
3. Put it in the repository variable `MAPBOX_PUBLIC_TOKEN`, then run the publish workflow.

The Android app needs its own token: Mapbox says a locked one does not work in mobile apps.

---

## What the map costs

Each map tile is one billed request. Mapbox gives [200,000 a month free, then $0.25 per 1,000](https://www.mapbox.com/pricing/) (read December 24, 2026).

| Measured | Requests |
|---|---|
| Opening the game, desktop / phone | 58 / 34 |
| 5 minutes of driving, desktop | 21 more |
| 8 subway stops with one bridge crossing, desktop | 58 more |

That session is 137 requests: about 1,460 of them a month are free, and each one after that costs about 3.4 cents. **At 10,000 such sessions a month the bill is about $290.** Set a usage alert before any ad money goes in.

---

## What is proven, and how

| Claim | Proof |
|---|---|
| Logic is sound | 19 of 19 tests |
| It publishes | All three "Assemble" steps of `pages.yml` run locally, with and without the patch: exit 0 |
| It plays | `play.cjs`: 13 of 13 with the patch, desktop and phone size. Stand-in map, software graphics |
| Real map data works | `?check` on live Mapbox: 93 of 96 walkers arrived, 4 of 4 East River bridges crossed, 76 of 76 train trips stopped at every platform |
| A bad signal is survivable | A dropped script is retried. A refused key makes 20 requests in 31 seconds, not hundreds. Coming back online drops the player in |

Drawing cost with the stand-in map:

| | Street | Driving | Elevated station |
|---|---|---|---|
| Desktop | 2.0M triangles | 2.0M | 2.3M |
| Phone | 0.70M | 0.84M | 0.82M |

**Not proven:** real Mapbox buildings on screen, frame rate on a real graphics card, any real phone. Steps 1 and 5 close all three.

## Known gaps, in the order to fix them

1. **Invented shop signs.** Real names are already inside the tiles being paid for: add `"poi_label"` to `LAYERS.near` in `open/open.js` and match each point to its nearest shopfront in `open/world.js`. No extra requests.
2. **Three spots where a walker sticks:** `-74.00209,40.71336` (City Hall), `-73.99900,40.70854` (Brooklyn Bridge ramps), `-73.97172,40.76752` (Central Park).
3. **Stations are one generic two-track design.** Names, lines, depth and position are real. Layouts are not.
4. **Streets are flat.** Bridges and elevated lines have height; hills do not.
5. **Trains run on a fixed clock,** not the live timetable.
6. **No fighting or weapons.** Police chase and arrest.

## Rules that will bite

- **Solid things need `renderOrder` 10 (`SOLID`).** The ground is painted flat without depth. Anything lower gets paved over.
- **`open/*.js` are plain scripts sharing one scope,** loaded in the order listed in `city.html`. Do not turn one into a module on its own.
- **Never commit the token.** The publish step swaps it in for `__MAPBOX_PUBLIC_TOKEN__`. Local copies borrow it from the live site.
- **One save, one wallet, one clock: `game/state.js`.** Nothing else reads or writes `astoria-ride:world-v1`. The first visit adds the two old wallets together and leaves the old saves alone. Money and time on the train count from stop to stop; a game hour on the street is a real minute. `classic.html` keeps its own save, and Open City reads the rider's look from it.
- **The city loads it as `game/state.js?fresh`** so the offline copy can't hand an old save file to a new page (`sw.js`). Keep the `?fresh`.
- **The two games share one stop list and one cast.** Change `STOPS` or `ROLES` in `game/` and a test in `open/open.test.cjs` fails until `N_STOPS` or `LEADS` in `open/open.js` matches.
- **To put Open City in the Android app,** bundle `city.html` and `open/` from the assembled `site/` folder, not the repo, and take out what the patch adds in `game/main.js` to hide it there: `!window.Capacitor` in `resolveAct` and the `cityLink` removal in `buildMenu`. It needs a connection to draw the map.

## Where things are

| File | Holds |
|---|---|
| `city.html` | Page, buttons, script order |
| `game/state.js` | The one save: wallet, clock, ride checkpoint, and the move from the old saves |
| `open/open.js` | Tiles, camera, crowds, traffic, stations, map, sound, main loop |
| `open/gta.js` | Cars you take, stars, police, arrests, jobs, cash |
| `open/world.js` | Turns a map tile into streets, buildings and props |
| `open/tiles.js` | Map math, tile reader, collisions, routes, bridges |
| `open/metro.js`, `open/subway.js` | Trains and tracks; the line data |
| `open/art.js`, `open/cars.js`, `open/people.js`, `open/post.js` | Drawing: street art and trees, cars, people, film finish |
| `open/cop.glb` | Patrol officer, Microsoft Rocketbox, MIT, same format as `assets/people/` |
| `open/check.js` | The robots behind `city.html?check` |
| `open/play.cjs` | Plays the game by script |
| `open/bake.cjs` | Rebuilds `open/subway.js` when the MTA changes a line |

Handy addresses: `city.html?at=Astoria`, `city.html?stop=R04` (30 Av), `city.html?finish=off`.
