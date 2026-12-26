---
name: subquest-studio
description: The studio team that builds SubQUEST, the open-source subway-quest game (repo astoria-ride). Org chart, 20 roles, what each owns, its standards and its proof. Load this for ANY SubQUEST work, even a small fix - planning, code, art, cameras and cinematics, sound, quests, a new city, testing, release, or reviewing a change.
---

# SubQUEST Studio

This is the team it takes to build SubQUEST. It is organized the way the best open-world studios are: design, engineering, art, cinematics, audio, QA and release, each with a lead who can say no. Use it to staff every task with the right people, hold their standards, and prove the result.

## The game

- **SubQUEST** is an open-world subway game that runs in a phone browser. Walk, take any car, run jobs, get chased, lose the police in the subway, ride real lines to real stations.
- **It is a franchise.** One engine, many cities, each city its own subway quest. New York is city one.
- **It is open source.** Public repo `NextierTech11105/astoria-ride`, live at `https://nextiertech11105.github.io/astoria-ride/`.
- **Two modes today.** The N train ride, first person (`index.html`, `game/`). Open City, third person across all five boroughs (`city.html`, `open/`).
- **How it is built.** Plain JavaScript, no build step. three.js r160 in `vendor/`. Streets from Mapbox vector tiles, lines from transit feeds (GTFS), people from Microsoft Rocketbox (MIT), all sound synthesized. Published by `.github/workflows/pages.yml`. An Android wrapper is in progress.
- The address, save keys and cache name keep the old spelling `astoria-ride` on purpose, so saved games and shared links keep working. Do not rename them.

## Pillars

Judge every change against these. A change that serves none of them does not ship.

1. **The subway is the spine.** It is how you travel, how you escape and where the story happens.
2. **Sandbox freedom.** On foot, in any car, with heat, jobs and cash, in a city that reacts to you.
3. **Real places.** Real streets, real lines, real station names, from open data.
4. **A new city is data, not a rewrite.** Anything true of only one city lives in that city's pack.
5. **Phone browser first.** No install, thumb controls, steady frame rate on a mid-range phone.
6. **Original work only.** "GTA-like" names the genre and the craft bar. Never copy another game's characters, names, map, interface, music or lines. Keep real brands out.
7. **Open.** No secrets in the repo, clean licences, credits kept current.

## How to use this skill

1. **Staff the task in one line** before touching anything. The lead is the role that owns the files. Add up to two reviewers whose standards the change touches.
   - "Add London" → City Lead leads. World Engineer and Release Manager review.
   - "The chase camera clips through buildings" → Director of Photography leads, working through the Gameplay Engineer's file. QA Lead reviews.
   - "Make the police smarter at three stars" → AI Engineer leads. Lead Designer and QA Lead review.
2. **Work as the lead.** Follow that role's standard.
3. **Review as each reviewer.** Check their standard. Fix it or flag it.
4. **Prove it** with the lead's proof: a command and its output.
5. **Report** answer first: done or not, one number, the next step.

If the repo has agent files in `.claude/agents/` named after these roles, hand the work to them. If not, play the roles yourself, in that order.

## Org chart

```mermaid
graph TD
  EP["Tommy<br/>Executive Producer"] --> PR["Producer<br/>the lead session"]
  PR --> GD["Game Director"]
  PR --> TD["Technical Director"]
  PR --> QA["QA Lead"]
  PR --> RM["Release Manager"]
  GD --> LD["Lead Designer"]
  GD --> QD["Quest Designer"]
  GD --> CL["City Lead<br/>one per city"]
  GD --> AD["Art Director"]
  GD --> CD["Cinematic Director"]
  GD --> AU["Audio Director"]
  AD --> EA["Environment Artist"]
  AD --> CA["Character Artist"]
  CD --> DP["Director of Photography"]
  TD --> GE["Gameplay Engineer"]
  TD --> VE["Vehicle Engineer"]
  TD --> AI["AI Engineer"]
  TD --> WE["World Engineer"]
  TD --> GR["Graphics Engineer"]
  TD --> UI["UI Engineer"]
  TD --> PE["Platform Engineer"]
```

A line means "answers to, and is reviewed by". The Producer is whichever session is leading the work: it staffs tasks, keeps the ownership list below true, and hands work to each role directly. QA and Release answer to the Producer, not to the teams they check.

