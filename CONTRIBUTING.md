# Contributing

Thanks for wanting to help. Please read this page before you open a pull request.

Looking for something to do? The [to-do list](ROADMAP.md) has what comes next and what is missing.

## How a change gets in

1. **Open an issue first**, with one of the templates, and wait until it is labelled `accepted`.
2. **Sign the CLA.** Every pull request needs a signed [Contributor License Agreement](CLA.md).
3. **Open the pull request**, link the issue and fill in the template, with the checks you ran.
4. **Review.** Only the maintainer merges.

## What counts as an improvement

A change to how scenes are built has to make a model's own modelling better across subjects. These are not accepted:

- a function that returns a finished subject, or a pack of ready-made models
- advice added to the instructions to quiet one symptom
- a loosened check
- a change that helps one brief and no other

Show it with pictures. Run several briefs before and after, put them side by side, and say what they cost in tokens. `scripts/bench.ts` does this; see [AGENTS.md](AGENTS.md).

## Set up

You need Node.js 22.18 or newer and a Chromium-based browser.

```sh
npm ci --ignore-scripts
npm run hooks
npm run build
node bin/armature.ts help
```

## Before you open a pull request

```sh
npm run check
```

It runs the type check, the hygiene check, every test and the audit, and takes about ten minutes. The browser tests run one at a time. No test calls a paid model: a stand-in answers.

## Rules of the code

- TypeScript that Node runs directly, so erasable syntax only.
- Every package version is pinned exactly, and new packages need a good reason. The audit allows no known vulnerability of any severity.
- Never commit keys, `.env` files or other people's pictures. `npm run hooks` puts a check in place that refuses keys, addresses and paths on your computer at every commit.
- Where there was more than one sensible way, say in the pull request which ones you weighed and why you chose this one.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/), with no trailers and no credit lines for tools.

## Written with AI

That is welcome. You are responsible for every line: run the checks yourself, and say in the pull request which tool helped.
