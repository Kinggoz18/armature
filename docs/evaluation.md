# Evaluation

There are two ways to find out whether Armature helps: a benchmark judged by looking at pictures, which gave the figures in the README, and a built-in evaluation that switches Armature's layers on one at a time.

## The benchmark in the README

Nine sentences, written by a separate helper and not read by anybody working on Armature until the code was fixed: animals, a person at work, a machine, a place, objects. Four models built each of them twice on 25 December 2026:

- **Without Armature:** the sentence and the rules of the page. One reply, taken as it came.
- **With Armature:** an ordinary build. Haiku 4.5 and Sonnet 4.6 described the scene and the kit built it; Sonnet 5.6 and Opus 5.6 modelled everything themselves and used Armature to look and to measure.

The strong models could think for up to 8,000 tokens a reply both ways, the small ones for 8,000 without Armature and 3,000 with it. All 72 pictures were put under letters in a random order, and an AI judge marked each from 0 to 10, in half steps, without knowing what made it. A page that did not run got 0; there was one, without Armature.

| Average mark, nine sentences | Without Armature | With Armature | Seconds without | Seconds with |
|---|---|---|---|---|
| Haiku 4.5 | 1.6 ($0.03) | **3.3** ($0.07) | 32 | 190 |
| Sonnet 4.6 | 2.1 ($0.18) | **3.4** ($0.24) | 137 | 216 |
| Sonnet 5.6 | 6.6 ($0.26) | **8.1** ($0.39) | 166 | 297 |
| Opus 5.6 | 6.8 ($0.84) | **7.7** ($1.24) | 328 | 470 |

Of the 36 pairs Armature's was the better picture in 26 and the worse in 5; 5 were even.

**How far to trust it**

- Every scene was built once, and nine sentences are few. One lucky or unlucky run can move an average.
- The judge is an AI model, not a person, and it looked at pictures, not at how things move.
- Marks of different judgings can't be compared with each other: beside stronger pictures the same picture gets less.
- Two builds of the strong models lost a round to a fault of Armature's own, which has been put right since.
- The models ran as agents inside Claude Code, through Armature's own driver. Prices are worked out from their tokens, not from a bill.

## The benchmark before it, 24 December 2026

Twelve sentences, written by a separate helper and not read by anybody working on Armature until the first scenes were built. Each was built twice by a model:

- **Without Armature:** the sentence and the rules of the page. One reply, taken as it came. The model could think first.
- **With Armature:** an ordinary build, in which the models were asked to answer without long thinking.

Claude Haiku 4.5 and Claude Sonnet 4.6 built all twelve. Claude Sonnet 5, Sonnet 5.6 and Opus 5.6 built the first five. The pictures were put under letters in a random order, and an AI judge marked each from 0 to 10, in half steps, without knowing what made it.

There were two judgings. In the second, all five models' pictures of the five sentences were marked side by side:

| Average mark, five sentences | Without Armature | With Armature |
|---|---|---|
| Haiku 4.5 | 1.0 ($0.03) | **2.8** ($0.09) |
| Sonnet 4.6 | 2.7 ($0.19) | **3.5** ($0.29) |
| Sonnet 5 | 2.3 ($0.27) | **3.4** ($0.19) |
| Sonnet 5.6 | **7.6** ($0.26) | 6.4 ($0.49) |
| Opus 5.6 | **7.8** ($0.85) | 6.5 ($1.16) |

In the first, the two older models' pictures of all twelve sentences:

| Average mark, twelve sentences | Without Armature | With Armature |
|---|---|---|
| Haiku 4.5 | 1.6 (eleven scenes; one page didn't run) | 4.2 |
| Sonnet 4.6 | 3.2 | 5.1 |

**How far to trust it**

- Every scene was built once. One lucky or unlucky run can move an average, and five sentences are few.
- The judge is an AI model, not a person. The same pictures of the older models mostly got less in the second judging, beside stronger ones, so marks of the two judgings can't be compared with each other.
- Inside Armature the models answered without long thinking. That may hold the strongest ones back.
- The scenes were made with one version of 24 December 2026. Repairs made since then are not in the marks.
- The models ran as agents inside Claude Code, through Armature's own driver. Prices are worked out from their tokens, not from a bill.

The [showcase](https://armature-showcase.pages.dev/) has every picture, scene, mark and program.

### Run it yourself

The tools for this are in the repository, with a set of fourteen briefs of its own.

```sh
node scripts/fetch-calibration.ts
node scripts/bench.ts refs
node scripts/bench.ts serve --run mine --dir ../builds --only quadruped,product
node scripts/bench.ts snap --run mine
node scripts/bench.ts sheet --runs mine
```

1. The first two lines fetch the free models (about 38 MB) and make reference pictures from them.
2. `serve` starts Armature's own driver for each brief and makes a folder for it in `../builds`. No model is called. Give any agent a folder and it plays the model, through the small program `./arm` it finds there.
3. `snap` saves the picture each build ended on, with its tokens and minutes.
4. `sheet` puts the pictures of one or more runs side by side.

Leave out `--only` for all the briefs, and add `--deep` for deep builds or `--tag=-2` for a repeat. The briefs are in `eval/modelling/`. `village`, `posed-human` and `landscape` follow pictures that are not ours to give out: put your own in `.armature/bench/refs/` as `<id>.png`, or leave them out. Judge the pictures by eye.

## The built-in evaluation

It answers a different question: which layer earns its cost? Each condition adds one.

| | Condition | What the model gets |
|---|---|---|
| A | One reply | The brief. It writes one page. |
| B | A plain loop | Runs, errors from the console, a screenshot. |
| C | B and the kit | The kit, look presets and reference pages. |
| D | C and the senses | Measurements, probes, views, checks and claims. |
| E | D and the solvers | Solved layout, camera, exposure and free values. |
| F | E and the critic | Fresh eyes on what can't be measured. |

Questions and research before building are a switch on top of E.

| Measure | How it is taken |
|---|---|
| Physical validity | The checks, run afterwards on every result, those made without Armature too |
| Hidden checks | The share of claims that hold and that the model never saw |
| Preference | Blind votes between pairs, in random order. This is the main one. |
| Cost | Tokens, money, minutes, looks and turns |
| Facts | The share of real-world facts the scene gets right |
| Flicker | The share of scenes in which surfaces fight for the same place |
| Sameness | How alike different models' results are |

Preference comes first because conditions D to F are built against Armature's own checks, which would flatter them.

```sh
node bin/armature.ts eval plan --config <file>
```

Then `run`, `project`, `vote`, `machine` and `report`. Start from [eval/config.example.json](../eval/config.example.json). The hidden checks are written by somebody other than the builder and kept outside the repository. The app has the same evaluation as a section of its own.

The full set has not been run on hosted models yet, so there are no results from it to show.
