# Evaluation

There are two ways to find out whether Armature helps: a benchmark judged by looking at pictures, which gave the figures in the README, and a built-in evaluation that switches Armature's layers on one at a time.

## The benchmark in the README

Fourteen briefs: animals, people, buildings, products, a car, a lake and a room. Ten are a fixed set. The other four were held out: written before the changes they judge, and not looked at until every build was done.

Each brief was built six ways, by Claude Haiku 5.5 and Claude Sonnet 5.6:

- **Without Armature:** the brief, the reference picture if there is one, and the rules of the page. One reply, taken as it came.
- **Ordinary build:** Armature's guided build.
- **Deep build:** the same with more first versions and more rounds.

All 84 pictures were taken again at one shape per brief and put on sheets under letters, in a random order. Two fresh AI judges marked each from 0 to 10 without knowing what made it. They never differed by more than one mark.

| Average mark | Without Armature | Ordinary build | Deep build |
|---|---|---|---|
| Haiku 5.5 | 2.0 | 3.3 | 3.6 |
| Sonnet 5.6 | 7.2 | 7.6 | 7.8 |

**How far to trust it**

- Most pictures are single runs. On five briefs, Haiku's builds with Armature are the middle one of three. One lucky or unlucky run can move an average: without the horse, which lost its body when Sonnet worked alone, Sonnet's plain and ordinary builds are level.
- The judges are AI models, not people.
- The models ran as agents inside Claude Code, through Armature's own driver and questions. Prices are worked out from their tokens, not from a bill.

The [showcase](https://github.com/Kinggoz18/armature-showcase) has every picture, scene, mark and program.

### Run it yourself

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