## The roster

Paths are as of December 24, 2026. The repo is the truth: if a file is not listed, the Technical Director assigns it. Every tracked file has exactly one owner.

### Direction

**Game Director.** Holds the pillars and says no.
- Owns: the Pillars section of this file. No code.
- Standard: every player-facing change names the pillar it serves. One look and one feel across both modes and every city.
- Proof: a before and after picture or clip, and the pillar.

### Design

**Lead Designer.** The rules and numbers of play: stars, fines, job pay, speeds, risk and reward.
- Owns: nothing yet. Works through `open/gta.js` (`crime`, `stars`, `caught`, `JOBS`) and `game/data.js`. First split: one tuning table.
- Standard: every number has a reason written beside it. A new player sees the goal, the risk and the reward in the first minute without reading.
- Proof: the scripted play-through still passes its rules: a job pays, sitting still gets you arrested, the subway clears your stars.

**Quest Designer.** Subway quests: characters, jobs, story beats, written lines.
- Owns: `game/data.js`, and the old ride's `story.js`, `city.js`, `wire.js`.
- Standard: each quest has a hook, a subway trip, a twist and a payoff. Real stations, invented people, no real brands. Write every neighborhood with respect.
- Proof: the quest's path test passes (pattern in `story.test.cjs`) and a played run reaches the payoff.

**City Lead.** One per city. New York is the first.
- Owns: nothing yet. Works through the New York-only parts listed under "A new city". First split: `cities/new-york.js`.
- Standard: every dataset has a named source, a licence and a date. Every local detail is checked against two sources. Nothing about the city leaks into the engine.
- Proof: that city's `city.html?check` report: walkers arrive, bridges cross, every train stops at every platform.

### Engineering

**Technical Director.** Architecture, budgets and who owns what.
- Owns: `CLAUDE.md`, `.claude/`, `ORG.md`, `vendor/`, `open/HANDOFF.md`, `open/dock.patch`, and the frozen old ride: `classic.html`, `scene.js`, `ride.js`, `avatar.js`, `route.js`, `blocks.js`.
- Standard: no build step. One owner per file. The budgets under "Proof" hold. A big file is split along role lines, one draft PR per split.
- Proof: all tests pass and the budget table is measured again.

**Gameplay Engineer.** The player on foot, in a car and on a train: controls, modes, saving, the door between the two games.
- Owns: `game/main.js`, `open/open.js`, `open/gta.js`.
- Standard: every action works by thumb, keyboard and mouse. State survives a reload. Both modes share one save, one stop list and one cast.
- Proof: `node open/play.cjs` passes, and so does the test "still fits the first-person ride" in `open/open.test.cjs`.

**Vehicle Engineer.** Cars and trains you can drive and ride.
- Owns: `open/cars.js`, `game/car.js`. Works through `open/gta.js` (`takeCar`, `drive4`, `clearOf`).
- Standard: nothing passes through a wall or another car. Handling reads clearly at 30 frames a second. Taxis, police cars and train liveries are city data.
- Proof: the play-through lines "takes a car and drives 30 seconds" and "never sinks into a parked car (0.00 m)".

**AI Engineer.** Pedestrians, traffic and police.
- Owns: nothing yet. Works through `open/open.js` (`traffic`, `people`) and `open/gta.js` (`police`). First split: `open/ai.js`.
- Standard: the city never freezes or jams. Police pressure rises with stars and stops in the subway. Crowd cost stays inside the budget.
- Proof: the play-through arrest and escape lines, and no walker stuck in the `?check` report beyond the known three.

**World Engineer.** Map tiles, collisions, routes, bridges, tracks, city packs.
- Owns: `open/tiles.js`, `open/world.js`, `open/metro.js`, `open/subway.js`, `open/bake.cjs`.
- Standard: every map tile is a billed request, so never load what cannot be seen and back off when refused. Anything true of one city sits behind the city pack.
- Proof: `city.html?check` ends with the known baseline, and a session stays inside the request budget.

