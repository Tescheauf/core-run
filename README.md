# Core Run — Sky Vault

A short, complete 3D game that runs in a browser. It is the group's **Week 05** game
(`w05-game`), reused unchanged for the **Week 07** assignment: publish it, explore the
deployment pipeline and contribute through reviewed pull requests.

- **Playable site:** <https://tescheauf.github.io/core-run/>
- **Source:** this repository, branch `main`
- **Stack:** plain HTML, CSS and JavaScript ES modules + Three.js r180 (vendored, no build step)
- **Size:** about 2 MB of files, no backend, no accounts, no network requests at runtime

> Detailed Week 05 notes (long version of the rules, audio design, demo mode)
> are kept in [`docs/week05-guide.md`](docs/week05-guide.md).

---

## 1. What the game is

<!-- owner: 陈宣廷 (@chaojidafanshu) — PR 1, section "what the game is" -->

You are a courier robot whose power cell is failing. Five energy cores are scattered across a
floating sky vault. Collect all five and carry them back to the beacon in the middle of the hub
before the battery runs out. Sentry drones patrol the outer lanes and drain your battery on contact.

One level, roughly 1.5–3 minutes for a first successful run.

**Win:** collect 5/5 cores, then step into the beacon ring in the hub.
**Fail:** the battery reaches 0% before you get back.

TODO(陈宣廷): add one or two sentences in your own words about what a player actually does
and what makes the run tense, then delete this TODO line.

## 2. Controls

<!-- owner: 李泽厚 (@lizh00033) — PR 2, section "controls" + "if it does not run" -->

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / arrow keys | Move (camera-relative) |
| `Space` | Jump |
| `Shift` | Sprint (drains the battery faster) |
| Left-drag mouse | Look around |
| `Q` / `E` | Turn the camera without the mouse |
| Mouse wheel | Zoom |
| `Esc` / `P` | Pause / resume |
| `R` | Restart the run |
| `M` | Mute / unmute |

TODO(李泽厚): check this table against the game you actually played — fix any row that is wrong
and add one row or note for something the table misses (for example the pause menu, or what
happens when you fall off the vault).

## 3. Sound and mute

<!-- owner: 黄肖然 (@Yan10050420) — PR 3, section "sound" + "known limits" -->

All audio is synthesised in the browser with the Web Audio API — there are no audio files and
nothing is downloaded. Footsteps, jump, landing, core pick-up, beacon activation, sentry hit,
low-battery warning, a proximity hum near drones, ambient pad, and win / fail stings.

- Volume slider and mute button: bottom-right corner, on the menu and in game. The slider value
  is remembered in `localStorage`.
- `M` toggles mute at any time and a short toast shows the state.
- Browsers block audio until the first click or key press, so sound starts when you press
  **Start Run**.

## 4. Run it on your own computer

The game is plain ES modules, so it must be served over `http://`; double-clicking `index.html`
gives a blank page because browsers block ES modules from `file://`.

```bash
# Node.js 18 or newer (no npm install needed)
node serve.mjs
# then open http://127.0.0.1:5173/

# or Python 3
python -m http.server 5173
```

Port already in use: `$env:PORT=8123; node serve.mjs` (PowerShell) or
`PORT=8123 node serve.mjs` (macOS / Linux).

## 5. How the site is published

<!-- owner: 余孟哲 (@Tescheauf) — PR 5, section "how the site is published" + "credits" -->

- Host: **GitHub Pages**, published straight from **branch `main`, folder `/` (root)**.
  Pages serves `index.html` from the repository root, so one commit on `main` is both the
  source and the published site.
- No build step and no backend: the files in this repository *are* the published files.
  Three.js is vendored in `vendor/`, and every link in `index.html` is relative
  (`./styles.css`, `./vendor/three.module.js`), so the site also works under the
  `/core-run/` sub-path of a project page.
- `.nojekyll` is committed so Pages serves the files as they are instead of running them
  through Jekyll.
- To publish a change: push (or merge a pull request) to `main`. Pages rebuilds the site and
  the run appears under **Actions → pages build and deployment**.
- Turning it on for the first time: **Settings → Pages → Source: Deploy from a branch →
  Branch: `main` / `(root)` → Save**.
- Local preview and the live site use the same files, so "works locally" and "works online"
  only differ by the URL prefix.

TODO(余孟哲): add the exact URL you got, the date you first deployed, and one sentence about
what you had to check before the site worked.

## 6. Known limits

<!-- owner: 黄肖然 (@Yan10050420) — same PR 3 -->

- One level only; no extra stages.
- Keyboard + mouse only: no touch controls, no gamepad, no mobile layout.
- No save file, no leaderboard, no networking; refreshing loses the run.
- The demo bot is a scripted waypoint follower, not machine learning.
- Level geometry is axis-aligned boxes: no slopes, no curved surfaces.
- Audio is synthesised, so there is no music track and no voice-over.
- Needs a browser with WebGL enabled; on a machine that falls back to software WebGL
  (for example a remote desktop session) the game still works but feels slow.
- The site is a project page (`/core-run/`), so the root domain is not the game.

TODO(黄肖然): confirm these against the live site and add any limit you found that is missing.

## 7. CI/CD exploration note

<!-- owner: 马煜凯 (@jm08123456) — PR 4. NO AI: write this note from what you personally saw
     in the Actions tab. Do not use AI to write, translate, rewrite or polish it. -->

TODO(马煜凯): one short note (10–15 lines) with:
(a) which deployment run and source commit you inspected (link or run number),
(b) what triggered it and the steps you saw from trigger → checks → published files → result,
(c) which steps were automatic and which were manual,
(d) one check that actually ran (or none), and
(e) one useful check that is missing, and why it would matter for this game.

## 8. Credits, assets and AI help

<!-- owner: 余孟哲 (@Tescheauf) — same PR 5 -->

- **Three.js r180** (MIT licence) is vendored unmodified in `vendor/`, with the licence text in
  `vendor/THREE-LICENSE.txt`.
- **All other art, sky, particles and sound** are generated in code; no external models,
  textures, fonts, music or sound files are used, and no third-party service is contacted at
  runtime.
- **AI help during development (Week 05):** the game was built with an AI coding agent
  (DeepSeek Harness, `deepseek-flash`). The group set the concept and rules, reviewed every
  change, played the game after each change and decided what to keep.
- **AI help for this repository (Week 07):** AI helped with the publishing operations and with
  drafting the documentation sections above; the group checked the result against the live site.
  The pull-request history shows what each member changed and reviewed.
- No secrets, passwords or access tokens are in this repository.

## 9. Contributors

Each member's role below was drafted from the group chat and confirmed by that member during the
Week 07 verification step; the pull requests show the documentation change each member made.

| Name | GitHub | Actual work / role |
| --- | --- | --- |
| 余孟哲 | [@Tescheauf](https://github.com/Tescheauf) | Game design and controller tuning (Week 05); publisher and reviewer for Week 07 |
| 陈宣廷 | [@chaojidafanshu](https://github.com/chaojidafanshu) | TODO — confirm your Week 05 work and your Week 07 documentation section |
| 李泽厚 | [@lizh00033](https://github.com/lizh00033) | Play-testing and bug checks (Week 05); TODO Week 07 |
| 黄肖然 | [@Yan10050420](https://github.com/Yan10050420) | Sound and HUD review (Week 05); TODO Week 07 |
| 马煜凯 | [@jm08123456](https://github.com/jm08123456) | TODO — confirm your Week 05 work and your Week 07 documentation section |

Publishing the game does not make any single member the author of it.
