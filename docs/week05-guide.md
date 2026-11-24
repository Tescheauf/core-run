# Core Run — Sky Vault

A short, complete browser-based 3D game made with **HTML, CSS, JavaScript and Three.js** for the
Week 05 group assignment ("Build a 3D Game").

You are a courier robot whose power cell is failing. Five energy cores are scattered across a
floating sky vault. Collect all five, then carry them back to the beacon in the middle of the hub
before the battery runs out. Sentry drones patrol the outer lanes and drain your battery on contact.

One level, roughly **1.5–3 minutes** for a first successful run. There is no download, no account,
no backend and no network traffic: everything runs from the files in this folder.

---

## 1. Run it — exact steps

The game is plain ES modules, so it must be served over `http://` (browsers block ES modules from
`file://`). Pick **one** of these two ways.

### Option A — Node.js 18 or newer (recommended, no install needed)

1. Keep the whole `w05_3d_game/` folder together (`index.html`, `styles.css`, `src/`, `vendor/`).
2. Open a terminal in that folder (the folder that contains `serve.mjs`).
3. Run:

   ```bash
   node serve.mjs
   ```

4. Open **http://127.0.0.1:5173/** in your browser.
5. Click **Start Run**.
6. Stop the server with `Ctrl+C`.

`serve.mjs` is a 60-line static server built into this folder, so **no `npm install` is required to
play**. Three.js r180 is vendored in `vendor/` and loaded through the import map in `index.html`.

If you prefer the manifest route, `npm install` then `npm start` does the same thing; `package.json`
and `package-lock.json` pin `three@0.180.0` for documentation.

### Option B — Python 3

```bash
python -m http.server 5173
```

then open **http://127.0.0.1:5173/**.

> Do **not** double-click `index.html`. With `file://` the browser refuses to load the ES modules and
> you will see a blank page. Use one of the two server options above.

### Port already in use?

Use a different port: `PORT=8123 node serve.mjs` (macOS/Linux) or
`$env:PORT=8123; node serve.mjs` (PowerShell), then open that port. With Python, put the port after
the module: `python -m http.server 8123`.

---

## 2. Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` or arrow keys | Move (camera-relative) |
| `Space` | Jump (tap or hold; a quick tap is never lost) |
| `Shift` | Sprint — faster, but drains battery faster |
| Mouse drag (left button) | Look around |
| `Q` / `E` | Turn the camera without the mouse |
| Mouse wheel | Zoom the camera in / out |
| `Esc` or `P` | Pause / resume |
| `R` | Restart the run |
| `M` | Mute / unmute |

The camera automatically swings behind you while you run forward, and shortens its boom when a
platform would block the view.

---

## 3. Sound control

All audio is **synthesised at runtime with the Web Audio API** — there are no audio files in the
folder and nothing is downloaded. You hear footsteps, jump, landing, core pick-up, beacon activation,
sentry hit, a low-battery warning beep, a proximity hum that rises near drones, a quiet ambient pad,
and win / fail stings.

- **Volume slider** and **mute button**: bottom-right corner, visible on the menu and in game (the
  slider value is remembered in `localStorage`).
- **`M`** toggles mute at any time; a short toast tells you the current state.
- Browsers block audio until the first click or key press, so sound starts when you click
  **Start Run** / **Watch Demo** (or press any key).

---

## 4. Demo mode — how to use it

1. On the start screen click **Watch Demo** (labelled "auto-play · no input needed").
2. An amber badge reads **DEMO MODE — automated play, no input needed**. From here the submitted game
   plays itself: the bot walks a scripted route, collects all five cores, returns to the beacon and
   triggers the win screen. It uses the same movement, collision, pick-up, sound and HUD code as human
   play — it is not a video and not a cut-scene.
3. It stops on the win screen and **returns to the menu automatically after about 4.5 seconds**.
4. To exit at any moment press **`Esc`** or click **Stop demo** in the badge. You are back at the menu
   and can then start normal human play.
5. The demo takes about **35 seconds** of game time. On a machine without a GPU (software WebGL) the
   whole game runs slowly, so the demo takes proportionally longer in wall-clock time.

The demo route deliberately follows a safe lane on each platform, and the bot nudges away from a
drone that gets too close, so the showcase finishes reliably. Human play is the risky version.

---

## 5. How the game works (rules)

- **Objective:** collect 5 cores → the beacon in the hub turns on → step into the beacon ring to win.
- **Battery:** 100% at the start, drains 0.72%/s, plus 1.05%/s while sprinting. A sentry hit costs
  22%; falling off the vault respawns you at the beacon and costs 8%. At 0% the run fails.