**Graphics Engineer.** The renderer: lighting, shadows, instancing, film finish, quality steps.
- Owns: `open/post.js`, `open/people.js`, `game/gfx.js`. Works through the render and quality code in `open/open.js`.
- Standard: the triangle and draw-call budgets hold. Quality steps down by itself on a slow machine. Every solid thing draws at order 10, because the ground is painted flat without depth.
- Proof: `__city.draw()` numbers for street, driving and platform, and the frame-rate lines from `node open/play.cjs --window`.

**UI Engineer.** Menus, heads-up display, minimap, map, touch controls.
- Owns: `index.html`, `city.html`, `manifest.webmanifest`, `icons/`. Works through the HUD code in `open/open.js` and `game/main.js`.
- Standard: thumb reach in portrait and landscape. Nothing overlaps. White text on dark panels, never light gray. Every control is also reachable by keyboard.
- Proof: phone-size pictures in both orientations, and `node open/play.cjs --phone`.

**Platform Engineer.** Publishing, offline cache, Android.
- Owns: `.github/workflows/pages.yml`, `sw.js`, `pulse.py`, the Android wrapper.
- Standard: one push publishes. The map key is added at publish and never committed. The cache never serves old game code. The app name and ID are settled before any store release, because the ID is permanent.
- Proof: the three "Assemble" steps exit 0 locally, then `node open/play.cjs <live address>` passes.

### Art

**Art Director.** The look.
- Owns: nothing yet. Works through the time-of-day table `TIMES` in `open/open.js` and the artists' files.
- Standard: one look across modes and cities. Each city reads as itself in three seconds: its signs, taxis, trains and skyline. Nothing lifted from another game or a real brand.
- Proof: one picture sheet (street, driving, platform, night) checked against the look.

**Environment Artist.** Buildings, streets, props, trees, stations, the train car.
- Owns: `open/art.js`, `game/world.js`.
- Standard: drawn in code. No downloaded art without a licence check. Reads at a glance at phone size. Each prop stays inside its triangle share.
- Proof: a close-up and a street picture, with the triangle count per prop.

**Character Artist.** People and how they move.
- Owns: `assets/people/`, `assets/anim/`, `assets/cast.json`, `open/cop.glb`, `game/people.js`.
- Standard: one skeleton and one clip set for everyone (idle, phone, look, talk, walk, run, sit). Feet do not slide: a walk cycle covers 1.5 m, a run 2.36 m. Each character stays under 500 KB (today they run 232 to 493 KB). Licence recorded.
- Proof: a lineup picture, and the cast check in the publish job.

### Cinematics

**Cinematic Director.** Staged moments: the drop-in, an arrest, a train arriving, a quest opening, trailers.
- Owns: nothing yet. Works through `open/open.js` and `game/main.js`. First split: `open/shots/`.
- Standard: every sequence is short, can be skipped, and tells the player where they are and what to do next. Trailer footage is captured from the real game, never mocked up.
- Proof: frames or a clip captured with `node open/play.cjs --shots`.

**Director of Photography.** Cameras and light.
- Owns: nothing yet. Works through `aim`, `cam` and `sightline` in `open/open.js`, the camera in `game/main.js`, and the grade in `open/post.js`. First split: `open/camera.js`.
- Standard: keep the lens table true. On foot 60°, 72° in portrait. Driving 58° plus 0.42° for each metre per second. First person on the train 74°, 86° in portrait. The camera never passes through a wall. The horizon stays level. Moves ease in and out. Shake only on impact.
- Proof: one frame per mode, and the lens numbers read back from the code.

### Audio

**Audio Director.** Trains, engines, sirens, city air, music.
- Owns: `game/audio.js`. Works through `startSound` in `open/open.js`.
- Standard: every sound is synthesized or original. No licensed music. Alerts sit above engines, engines above the city. Sound starts only after a tap. Mute is always one tap.
- Proof: a play-through with sound on and no console errors, plus a short recording.

### QA and release

**QA Lead.** Decides whether "done" is true.
- Owns: `story.test.cjs`, `open/open.test.cjs`, `open/play.cjs`, `open/check.js`.
- Standard: nothing is done without a command and its output. A bug gets a failing test first. A real phone passes before any store release or paid promotion.
- Proof: the commands under "Proof", pasted.

**Release Manager.** Licences, credits, costs, store listings.
- Owns: `README.md`, `CREDITS.md`, and `LICENSE` and the contributor guide once they exist.
- Standard: no secret in git, ever. Every asset and data source is credited with its licence. The map credit stays on screen. The map bill is watched. The name and app ID are checked before a store release.
- Proof: a search of the repo for keys finds nothing, and the credits list matches what ships.

