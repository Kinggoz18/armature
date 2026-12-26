# Changelog

What each version brought. What is missing and what comes next is in the [to-do list](ROADMAP.md).

## 0.2.0, 26 December 2026

In a blind test all four models we tried got better marks with Armature than without it. With version 0.1 the two strongest got worse ones. [How it was measured](docs/evaluation.md).

**Strong models build their own way.** They write the whole scene in three.js and can think first. Armature runs it, shows them the picture and tells them what it measured. Small models still describe a scene and let the kit build it. `--way free` and `--way guided` choose by hand.

**Movement from a film.** Armature reads how a person or a four-legged animal moves in a few seconds of film, and puts it on anything with a body: animals, people, statues, robots made of parts. In the app on the Movements page, on the command line with `armature movement`, and over MCP with `arm_movement`.

**Movement in general**

- Animals have real proportions and walk, trot and run on gaits taken from photographs. An elephant no longer walks like a dog.
- Octopus, squid, jellyfish and starfish move.
- Things fall, topple, roll, bounce and slide.
- People can spin on the spot, and their arms go round their own body and not through it.
- Riders, saddles and whatever a rider holds go along with what they are on.

**Parts for making.** Sizes in millimetres, measured on the finished part against what was asked, with checks for walls and fits, saved as STL or 3MF.

**Measuring**

- Scenes with tens of thousands of copies are measured by a sample.
- Movement in scenes with many parts is checked in seconds, not minutes.

**The app**

- A page of the movements read from your films, with a strip to trim the film.
- The measured sizes of a part, and who does the modelling, at a glance.
- Pictures say whether they are loading or missing.
- A scene that runs is shown even if it couldn't be measured in time. It says "Runs, not measured".

## 0.1.0, 24 December 2026

The first version under the AGPL. A model describes a scene, Armature's kit builds it, measures it and tells the model what to repair. With an app, a command line, an MCP server, and exports as a web page, a JavaScript module and GLB.
