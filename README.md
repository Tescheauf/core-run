# Core Run — Sky Vault

A short, complete 3D game that runs in a browser. It is the group's **Week 05** game
(`w05-game`), reused unchanged for the **Week 07** assignment: publish it reproducibly and
look at what the deployment pipeline actually checks.

- **Playable site:** <https://tescheauf.github.io/core-run/> (published by GitHub Pages)
- **Source:** this repository, branch `main`
- **Stack:** plain HTML, CSS and JavaScript ES modules + Three.js r180 (vendored, no build step)
- **Size:** about 2 MB, no backend, no accounts, no network requests at runtime
- Detailed Week 05 notes: [`docs/week05-guide.md`](docs/week05-guide.md)

---

## 1. What the game is

You are a courier robot whose power cell is failing. Five energy cores are scattered across a
floating sky vault. Collect all five and carry them back to the beacon in the middle of the hub
before the battery runs out. Sentry drones patrol the outer lanes and drain your battery on contact.

One level, roughly 1.5–3 minutes for a first successful run.

- **Win:** collect 5/5 cores, then step into the beacon ring in the hub.
- **Fail:** the battery reaches 0% before you get back.

## 2. Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / arrow keys | Move (camera-relative) |
| `Space` | Jump |
| `Shift` | Sprint (drains the battery faster) |
| Left-drag mouse | Look around |
| `Q` / `E` | Turn the camera without the mouse |
| Mouse wheel | Zoom |
| `Esc` / `P` | Pause / resume (the run timer stops while paused) |
| `R` | Restart the run |
| `M` | Mute / unmute |

## 3. Sound and mute

All audio is synthesised in the browser with the Web Audio API — there are no audio files and
nothing is downloaded. Footsteps, jump, landing, core pick-up, beacon activation, sentry hit,
low-battery warning, a proximity hum near drones, an ambient pad, and win / fail stings.

- Volume slider and mute button: bottom-right corner, on the menu and in game. The slider value
  is remembered in `localStorage`.
- `M` toggles mute at any time and a short toast shows the state.
- Browsers block audio until the first click or key press, so sound starts when you press
  **Start Run**.

## 4. Run it on your own computer

The game is plain ES modules, so it must be served over `http://`. Double-clicking `index.html`
gives a blank page, because browsers block ES modules from `file://`.

```bash
# Node.js 18 or newer, no npm install needed
node serve.mjs          # then open http://127.0.0.1:5173/

# or Python 3
python -m http.server 5173
```

Port already in use: `$env:PORT=8123; node serve.mjs` (PowerShell) or
`PORT=8123 node serve.mjs` (macOS / Linux).

## 5. How the site is published

- Host: **GitHub Pages**, one shared site for the whole group. Teammates do not deploy their forks.
- Source: **branch `main`, folder `/` (root)**, set once in Settings → Pages. The files in this
  repository are the published files: no build step, no backend. Three.js is vendored in
  `vendor/`, and every link in `index.html` is relative, so the game also works under the
  `/core-run/` sub-path of a project page.
- Deployment: every push to `main` triggers GitHub's generated `pages build and deployment`
  workflow, which packages the branch and deploys it. That run is the deployment record.
- Checks: a separate GitHub Actions workflow [`.github/workflows/checks.yml`](.github/workflows/checks.yml)
  runs on every push and pull request — `node --check` on every ES module, then a check that every
  local file referenced by `index.html` (`./styles.css`, `./vendor/three.module.js`, …) exists.
- `.nojekyll` is committed so the files are served as they are, without Jekyll processing.
- Local preview and the live site use the same files; only the URL prefix differs.
- Publishing a change: push or merge into `main`; Pages rebuilds automatically and the run appears
  under **Actions → pages build and deployment**.

## 6. Known limits

- One level only; no extra stages.
- Keyboard + mouse only: no touch controls, no gamepad, no mobile layout.
- No save file, no leaderboard, no networking; refreshing loses the run.
- The demo bot is a scripted waypoint follower, not machine learning.
- Level geometry is axis-aligned boxes: no slopes, no curved surfaces.
- Audio is synthesised, so there is no music track and no voice-over.
- Needs a browser with WebGL enabled; on a machine that falls back to software WebGL (for
  example a remote desktop session) the game still works but feels slow.
- The site is a project page (`/core-run/`), so the domain root is not the game.

## 7. CI/CD: what this pipeline does and does not check

Two separate things happen on a push to `main`:

1. **CI** — the `Checks` workflow (`checks.yml`) starts on the push: JavaScript syntax check of
   every module, then the asset-reference check. Result: pass or fail on the commit itself.
2. **CD** — Pages' generated `pages build and deployment` workflow starts on the same push:
   it packages the branch contents and deploys them to the live URL. Result: the site is updated.
3. A green deployment only means the files were published. The two workflows are independent: a
   successful deployment would still happen even if a runtime error existed, and a failing check
   does not stop deployment, because Pages publishes from the branch, not from the workflow.

What nothing checks: whether the deployed page actually loads in a browser. A runtime error
(canvas, WebGL, audio) is invisible to both workflows, and a missing module is only caught if
`index.html` references it. A useful missing check would be a post-deploy smoke test that
requests the live URL and asserts that `index.html`, `vendor/three.module.js` and `src/main.js`
all return 200 and that the page contains the game canvas. Deployment success alone does not
prove correct gameplay.

The group's own record of the deployment run it inspected (run link, source commit, what was
automatic and what was manual) is in the submitted Week 07 group report.

## 8. Credits, assets and AI help

- **Three.js r180** (MIT licence) is vendored unmodified in `vendor/`, with the licence text in
  `vendor/THREE-LICENSE.txt`.
- **All other art, sky, particles and sound** are generated in code; no external models,
  textures, fonts, music or sound files are used, and no third-party service is contacted at
  runtime.
- **AI help during development (Week 05):** the game was built with an AI coding agent
  (DeepSeek Harness, `deepseek-flash`). The group set the concept and rules, reviewed every
  change, played the game after each change and decided what to keep.
- **AI help for this repository (Week 07):** AI helped with the publishing operations (repository
  layout, the Actions workflow, the Pages settings) and drafted the documentation sections in
  this README; the publisher checked them against the live site. Reviewer comments, the CI/CD
  observation record and every member's learning summary were written by the members themselves,
  not by AI.
- No secrets, passwords or access tokens are in this repository.

## 9. Contributors

Roles below come from the Week 05 group report (each member's own record of what they did).
Publishing the game does not make any single member the author of it.

| Name | GitHub | Actual work |
| --- | --- | --- |
| 余孟哲 | [@Tescheauf](https://github.com/Tescheauf) | Game design and controller tuning (Week 05); publisher and reviewer for Week 07 — repository, Actions workflow, publishing |
| 陈宣廷 | [@chaojidafanshu](https://github.com/chaojidafanshu) | Week 05 group member |
| 李泽厚 | [@lizh00033](https://github.com/lizh00033) | Play-testing and bug checks (Week 05) |
| 黄肖然 | [@Yan10050420](https://github.com/Yan10050420) | Sound and HUD review (Week 05) |
| 马煜凯 | [@jm08123456](https://github.com/jm08123456) | Week 05 group member |

The Week 07 documentation pull requests from the four non-publisher members did not get merged
before the submission deadline; the group report records that honestly as an unresolved issue.
