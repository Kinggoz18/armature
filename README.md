# Armature

Armature helps language models build 3D scenes in three.js. You write a sentence, or give it a picture. The model writes a program, and Armature runs it, measures the live scene, tells the model what is wrong and by how much, and doesn't call it finished until every check passes.

It is made for models that struggle to do this alone, such as small hosted models and models on your own computer. It works with any hosted API, any OpenAI-compatible endpoint and local models through Ollama, from an app, the command line, an MCP client or HTTP.

![Four briefs built by Haiku without Armature, with an ordinary build and with a deep build, then the same by Sonnet](docs/images/results.webp)

## Does it work?

Fourteen briefs went to a small model (Claude Haiku 5.5) and a larger one (Claude Sonnet 5.6), three ways each: one plain reply without Armature, an ordinary build and a deep build. Two AI judges marked the pictures from 0 to 10 without knowing what made them.

| Average mark | Without Armature | Ordinary build | Deep build |
|---|---|---|---|
| Haiku 5.5 | 2.0 | 3.3 | 3.6 |
| Sonnet 5.6 | 7.2 | 7.6 | 7.8 |

- **The small model gains the most.** Haiku did better with Armature on 13 of the 14 briefs. It still doesn't reach what Sonnet does alone.
- **The larger model gains little.** Sonnet is already good alone. Nearly all of its gain is one horse that came out without a body when it worked by itself.
- **It costs more than one reply.** An ordinary build took 340,000 tokens with Haiku (about $0.04) and 604,000 with Sonnet (about $1.68). A deep build takes about twice that.

Most of these are single runs, so read them as a first indication. [How it was measured](docs/evaluation.md). The [showcase](https://github.com/Kinggoz18/armature-showcase) has every picture, scene and program.

## License in plain English

Armature is **source-available and free for non-commercial use**, under the [PolyForm Noncommercial License 1.0.0](LICENSE). It is not an open-source license in the strict sense, because commercial use needs permission.

- **Free:** personal projects, study, research, hobby work, and use by charities, schools, public research bodies and government.
- **Needs permission:** any commercial use, such as using it at work, for paid client work or inside something you sell. [How to ask](COMMERCIAL.md).
- **You may** read, change and share the code under the same terms. Keep the license and the `Required Notice` line with any copy.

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

### It gets the first version right

| Feature | What it does | Why it helps a smaller model |
|---|---|---|
| A study first | The model lists the parts before it writes code. From a picture, it also marks where each part is and where a body's joints are; Armature draws that on the picture and has it checked. | Fewer forgotten parts, and limbs in the right place. |
| The camera from the picture | Works out the camera's height, distance and lens from the reference. | A common failure for any model, solved by arithmetic. |
| Several first versions | Three separate tries, five in a deep build. The best is built on. | The same small model's first try is sometimes good and sometimes poor. |
| A modelling kit | Rounded and cut solids, smooth bodies, limbs, cloth, hair, plants, brick, planks, skies and lights, all as building blocks. No finished models. | It spends its effort on the shape, not on geometry code. |
| Worked examples | A person, a jacket, a dog, a lion, a robin, a street, a car, a river bank and more. The model gets only the pages for its subject. | A method to copy, without filling its memory. |

### It improves the scene in small steps

| Feature | What it does | Why it helps a smaller model |
|---|---|---|
| One part at a time | Finds what is most wrong in the picture and rebuilds only that. | Small models lose track when they rewrite everything. |
| Two votes, blind | The new picture is put beside the old one, twice, with the order swapped. It stays only if it wins both times. | Keeps most bad changes out. |
| Short conversations | Each step is a conversation of its own, with only what it needs. | About a fifth of the tokens of one long conversation. |
| Repairs without the model | Closes small gaps, lifts what has sunk, separates surfaces that flicker, sets brightness and color from the reference. | None of it costs a turn. |
| Deep build | A switch for more first versions and more than twice the rounds, at about twice the tokens. It shows the cost before it starts. | For when a scene is worth more. |

### It holds the result to account

| Feature | What it does |
|---|---|
| Checks that block | Nothing floats, sinks, flickers, falls apart or leaves the frame, and the scene stays light enough to run. A scene that fails is not finished. |
| Claims | What the model says it built ("the lamp turns", "the door opens") is tested on the running scene. |
| Solvers | Works out positions, camera framing, brightness and free values from what the model says it wants. |
| Facts first | For real things, asks you the few questions that matter, reads sources, and turns agreed facts into checks. |
| Repeatable | The same program and seed give the same scene. Every version is kept, and you can go back to any of them. |

### It fits how you work

| Feature | What it does |
|---|---|
| Any model | Hosted APIs, OpenAI-compatible endpoints and local models. A short test finds what each can do. |
| Four ways in | An app, a command line, an MCP server and an HTTP server. |
| Files you can use | One HTML file that runs anywhere, a JavaScript module, a GLB model, or an Armature file with the scene's whole history. |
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
| Export a session | `node bin/armature.ts export --session <id>` |
| Keep or send a whole scene, with its versions, as one Armature file | `node bin/armature.ts export --session <id> --whole <file.armature>`; in the app, Export |
| Bring in an Armature file, or a scene's folder | `node bin/armature.ts import <file or folder>`; in the app, Import beside the scenes, or drop it on the window |
| Run the evaluation pilot | `node bin/armature.ts eval plan --config <file>`, then `run`, `project`, `vote`, `machine`, `report` (see [eval/config.example.json](eval/config.example.json)) |

On the command line a model is `anthropic:<model>` or `openai:<model>@<base-url>`, and one that is not on this machine is a paid call that needs `--allow-hosted`. In the app, models are connected on the Models screen: a key for a hosted API, or a runtime found on this machine. The evaluation is also a section of the app. Agents that load skills can use [skill/SKILL.md](skill/SKILL.md).

## Documents

- [Architecture](docs/architecture.md): what each part does, and what happens in a run
- [Evaluation](docs/evaluation.md): how the results above were measured, and how to measure your own
- [Building with Armature](skill/SKILL.md): for agents that build scenes
- [Agent guide](AGENTS.md): for agents and people who change the code
- [llms.txt](llms.txt): a short map of the repository for language models

## Contributing

Open an issue first; see [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately, as [SECURITY.md](SECURITY.md) says.
