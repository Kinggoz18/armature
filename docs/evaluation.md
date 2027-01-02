# Evaluation

There are two ways to find out whether Armature helps: a benchmark judged by looking at pictures, which gave the figures in the README, and a built-in evaluation that switches Armature's layers on one at a time.

## The benchmark in the README

Nine sentences, written by a separate helper and not read by anybody working on Armature until the code was fixed: animals, a person at work, a place, an object, and three in which something moves. Four models built each of them twice on 26 December 2026, with what is now version 0.2:

- **Without Armature:** the sentence and the rules of the page. One reply, taken as it came.
- **With Armature:** an ordinary build. Haiku 4.5 and Sonnet 4.6 described the scene and the kit built it; Sonnet 5.6 and Opus 5.6 modelled everything themselves and used Armature to look and to measure.

The strong models could think for up to 8,000 tokens a reply both ways, the small ones for 8,000 without Armature and 3,000 with it. All 71 pictures were put under letters in a random order, and an AI judge marked each from 0 to 10, in half steps, without knowing what made it. Where something was to move, the judge saw six moments in their order. A page that did not run got 0; there was one, without Armature.

| Average mark, nine sentences | Without Armature | With Armature | Seconds without | Seconds with |
|---|---|---|---|---|
| Haiku 4.5 | 1.5 ($0.03) | **3.4** ($0.08) | 27 | 437 |
| Sonnet 4.6 | 2.2 ($0.22) | **3.5** ($0.36) | 167 | 715 |
| Sonnet 5.6 | 7.3 ($0.26) | **7.6** ($0.43) | 148 | 370 |
| Opus 5.6 | 7.5 ($0.88) | **8.3** ($1.53) | 340 | 554 |

Of the 36 pairs Armature's was the better picture in 30 and the worse in 4; 2 were even.

**Four more sentences came with a film**, and something in them was to move like the body in it: an antelope like a galloping hound, a rhinoceros like a walking elephant, a stone gargoyle like a woman who serves at tennis, a diver like somebody walking. Without Armature a model got the film as a row of pictures, with it the movement that had been read from it. The judge saw the film beside the sheets.

| Average mark, four sentences | Without Armature | With Armature |
|---|---|---|
| Haiku 4.5 | 1.3 | **4.0** |
| Sonnet 4.6 | 2.1 | **4.3** |
| Sonnet 5.6 | 6.3 (one page did not run) | **7.9** |

**Deep builds.** The two small models built the same nine sentences once more with `--deep`. A new judge marked ordinary and deep builds side by side, again without knowing which was which:

| Average mark | Ordinary | Deep | Seconds, ordinary | Seconds, deep |
|---|---|---|---|---|
| Haiku 4.5, nine scenes | 3.4 ($0.08) | **4.1** ($0.15) | 437 | 494 |
| Sonnet 4.6, eight scenes | 3.6 ($0.37) | **4.2** ($0.60) | 736 | 762 |

A deep build helps a little and not every time: 9 of the 17 scenes got better, 6 got worse and 2 stayed even. The ninth scene of Sonnet 4.6 never ran. It gave an animal its place with two numbers, which Armature took for a place to the side and a height, and eleven versions failed on that. It has been mended since; the scene was not built again. The three sentences in which something moves were marked by a second judge: the first one had seen pictures without what Armature sets going by itself, such as the wheel of a mill.

**How far to trust it**

- Every scene was built once, and nine sentences are few. One lucky or unlucky run can move an average.
- The judge is an AI model, not a person, and it looked at pictures and at moments, not at films.
- Marks of different judgings can't be compared with each other: beside stronger pictures the same picture gets less.
- Eight of the 22 scenes by the strong models, those with a film included, had so many leaves, blades and needles that Armature could not measure them. The models went on without its numbers. That has been put right since, and the scenes were not built again.
- The computer was busy with other work, so the times with Armature are too long. The day before, the same models took 190 to 470 seconds.
- The models ran as agents inside Claude Code, through Armature's own driver. Prices are worked out from their tokens, not from a bill.

## The benchmark before it, 25 December 2026

Nine other sentences, the same four models and the same way of testing: animals, a person at work, a machine, a place, objects. All 72 pictures were marked by one judge:

| Average mark, nine sentences | Without Armature | With Armature | Seconds without | Seconds with |
|---|---|---|---|---|
| Haiku 4.5 | 1.6 ($0.03) | **3.3** ($0.07) | 32 | 190 |
| Sonnet 4.6 | 2.1 ($0.18) | **3.4** ($0.24) | 137 | 216 |
| Sonnet 5.6 | 6.6 ($0.26) | **8.1** ($0.39) | 166 | 297 |
| Opus 5.6 | 6.8 ($0.84) | **7.7** ($1.24) | 328 | 470 |

Of the 36 pairs Armature's was the better picture in 26 and the worse in 5; 5 were even.

Two builds of the strong models lost a round to a fault of Armature's own, which has been put right since.

## Version 0.3 beside 0.2

Two blind tests, both with helpers standing in for Haiku 4.5 and Sonnet 4.6. Each build had one first version and no look at its picture, less than the app gives, so these marks can't be compared with those above.

**30 December 2026**, before people's faces and models of your own were added: fifteen sentences. A person who marked the pictures saw no clear change (about 4.8 before, 4.7 after). An AI judge saw the physics scenes get better.

**2 January 2027**, five new sentences written by a helper that knew nothing of Armature, each built once by each model with each version. Two AI judges, Opus 5.6 and Sonnet 5.6, marked the ten pairs, one of them with every pair the other way round.

| Mean of both judges, of 10 | 0.2 | 0.3 |
|---|---|---|
| Haiku 4.5 | 3.5 | 3.9 |
| Sonnet 4.6 | 4.2 | 3.9 |

Both judges preferred 0.3 in five pairs and 0.2 in four, and were split on one. We had said beforehand that fewer than eight of ten was no clear result.

Then the same twenty programs were drawn with both versions. Fifteen gave the same picture. Four of the other five were the one scene with a person in it. So most of the differences came from what the models happened to write, and little of what is new in 0.3 shows in a scene made from one ordinary sentence. One picture in this test was empty; the fault behind it is as old as 0.2, and was mended after the marks were in.

## The first benchmark of this kind, 24 December 2026, version 0.1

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
- The scenes were made with version 0.1. Repairs made since then are not in the marks.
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

## People as judges

People can mark the same pictures, blind, on the scale the AI judge uses. Write a list: `{"title": "...", "scenes": [{"id": "s1", "sentence": "...", "pictures": [{"file": "a.png", "from": "before", "ai": 4.5}]}]}`. A file is looked for beside the list, one that is missing is shown as a scene that did not run, and `ai` may be left out. Then `node scripts/blind.ts make list.json sheets` writes `sheets/sheet.html`, one file with every picture inside it under shuffled letters, and `sheets/key.json`, which says which letter is which. Send the sheet and keep the key. Each person marks every picture from 0 to 10 in half steps and sends back the marks file that the page makes. `node scripts/blind.ts score sheets marks-one.json marks-two.json` then prints, for each person, the average mark of each `from` beside the AI's, how often they put two pictures of one scene in the same order as the AI, and how far their marks are from its marks.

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
