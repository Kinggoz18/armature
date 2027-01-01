# Armature

**[See it live: armature-showcase.pages.dev](https://armature-showcase.pages.dev/)**. Compare every scene with and without Armature, and turn the scenes round.

Armature helps language models build better 3D scenes and models in three.js, from a whole valley to a part for a 3D printer. You write a sentence, or give it a picture, or a film whose movement something is to have. A small model describes the scene and Armature's kit builds it; a strong one models everything itself. Either way Armature runs the program, measures the live scene, and tells the model what is wrong and by how much, so that it can repair it.

It is made for models that struggle to do this alone, such as small hosted models and models on your own computer. It works with any hosted API, any OpenAI-compatible endpoint and local models through Ollama, from an app, the command line, an MCP client or HTTP.

![Two of the nine sentences of the newest test, built by four models without Armature and with it, each picture with its mark](docs/images/results.webp)

## Does it work?

**Yes, for all four models we tested last.** They built the same nine new sentences, once in a single reply of their own and once with Armature: animals, a person at work, a place, an object, and three things that move. An AI judge marked all the pictures from 0 to 10 without knowing what made them. In brackets is the price of a scene.

| Average mark, nine sentences | Without Armature | With Armature |
|---|---|---|
| Haiku 4.5 | 1.5 ($0.03) | **3.4** ($0.08) |
| Sonnet 4.6 | 2.2 ($0.22) | **3.5** ($0.36) |
| Sonnet 5.6 | 7.3 ($0.26) | **7.6** ($0.43) |
| Opus 5.6 | 7.5 ($0.88) | **8.3** ($1.53) |

- **It held twice.** Nine other sentences gave nearly the same: Haiku 4.5 from 1.6 to 3.3, Sonnet 4.6 from 2.1 to 3.4, Sonnet 5.6 from 6.6 to 8.1, Opus 5.6 from 6.8 to 7.7. Over both, Armature's picture was the better one in 56 of 72 pairs and the worse one in 9.
- **Strong models gain since version 0.2.** With version 0.1 they lost by it (Sonnet 5.6 went from 7.6 to 6.4). What changed: they model everything themselves, and Armature gives them eyes and a ruler instead of rules.
- **With a film the gain is larger.** For four sentences that came with one, Haiku 4.5 went from 1.3 to 4.0, Sonnet 4.6 from 2.1 to 4.3 and Sonnet 5.6 from 6.3 to 7.9.
- **Small models gain, and are still far from good.** What they lack is form: a grey block where a washing machine was asked for, a cobbler who sits on his workbench.
- **Not every time.** In the newest test Sonnet 5.6 did better alone on two of the nine, and each small model on one.
- **It takes longer.** Three to eight minutes a scene with it, half a minute to six without.

Every scene was built once, and only Claude models have been tested, so read these as a first indication. [How it was measured](docs/evaluation.md). The [showcase](https://armature-showcase.pages.dev/) has every picture, scene, mark and program ([its code](https://github.com/Kinggoz18/armature-showcase)).

## Show it a film, and it moves like that

![Photographs of a galloping hound, the lines Armature read from them, and a tiger that runs along a river in the same step](docs/images/like-a-film.webp)

Give Armature a few seconds of film. It reads how the body in it moves, once, and from then on any model can put that movement on what it builds: an animal, a person, a statue, or a robot of its own parts. The hound was photographed by Eadweard Muybridge (*Animal Locomotion*, 1887, plate 710, public domain). Haiku 4.5 built the tiger for 7 cents and never saw the hound: it wrote the movement's name. [More of them](https://armature-showcase.pages.dev/from-a-film/), and [how it works](docs/architecture.md#a-movement-from-a-clip).

## License in plain English

Armature is **open source** under the [GNU Affero General Public License 3.0](LICENSE) (AGPL-3.0-only). Copyright (C) 2026 Chigozie Muonagolu.

- **Anyone may use it, also to make money**, and may read, change and share the code.
- **If you share it, share the source.** Whoever passes on Armature, a changed version, or something built from its code has to give the whole source code under the same license.
- **The same goes for a service.** If people use your changed version over a network, they have to be able to get its source.
- **Scenes:** an exported HTML page or module contains Armature's own code, so this applies to it too. A GLB file contains none of it.
- **Can't open your source?** [Ask for a separate license](COMMERCIAL.md).

The [LICENSE](LICENSE) text decides; this is only a summary.

## Get started

You need Node.js 22.18 or newer and a Chromium-based browser such as Chrome.

```sh
git clone https://github.com/Kinggoz18/armature.git
cd armature
npm ci --ignore-scripts
npm run build
node bin/armature.ts app
```

The last line opens the app in its own window. Connect a model on the Models screen, write what you want and press build.

Without the app, with a model on your own computer:

```sh
node bin/armature.ts doctor --model openai:<model>@http://127.0.0.1:11434/v1
node bin/armature.ts run --model openai:<model>@http://127.0.0.1:11434/v1 --brief "a desk lamp" --export
```

`doctor` finds out what the model can do and remembers it. A hosted model is a paid call, so it is refused until you add `--allow-hosted`.

To use it from an MCP client such as Claude Code, have the client start `node /path/to/armature/bin/armature.ts mcp`.

## What it does

### It sees what was built

| Feature | What it does | Why it helps a smaller model |
|---|---|---|
| Live measurements | Reads the running scene after every run: sizes, contacts, gaps, overlaps, and what each camera can see. Reported as text. | Small models misread pictures. They can act on a number. |
| Fixes with the distance in them | A failed check names the part, how far off it is and which way to move it: "5.1 mm above the rug. Move it down 5.1 mm." | The model makes one exact change and doesn't have to guess. |
| Pictures with a ruler | Puts the reference beside the scene with a ruler along the edges, and shows each part large. | It can say where something is wrong, not only that it is. |
| Works without sight | A text-only model gets the same facts in words, and can describe a scene as data where writing code is too hard. | Models with no vision can still build. |

### It gives the model words for things

| Feature | What it does | Why it helps a smaller model |
|---|---|---|
| Describing calls | One call for each kind of thing: `body`, `human`, `bird`, `land`, `trees`, `building`, `room`, `vehicle`, `boat`, `thing` and more. The program says measures, proportions, poses, places and colors, and the kit works out the form, the coat, the folds and the bark. No call returns a finished subject. | It knows how long a heron's legs are. It is bad at placing vertices. |
| Only the pages it needs | The model picks the reference pages for what is in its scene. | It reads a few thousand words and not everything. |
| A reference book | Hundreds of lines for things people often ask for, each written in the same calls, run and looked at. A build looks up what is nearest in build to its subject and changes it. | A walrus can start from a seal. |
| Objects modeled one at a time | The program only says what an object looks like and how large it is. Its form is then modeled in a request of its own, in plain three.js, and Armature gives it its size, its footing, its materials and what holds it. | A water pump gets the model's whole attention instead of ten lines in passing. |
| What touches what | The program lists the contacts of the picture by name, such as "cook right hand > ladle" and "ladle > soup pot", without a number. Armature brings hands, tools, animals and people there, bends whoever has to bend, and measures how far apart they are in the end. | A small model knows what should touch. It is poor at working out where a hand is. |
| "What must be so" | The program says in short sentences what the picture has to show, such as "cup on table" or "girl holds kite". Each is checked, put right where that is possible, and reported where it isn't. | Things touch, hold and face each other. |
| Anything by hand | Rounded and cut solids, cloth, limbs, plants and three.js itself are all still there. | For what no call describes. |

### It gets the first version right

| Feature | What it does | Why it helps a smaller model |
|---|---|---|
| A plan first | What the subject is known by, its real measures, what happens and where, and which line of the reference book it starts from. | Fewer forgotten parts, better proportions. |
| Slips put right | A name used too early, a missing quote or a call by another name is mended before it costs a turn. | Its commonest failures cost nothing. |
| Several first versions | A model that can't tell a better picture from a worse one writes more of them, and the one with the least wrong is kept. | Its first try is sometimes good and sometimes poor. |
| The camera from the picture | With a reference picture, works out the camera's height, distance and lens. | A common failure for any model, solved by arithmetic. |

### It improves the scene in small steps

| Feature | What it does | Why it helps a smaller model |
|---|---|---|
| What is where, in words | How large each thing is in the picture, what hides it, what is cut off, which hand is empty. | It can act on a number where its eyes fail. |
| The words for what is missing | When it finds something missing in its picture, it gets the lines of the pages and of the reference book that make such a thing. | It sees that the roses are absent. It did not know how to ask for them. |
| Sizes in numbers | How large the main thing and each of its parts came out, in meters. | A neck twice too long is hard to see and plain in two numbers. |
| Changes by name | It says which call and which members change; the harness puts them into the program. | Nothing to copy and nothing to lose, in half the words. |
| As many looks as its eyes are worth | A model that sees well looks twice, names what is wrong and also picks the side the picture is taken from. A version stays only if it is judged better. | No money is spent on opinions that are guesses. |
| Repairs without the model | Closes small gaps, lifts what has sunk, separates what stands in each other, sets brightness and color. | None of it costs a turn. |
| Deep build | A switch for more first versions and more looks. It shows the cost before it starts. | For when a scene is worth more. |

### It moves, and it can be changed

| Feature | What it does |
|---|---|
| Movement in a word | Animals walk, trot and gallop, birds fly, an octopus crawls, a jellyfish pulses, people walk, wave, spin and work, cars drive round bends, boats rock, trains run on their line, clocks and mills turn. Whoever sits in something goes along, and so does the camera. |
| Movement from a film | Give it a film of a person, or of an animal on four legs seen from the side. A model that sees well marks the joints once, for about $0.08 to $0.26, and Armature works out one clean movement. From then on any model can put it on what it builds: a person, an animal, or a robot of its own parts. The app's Movements page keeps them, shows how each was read and tries it on a body; `armature movement` and `arm_movement` do the same from the command line and an MCP client. |
| Things that fall | A bottle topples over its edge and lies there, a ball bounces, a crate falls and settles, a wheel rolls away: one word each (`move: 'topples'`). How long it takes follows from size and shape. Liquids that pour or spill are not simulated. |
| Movement that is checked | Every motion is tried at many moments: nothing jumps or passes through anything, and a loop ends where it began. A model with eyes is shown six moments of it in their order. |
| Models of your own | Bring in a 3D model (GLB, glTF, FBX, OBJ, STL or PLY) or a picture, and say what is to be done with it. The model is told its size, parts, bones and clips and sees three views of it. It can place it, paint it, reshape it, take parts off, thin it, pose it and play its clips. One without bones can be given some: a person who stands upright gets theirs found, anything else by naming where they are. Author and licence, if you give them, go along in every export. |
| Changes in words | "Make it winter", "show it from the side", "add her calf". The model is told what is where in the picture, changes a few lines, and everything else stays as it was. |
| Every version kept | Go back to any of them and go on from there. |

### It holds the result to account

| Feature | What it does |
|---|---|
| Checks that block | Nothing floats, sinks, flickers, falls apart or leaves the frame, and the scene stays light enough to run. A scene that fails is not finished. |
| Claims | What the model says it built ("the lamp turns", "the door opens") is tested on the running scene. |
| Solvers | Works out positions, camera framing, brightness and free values from what the model says it wants. |
| Exact parts | "A bracket, 60 mm wide, with two 5 mm holes" is cut from true solids in millimetres and measured afterwards: sizes, holes, walls, whether the lid fits. What is off is mended before you see it. |
| Facts first | For real things, asks you the few questions that matter, reads sources, and turns agreed facts into checks. |
| Repeatable | The same program and seed give the same scene. |

### It fits how you work

| Feature | What it does |
|---|---|
| The way that suits the model | Smaller models describe a scene in the kit's calls. Strong ones write their own three.js and get what they can't have alone: a picture of the result, measurements, and a second eye. |
| Any model | Hosted APIs, OpenAI-compatible endpoints and local models. A short test finds what each can do. |
| Four ways in | An app, a command line, an MCP server and an HTTP server. |
| Files you can use | One HTML file that runs anywhere, a JavaScript module, a GLB model, STL and 3MF files to print from, or an Armature file with the scene's whole history. |
| Your limits | You set the most turns, minutes and tokens. A run stops there with the best picture it has. |
| Closed by default | A model's program runs in a page with no network. Keys stay in memory, or in the macOS Keychain if you ask. |
| Compare models | A built-in evaluation with blind voting. |

## Commands

| Task | Command |
|---|---|
| Open the app: build scenes with any model, watch them run, compare models | `node bin/armature.ts app` |
| Serve the tools to an MCP client | `node bin/armature.ts mcp` |
| Serve them over HTTP on this machine | `node bin/armature.ts serve` |
| Print tool definitions for an API loop | `node bin/armature.ts schemas --shape anthropic` (or `openai`, `gemini`) |
| Probe a model and write its tier profile | `node bin/armature.ts doctor --model openai:<model>@http://127.0.0.1:11434/v1` |
| Build one brief with the built-in driver | `node bin/armature.ts run --model <model> --brief "a desk lamp" --export` (`--reference picture.png` to match a picture) |
| The same as a **deep build** | add `--deep`: five first versions instead of three, each better one kept, and more than twice the rounds, for about 2.1x the tokens and 1.7x the time. Off unless asked for; in the app a switch beside the mode menu, over MCP and HTTP `arm_build` with `deep: true` |
| Change a scene that stands, in words | `node bin/armature.ts run --model <model> --session <id> --change "make it winter"` |
| Read a movement from a clip, for every scene from then on | `node bin/armature.ts movement clip.mp4 --model <model>` (`--from`, `--to` and `--who` say which part and which body) |
| Build a scene in which something moves as in a clip | `node bin/armature.ts run --model <model> --clip clip.mp4 --reader <model that sees well> --brief "a robot walks along a quay"`; in the app, attach the clip like a picture |
| Bring in a model or a picture to build with | `node bin/armature.ts asset <file> --licence CC0 --author <who> --source <address>` for every scene, or `run ... --asset <file>` for one; over MCP `arm_asset`; in the app, attach it or drop it on the message |
| Export a session | `node bin/armature.ts export --session <id>` |
| Keep or send a whole scene, with its versions, as one Armature file | `node bin/armature.ts export --session <id> --whole <file.armature>`; in the app, Export |
| Bring in an Armature file, or a scene's folder | `node bin/armature.ts import <file or folder>`; in the app, Import beside the scenes, or drop it on the window |
| Run the evaluation pilot | `node bin/armature.ts eval plan --config <file>`, then `run`, `project`, `vote`, `machine`, `report` (see [eval/config.example.json](eval/config.example.json)) |

In an exported GLB file the clip `motion` plays the scene as it is, and each movement is also a clip of its own on the skeleton, made on the spot so that it loops: idle, walk and run of a person, idle, walk, trot and gallop of an animal, and each movement of whatever else moves. Who sits or lies has idle and what they do, but no gaits.

On the command line a model is `anthropic:<model>` or `openai:<model>@<base-url>`, and one that is not on this machine is a paid call that needs `--allow-hosted`. In the app, models are connected on the Models screen: a key for a hosted API, or a runtime found on this machine. The evaluation is also a section of the app. Agents that load skills can use [skill/SKILL.md](skill/SKILL.md).

## Documents

- [Architecture](docs/architecture.md): what each part does, what happens in a run, and how a movement is read from a clip
- [Evaluation](docs/evaluation.md): how the results above were measured, and how to measure your own
- [Building with Armature](skill/SKILL.md): for agents that build scenes
- [Agent guide](AGENTS.md): for agents and people who change the code
- [To do](ROADMAP.md): what comes next, what it can't do yet, and what is done
- [Changelog](CHANGELOG.md): what each version brought
- [llms.txt](llms.txt): a short map of the repository for language models

## Contributing

Open an issue first; see [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately, as [SECURITY.md](SECURITY.md) says.
