# Agent guide

This file is for AI coding agents, and people, working on Armature's code. To build scenes with Armature, read [skill/SKILL.md](skill/SKILL.md) instead.

Read [README.md](README.md) for what Armature does, and [docs/architecture.md](docs/architecture.md) for how it fits together, before your first change.

## Commands

| Task | Command |
|---|---|
| Install | `npm ci --ignore-scripts` (no install scripts are needed) |
| Put the commit checks in place, once per copy | `npm run hooks` |
| Build the page runtime | `npm run build` (writes `dist/page/`) |
| Type check | `npm run typecheck` |
| Tests | `npm test` (builds first; the browser tests run one at a time) |
| One test file | `node --test test/<name>.test.ts` |
| Keep private things out | `npm run hygiene` |
| Audit | `npm run audit` (fails on a vulnerability of any severity; it asks the npm registry) |
| Everything before a pull request | `npm run check` (type check, hygiene, tests, then the audit; about ten minutes) |
| What programs say that the kit does not know | `node scripts/survey.ts <programs or folder>` (plain Node, no browser: words refused and what was put right, the most frequent first) |
| Acceptance scenes | `npm run acceptance` (`-- --set layouts`, `claims`, `motion`, `cameras` or `fidelity` for the others; evidence goes to `.artifacts/`) |
| Modelling benchmark | `node scripts/bench.ts refs`, then `serve`, `snap`, `sheet`; see [docs/evaluation.md](docs/evaluation.md) |
| Calibration models | `node scripts/fetch-calibration.ts` (downloads about 38 MB of CC0 models into `.armature/calibration/`; `--check` verifies them without the network) |
| Reference book | `node scripts/cookbook.ts` (writes `src/shared/cookbook.ts` from `book/`; `--check` verifies it) |
| Ported scenes | `node scripts/port-primitive.ts` (writes `test/acceptance/fidelity/ported/` from `primitive/`; `--check` verifies it) |
| Round table | `node scripts/calibrate-round.ts` (measures `src/page/geo/round-table.json`; `--check` verifies it; run it again after changing the edge-radius measure) |
| How faces differ | `node scripts/fit-faces.ts <folder>` (writes `src/page/people/faces.json` from the body that comes with Anny, which is not kept here) |
| The app | `node bin/armature.ts app` (its own window; `--no-window` prints the address) |
| Command line | `node bin/armature.ts help` |

## Where things live

| What | Where |
|---|---|
| Runs in Node: browser, sessions, tools, driver, exports | `src/host` |
| Bundled by esbuild and run in the browser: SDK, measures, checks, solvers | `src/page` |
| Shared by both; imports nothing tied to either | `src/shared` |
| The geometry kit, `arm.sdk.geo`; every Manifold call goes through `manifold.ts` | `src/page/geo` |
| The describing calls: animals `life`; birds, fish and insects `wings`; people `people`; land and plants `nature`; rooms, buildings and streets `places`; objects and vehicles `things` | `src/page/<family>` |
| The kit itself, for any scene; the search for cameras, light and free values; the rules for described scenes, class by class, each file on top of the one before | `src/page/sdk.ts`, `src/page/search.ts`, `src/page/rules` |
| A described build, step by step; the form of each object, in a request of its own | `src/host/described.ts`, `src/host/forms.ts` |
| The pages a model reads for it, one for each family | `src/shared/describe.ts` |
| The reference book: what a build looks lines up in, and its source | `src/shared/cookbook.ts`, `book/` |
| The describing calls in full, a page for each kind of thing; what a model reads of them is shorter | `docs/calls`, `src/shared/describe.ts` |
| The app: server, scenes, movements read from films, Armature files, model connections; its window is plain modules served as they are | `src/app`, `src/app/web` |
| The evaluation and its briefs | `src/eval`, `eval` |
| Reference pages and worked examples a model reads | `src/shared/docs.ts` |
| Tests and acceptance scenes | `test`, `test/acceptance` |

## Stack

Node 22.18 or later, which runs TypeScript directly by stripping types, so use erasable syntax only. three 0.187.0, three-mesh-bvh 0.10.0 with the patch in `vendor/three-mesh-bvh-0.10.0-patch`, Rapier deterministic 0.21.0, Playwright 1.65.1 and `@modelcontextprotocol/server` 2.4.0. Manifold 3.5.5 is kept in `vendor/manifold-3d-3.5.5`, not installed from npm.

The browser is chosen in this order: `ARMATURE_BROWSER` (a path), Playwright's own Chromium if installed, the Chrome for Testing build in Puppeteer's cache, then the system Chrome. Every run records the browser version and the graphics renderer.

## Standing rules

### How scenes are built

- **Teach, never hand over.** Better scenes come from the model modelling better. No function returns a finished subject, Armature ships no ready-made models, no check is loosened, and no advice is written to quiet one symptom. A change that helps one brief and no other is not an improvement. What the person brings in themselves, a model or a picture of their own (`src/host/assets.ts`), is theirs to use: no model is offered one that nobody brought.
- **Show it.** Judge a change to modelling by looking at pictures of several briefs before and after, side by side, with their tokens. A passed check or a match score is not proof that a picture is good.
- **Never tune against the held-out briefs** (`eval/modelling/heldout.json` and `heldout-2.json`).
- **A line in the reference book is an example, not a model.** It is a call in the kit's own words, and every number in it can be changed. A line goes in after somebody has run it and looked at it, and no line shows a subject of the benchmark (`test/book.test.ts` holds this).
- **What a sentence says is put right by what it says, never by what the subject is.** "Cup on table" moves a cup onto a table; no repair knows a kind of animal, building or machine.
- The worked examples in `src/shared/docs.ts` were run and looked at. Change one only by running it again and looking. `src/shared/pieces.ts` cuts them at their headings, so a changed heading changes in both.
- What a deep build costs is written once, in `src/shared/deep.ts`. Measure it again before changing it.
- Never edit a scene in `test/acceptance/fidelity/ported/` by hand.

### How it measures

- Armature measures the live three.js scene, never the source.
- Animated values are pure functions of time.
- Completion is blocked while a check or a claim fails.

### Paid calls and keys

- No test calls a hosted model: a stand-in `fetch` answers. The driver, the doctor and the critic refuse a model that is not on this machine unless `--allow-hosted` is given. Never add that flag for somebody without asking.
- A key typed into the app lives in memory, and in the macOS Keychain only if the person asks. Never write it to a file, log it, return it to the window or put it in the environment. Tests use a stand-in key store.
- Never read `.env` files or credentials. Refer to keys by variable name.
- In the evaluation, whoever builds never writes the hidden checks, facts or answers, and never votes. That sheet stays outside the repository.

### Packages

- Every version is pinned exactly and comes from the npm registry; `test/policy.test.ts` holds this. The audit allows no known vulnerability. Check the license of a new package, and prefer none.
- A second working copy gets its own `npm ci`, never a link to another `node_modules`.

### What stays out of the repository

- Evidence from runs goes in `.artifacts/`, working state in `.armature/`, and plans and notes in `.internal/`. Git ignores all three.
- `npm run hygiene` refuses keys, addresses, paths on your computer, private folders, workflow files and very large files. It runs on every commit once `npm run hooks` has been run.
- Commits are plain [Conventional Commits](https://www.conventionalcommits.org/), with no trailers and no credit lines for tools.
