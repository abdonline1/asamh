# ASAMH Formula Racer

A static, browser-based Three.js night-racing game. Open `index.html` through a local web server or publish this folder with GitHub Pages.

The Three.js r170 runtime is vendored in `vendor/three/` under its MIT license so the game does not depend on a runtime CDN.
On supported browsers, install it from the in-game install button or the browser's install menu. The service worker caches the game for offline use after its first successful load.
On iPhone or iPad, use Safari's **Share → Add to Home Screen** action.

## Controls

- **W / Up:** throttle
- **S / Down / Space:** brake
- **A / D / Left / Right:** steer
- **Shift:** hold ERS boost
- **E:** toggle DRS in an enabled zone
- **V:** change camera
- **Escape:** pause

Touch controls are shown on narrow screens. Car setup, AI race, lap timing, friend challenge links, and the finish/restart flow run in the browser. Opening the race requires an ASAMH account with Pro access.

Friend challenges are asynchronous and shareable; this static version has no live multiplayer server. Signed-in players can submit their best race time to the worldwide leaderboard. The Supabase migration and `manage-pro-access` Edge Function must be deployed as described in `../supabase/README.md`.

Run the race-logic checks with `node --test tests/race.test.mjs` from this folder.