- **Sentries:** four patrolling drones. They flash red, knock you back and drain battery on contact,
  then you have ~1.6s of invulnerability to get away.
- **Progress feedback:** core pips and count, objective ribbon, toast messages, particles, beacon
  activation, timer, battery bar (turns amber below 25%, red below 12%), and a run summary with time,
  cores, battery and score.
- **Start / restart paths:** Start Run on the menu, `R` in game, Pause → Restart Run, and Play Again
  on the win/fail screen. Every run resets the level, battery, timer and sentries.

The layout is a hub with a beacon, a north wing (two cores), an east wing up four steps, a high
platform up a stair run (one core), and a west wing over a bridge (one core). Light beams from each
uncollected core make the order of travel readable.

---

## 6. Tested browser and screen sizes

- **Tested:** Microsoft Edge **156.0.4314.42** (Chromium engine) on Windows 11, at 1280×720 and
  900×620, driven by an automated Playwright run: menu, start, movement, jump, camera drag/zoom,
  pause/resume, mute, volume, restart, two full demo runs, demo stop, and human play after demo.
  Result: no console errors, no failed requests, no external network requests.
- **WebGL:** WebGL2 renderer (`THREE.WebGLRenderer`, Three.js r180 with `outputColorSpace:
  SRGBColorSpace`, ACES filmic tone mapping, PCF soft shadows).
- **Expected but not tested by us:** current Chrome and Firefox with hardware acceleration. A
  desktop GPU is recommended; integrated graphics from the last ~8 years are fine.

The automated checks were run at software-rendered WebGL (SwiftShader, single-digit fps), so frame
rate on a normal GPU will be far higher than what those screenshots suggest.

---

## 7. Known limits

- One level only (the assignment requires one complete level; there are no extra stages).
- Keyboard + mouse only. No touch controls, no gamepad support, no mobile layout work.
- No save file, no leaderboard, no networking: refreshing loses the run.
- The demo bot is a scripted waypoint follower, not machine learning; it can look "too good" at the
  route but it is not cheating (same controller, same battery rules).
- The level geometry is axis-aligned boxes; there are no slopes and no curved surfaces to walk on.
- Audio is synthesised, so there is no licensed music track and no voice-over.
- On a machine where the browser falls back to software WebGL (for example a remote desktop session),
  the game still works but feels slow and the demo takes longer in wall-clock time.
- Requires a browser with WebGL enabled. If WebGL is off, the menu shows a startup message instead of
  the game.

---

## 8. Folder contents

```
w05_3d_game/
├── index.html          page shell: canvas, HUD, menu / pause / end screens, audio bar
├── styles.css          UI styling (HUD, screens, audio control)
├── serve.mjs           zero-dependency local static server (node serve.mjs)
├── package.json        dependency manifest: three 0.180.0
├── package-lock.json   lockfile for the manifest above
├── README.md           this file
├── src/
│   ├── main.js         bootstrap: builds HUD/audio/game, friendly WebGL error
│   ├── config.js       all tunable numbers (speed, battery, camera, demo timing)
│   ├── game.js         state machine, input, chase camera, run loop, win/fail
│   ├── world.js        generated level: platforms, rocks, beacon, cores, sentries, sky, FX
│   ├── player.js       robot model, platformer controller, step-up, animation
│   ├── demo.js         scripted demo route + bot that drives the real controller
│   ├── hud.js          DOM HUD and screen helpers, audio control binding
│   └── audio.js        Web Audio synthesis: sfx, ambient pad, proximity hum
└── vendor/
    ├── three.module.js       Three.js r180 ES module build (MIT)
    ├── three.core.js         matching Three.js core module (MIT)
    └── THREE-LICENSE.txt     Three.js MIT licence text
```

Optional developer hook: `window.coreRun.debugState()` returns the current state (used by the group's
automated check). It does not affect play.

---

## 9. Credits, assets and AI help

- **Three.js r180** — MIT licence, vendored unmodified in `vendor/`, licence text included.
- **All 3D models, textures, sky, particles and sound** are generated in code at runtime by the group,
  with AI assistance during development. No external art, audio, font or model files are used, and no
  third-party service is contacted at runtime.
- **AI help disclosure:** the game was built with an AI coding agent (DeepSeek Harness, `deepseek-flash`
  model). The group set the game concept and requirements, reviewed every change, ran the game after
  each change and decided what to keep. Details, a representative prompt and what was checked are in
  the group report `W05_GroupID.md`.
- No secrets, passwords or access tokens are included in this folder.
