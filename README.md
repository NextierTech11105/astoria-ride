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

## Adding an encounter

Find a southbound stop ID in `route.js`. In `story.js`, give that stop `text` for a passing observation, or add a `title` and `choices` with `label`, `reply` and optional `energy`, `cash`, `heat`, `friend`, `requires` or `cut`. Use `city.js` for decisions that depend on the clock or city memory. Run `node --test story.test.cjs` to exercise the story paths before publishing.

## Map and sound

Route and stops: [MTA subway GTFS](https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip), weekday shape `N..S34R`. This is an independent game, not a timetable. Travel is compressed; tunnel portals, stations and bridge details are approximations. Mapbox Satellite supplies the ground. `blocks.js` contains simplified outlines and roof heights derived from [NYC Open Data / OTI Building Footprints](https://data.cityofnewyork.us/resource/5zhs-2jue.json), stored as `[height, east, north, ...]` in quarter meters relative to Ditmars. Three.js renders original facades and props, not photos of the buildings. Web Audio synthesizes the score, city ambience and train sounds.

The Pages workflow injects the public browser token from the repository variable `MAPBOX_PUBLIC_TOKEN` at build time.