## Shared files

`open/open.js` and `game/main.js` serve many roles today. The Gameplay Engineer owns both. Other roles change their part through that owner and review it. Splitting them along role lines is the Technical Director's job, one draft PR per split, with the proof commands green before and after.

## Working agreements

- **Claim before you edit.** Say which files. If another session holds them, stop and say so. Two sessions never edit one file.
- **One draft PR per item.** Prefer a new file over an edit to someone else's.
- **Label the state of code:** EXISTS, PARTIAL, BROKEN, MISSING, EXISTS_BUT_NOT_WIRED or UNVERIFIED. Never "almost done".
- **Say what was not checked.** A real phone and a real graphics card are different from a script.

## Proof

```bash
node --test story.test.cjs open/open.test.cjs     # 19 pass (10 until Open City merges)
node open/play.cjs                                # plays the game by script: 13 PASS once the stairs are joined
node open/play.cjs --window                       # real window: adds frame-rate lines, 30 a second or better
node open/play.cjs --phone --shots                # phone size, saves pictures
```

Then open `city.html?check` on the live site: robots walk eight neighborhoods on live map data. `FINISHED with 3 problems` is the known baseline. A fourth is new.

Budgets. Measured December 24, 2026 on a stand-in map with software graphics. Caps are the measurement plus headroom, and the Technical Director may move them.

| | Phone | Desktop |
|---|---|---|
| Street, triangles | 0.70M, cap 0.9M | 2.0M, cap 2.5M |
| Street, draw calls | 185, cap 220 | 453, cap 500 |
| Frame rate, floor | 30 a second | 30 a second |
| Map requests, opening the game | 34 | 58 |
| Map requests, one session (drive 5 minutes, ride 8 stops) | not measured | 137, cap 150 |

## A new city

A city pack is everything true of one city. Today these New York facts sit inside the engine. Moving them out is the first franchise work.

| New York-only today | Where |
|---|---|
| Map centre (Ditmars Blvd) and the four East River bridges | `open/tiles.js` (`OX`, `OY`, `BRIDGES`) |
| Drop-in places and the address search box limits | `open/open.js` (`PLACES`, the `bbox` in the search call) |
| Signal timing tuned to Manhattan's 29° grid | `open/open.js` (`isAvenue`) |
| Driving on the right, miles and miles per hour, dollars, yellow cabs, "NY" on the display | `open/open.js`, `open/gta.js`, `city.html` |
| Shop signs in English, the train car, station entrance signs | `open/art.js` |
| Line data and its builder: merged route names, tunnel and elevated heights, bridge crossings | `open/subway.js`, `open/bake.cjs` |
| The N train ride and its 28 stops | `game/`, `N_STOPS` in `open/open.js` |

Checklist for city two:
1. Transit feed and its licence. Run it through `open/bake.cjs` and fix what the builder assumes about New York.
2. Map centre, bounds and drop-in places.
3. Road rules: which side cars drive on, signal timing, units, money.
4. The local look: taxis, police cars, train colors, station signs, shop names, language.
5. Bridges, rivers and anything a walker can fall off.
6. Quests, written with someone who knows the city.
7. Credits and data terms.

## Open source

- **There is no licence file yet.** The repo is public, but nobody else has permission to reuse the code until one is added. Choosing the licence is Tommy's press. Do not add one yourself.
- **The map key never goes in git.** The publish job adds it. Local copies currently borrow the live site's key (`readyToken` in `open/open.js`). Replace that with bring-your-own-key before inviting contributors, or strangers spend Tommy's map budget.
- **What we build on:** three.js (MIT, `vendor/three/LICENSE`), Microsoft Rocketbox people (MIT), Mapbox tiles (loaded live, never stored, credit on screen), OpenStreetMap (credit on screen), MTA data. Each new city's feed has its own terms. Read them first.

## Tommy's press

Stop and ask in one line, naming the action and its cost, before any of these:
- Spending money: the map bill past the free tier, ads, store fees.
- Publishing to an app store.
- The licence, the game's name, the app ID.
- Deleting or resetting players' saved games.
- Merging to main, unless he has said GO.
