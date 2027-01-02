# Changelog

What each version brought. What is missing and what comes next is in the [to-do list](ROADMAP.md).

## 0.3.0, 2 January 2027

You can bring in models and pictures of your own, people no longer look alike, and many things that went wrong without a word are mended.

**Scenes that small models make from a sentence are not better overall than with 0.2.** We tested it blind twice, with Haiku 4.5 and Sonnet 4.6, and saw no clear gain either time. Strong models were not tested again. [How it was measured](docs/evaluation.md#version-03-beside-02).

**Models of your own**

- Bring in a 3D model (GLB, glTF, FBX, OBJ, STL, PLY) or a picture, from the app, the command line or an MCP client. A model can place it, paint it, reshape it, cut it, pose it and play its clips.
- One without bones can be given some. For a person who stands upright the joints are found.

**People**

- Everybody has a face of their own: the shape of the head, nose, mouth, chin, cheeks, ears and brows differ from one name to the next, as they do between people. Before, all were near kin.
- `heritage` says where somebody's forebears lived (`'asian'`, `'Korean'`, or shares of them). What you ask of a face is kept as you asked it.
- How faces differ is measured on MakeHuman's body, as it comes with [Anny](https://github.com/naver/anny) (CC0).

**What you asked for stays**

- A correction that leaves out something you asked for, makes it far larger or smaller than it was said, or stops what was to move is told to the model as a fault.
- A correction that fails halfway leaves nothing behind in the scene.
- A teapot pours from the end of its spout into the cup. A flag or a sheet in the wind is not pressed flat. An animal puts its head down to what it eats from the ground. An animal with a mane has hooves and a soft muzzle when nobody says what feet it has, and not a dog's nose.

**Small models**

- Parts of a hand-built thing that lie wrong or are buried inside it are turned, layered or brought out.
- More of what a sentence names moves: parts of hand-built things, falling and rolling things, rain, snow and leaves, rising steam, swinging doors, flags and washing in the wind, a glass being filled.
- Somebody who runs past the end of their way follows the ground, and is not called floating between two steps.

**Physics**

- Baked physics takes weight, friction, bounce and gravity, from what a thing is made of if you like, plus ropes and springs. Cloth can be baked in the wind.
- Things can hang on a rope and swing. On the Moon they fall slower.

**Closer up**

- Wool lies in close curls, long hair in fine strands, and more animals have whiskers.
- Eyes have lids, lashes and a wet rim. Animals have nostrils and a mouth line.

**For games**

- A GLB file holds each movement as its own clip, on a skeleton: idle, walk, run and the rest.

**Fixes**

- A thing put on something with no flat place on it, such as a cake on a sloping plate, could be moved a thousand metres down, and the picture was empty. Version 0.2.0 has this fault.
- An empty picture is mended up to three times and not once. If it stays empty, the app and the command line say so.
- The app no longer stops at the start when the Keychain answers very quickly.
- In scenes that small models build, things that fall, bounce or swing move from where they were said. They moved from twice as far, so a falling thing never landed; version 0.2.0 has this fault.
- Somebody sent along a way that runs through a house is walked past it, not over its roof.
- In a room, a picture of something that moves takes in all of where it goes: a bouncing ball stays in it.

**Checks**

- A move is given in the space the thing is placed in, too, where a group is turned or scaled.
- What stands on something that has to move is told what follows, so two corrections don't undo each other.

**Testing**

- People can mark pictures blind, and their marks are scored beside the AI judge's.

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
