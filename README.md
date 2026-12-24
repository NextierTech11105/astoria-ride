# Astoria Ride · NYC: The Global Circus

[Play the game](https://nextiertech11105.github.io/astoria-ride/). Start at Astoria–Ditmars Boulevard, ride the weekday southbound N through all 28 stops, and make a set from the sounds you collect before Coney Island. The 7 at Queensboro Plaza is an optional early ending.

Press **Ride the N Train** to start the sound and the story. No menu or account. Change cameras, mute, or switch between **Modern** and **Classic** at any time. Aerial shows satellite imagery over the train, including a top-down view in Classic.

## Playing

- At an encounter, take as long as you need to choose. Keep energy above zero and heat below five. Collect four sounds to open the show. A credit shared early can turn into a partner later.
- Mika's tip jars are a repeated prisoner's dilemma. Mika decides based on trust and cash **before** your choice. Both share: $3 each. Both pocket: $1 each. One pockets: $5 for that player, $0 for the other. Rush hour adds $1 to the shared or one-sided payout.
- Use the portrait to create a rider. The avatar and city history stay in this browser. Each ride starts a fresh trip; trust, Mika's purse, deals and successful shows carry over. One real minute advances the city one hour. On return, the simulation catches up from the saved timestamp. It isn't a multiplayer server. Clearing site data clears the save.
- At the end, **Play my mix** plays an original beat built from your sounds. **Back to Astoria** starts over.

## Astoria wire

The Pages workflow runs on pushes, manual dispatch and an hourly schedule. `pulse.py` reads the Astoria neighborhood feed on QNS, Give Me Astoria, public #Astoria posts on Mastodon, the unofficial MTA Alerts Bluesky feed and the National Weather Service observation at LaGuardia. Only topic labels, dates, source links and conditions go into the published feed. No captions, images or comments are republished. Instagram references are reviewed links in `wire.js`, not an automatic Instagram feed. The iLoveAstoria winter post is an archive reference, not current news.

The wire lists sources and failed checks. A ride uses recent topics to set the scene in Queens, including a favor at 36 Av that can turn into a Times Square gig. Encounters are fictional, not reporting or service advisories. Weather expires after four hours, social topics after seven days and news after fourteen days. The browser rejects feed builds older than six hours; the base game works without a feed.

## Open City

[Open City](https://nextiertech11105.github.io/astoria-ride/city.html) is all five boroughs on foot and by subway, with an over-the-shoulder camera. Fly over, drop in, walk any street, enter any of the 495 stations, and board a train on any line. Ride it in Chase, Cab or Inside view, or press **Drive it** and stop it at the platforms yourself. The round map opens the whole city: tap a station, or search an address, to go there.

- **Keys:** WASD to walk or drive, Shift to run, Space to jump, drag to look, E to use, V for train views, F to drive, H for the horn, M for the map, T for time of day. On a phone, use the stick on the left and drag on the right.
- `tiles.js` reads Mapbox Streets v8 vector tiles as you move. `world.js` turns each one into streets, buildings, walls and a walking network. `metro.js` lays track and runs trains. `art.js` draws everything. `open.js` is the game.
- `subway.js` is generated from MTA GTFS weekday patterns and the MTA station list. Late-night and rare variants are left out.
- Streets are flat, as the map has no ground height. The four East River bridges have a hand-set climb, with subway tracks on a lower deck. Station layouts, facades and shop names are invented. Every platform has two tracks, and trains don't follow the live timetable.
- `city.html?check` loads live tiles for eight places, sends robot walkers through them and reports anywhere they get stuck. It needs no 3D graphics.
- Mapbox bills vector tiles to the account that owns the token. Restrict the token to the site's address in the Mapbox dashboard.

## Adding an encounter

Find a southbound stop ID in `route.js`. In `story.js`, give that stop `text` for a passing observation, or add a `title` and `choices` with `label`, `reply` and optional `energy`, `cash`, `heat`, `friend`, `requires` or `cut`. Use `city.js` for decisions that depend on the clock or city memory. Run `node --test story.test.cjs` to exercise the story paths before publishing.

## Map and sound

Route and stops: [MTA subway GTFS](https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip), weekday shape `N..S34R`. This is an independent game, not a timetable. Travel is compressed; tunnel portals, stations and bridge details are approximations. Mapbox Satellite supplies the ground. `blocks.js` contains simplified outlines and roof heights derived from [NYC Open Data / OTI Building Footprints](https://data.cityofnewyork.us/resource/5zhs-2jue.json), stored as `[height, east, north, ...]` in quarter meters relative to Ditmars. Three.js renders original facades and props, not photos of the buildings. Web Audio synthesizes the score, city ambience and train sounds.

The Pages workflow injects the public browser token from the repository variable `MAPBOX_PUBLIC_TOKEN` at build time.
