# ASAMH Formula Racer

A static, browser-based Three.js night-racing game. Open `index.html` through a local web server or publish this folder with GitHub Pages.

The Three.js r170 runtime is vendored in `vendor/three/` under its MIT license so the game does not depend on a runtime CDN.

## Controls

- **W / Up:** throttle
- **S / Down / Space:** brake
- **A / D / Left / Right:** steer
- **Shift:** hold ERS boost
- **E:** toggle DRS in an enabled zone
- **V:** change camera
- **Escape:** pause

Touch controls are shown on narrow screens. Car setup, AI race, lap timing, local records, friend challenge links, and the finish/restart flow run in the browser.

Friend challenges are asynchronous and shareable; this static version has no live multiplayer server. Leaderboard times are stored in local browser storage and are not shared across devices.

Run the race-logic checks with `node --test tests/race.test.mjs` from this folder.
