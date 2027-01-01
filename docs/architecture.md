# Architecture

A model writes a program. Armature runs it in a closed browser page, measures the scene that results, and answers in text and pictures. This page says which part does what.

```
app        command line        MCP client        HTTP client
  \              |                  |               /
   +-------------+--- thirteen tools +--------------+       src/host/tools.ts
                          |
              session: every version kept                    src/host/harness.ts
                          |
        a fresh page with no network, for each run           src/host/page.ts
                          |
     program -> kit -> solvers -> measures -> checks         src/page
                          |
              digest (text) and sheets (pictures)
```

## A run, step by step

1. **The program arrives** through one of the four ways in. All of them use the same tools, so they behave the same.
2. **The host opens a fresh page.** Its network is blocked except for the runtime itself. Nothing survives from the run before.
3. **The program describes the scene** with the kit (`arm.sdk`), or builds it with plain three.js. A guard turns a wrong name into a sentence that says the right one, and takes a word such as `people()` for the call it means.
4. **Solvers fill in what the program asked for without numbers:** where things stand, how the camera frames them, how bright the light is.
5. **What touches what is made so.** `photo()` takes a list of contacts by name, such as `'cook right hand > ladle'` and `'ladle > soup-pot inside'`, with no numbers. The kit brings hands, tools, animals and people there (`src/page/touch.ts`), lays cloth over what it touches (`drape.ts`), and measures how far apart the two sides are in the end. It also takes short sentences such as "cup on table". They fill in what the contacts leave open, and never overrule what the program says itself.
6. **The harness puts right what needs no decision,** such as a hairline gap.
7. **The live scene is measured,** never the source code.
8. **The checks run.** Each failure names the part, the distance and the way to move it.
9. **The digest goes back to the model.** It is text, with the failures first. Pictures come as sheets with a ruler.

The page stays open for questions until the next run. Every version is kept on disk.

## Describing instead of modelling

Small models are poor at placing vertices and good at knowing things: how long a moose's legs are, which way a heron holds its neck, what stands in a barber's shop. The kit is built on that. A program gives facts, proportions, poses, places and colors, and the kit works out the form.

```js
const { land, body, look, photo, solve } = arm.sdk;
look.outdoor({ time: 'morning', haze: 0.5 });
land({ relief: 'level', cover: 'heather', far: { kind: 'hills' } });
const cow = body('cow', { real: { body: 2, height: 1.1, hair: 0.18 }, pose: 'stand', color: '#a5562a', horns: { curve: 'out', length: 0.7 } });
photo({ of: cow, fill: 0.65, height: 'eye', shows: ['cow on land'] });
await solve();
```

- **One call for each kind of thing.** `body` for animals and creatures on legs, `human`, `bird`, `fish`, `insect`, `land`, `trees`, `plants`, `flower`, `rocks`, `building`, `street`, `room` and its furniture, `vehicle`, `boat`, `aircraft`, and `thing` for anything made, whose form the program models in three.js, or takes from a line of the reference book and changes. None of them returns a finished subject: what comes out depends on what the program says of it.
- **A page for each call.** A build reads the pages for what is in its scene and no others. The pages are in `src/shared/describe.ts`.
- **A reference book.** Worked lines for things people often ask for, each written in the same calls, run and looked at. A build looks up what is nearest in build to its subject and changes it. The lines are in `src/shared/cookbook.ts`.
- **Anything can still be modelled by hand** with `part`, `geo` and three.js.

## A build by a model, step by step

1. **It says what the scene needs.** The model picks the pages to read and up to six lines of the reference book to start from.
2. **It plans, then writes.** The plan says what the subject is known by, its measures, where it all goes on, and what it changes in the line it starts from.
3. **Slips are put right before the run** (`names.ts`): a name used before it is made, a missing quote, a name that was never made.
4. **Each object is modeled by itself.** A program says of an object how large it is and what it looks like. For the two that the picture is about most, the model gets a request of its own, as somebody who models single objects in three.js, without the instructions of the scene; what stands behind shares one request. The form goes into the program as the thing's `build()`, is kept while everything around it changes, and is modeled anew when its looks are said differently (`src/host/forms.ts`). In the kit, `src/page/things/by-hand.ts` gives it its size, footing, materials and contacts.
5. **What the plan says happens is made so.** The plan names what touches what, and the program carries that list. The request goes in as sentences, and the kit holds the scene against both (`src/page/touch.ts`, `src/page/meant.ts`). Where it can, it puts the scene right; where it can't, it says what is apart and by how much.
6. **It looks at the result as whoever asked for it would.** It names the faults, the costliest first. For each thing that is missing, the harness looks up the lines of the pages and of the reference book that make such a thing (`src/shared/remedy.ts`), and hands them over with the sizes of the main parts in meters. Afterwards it asks of each fault whether it is put right. A later version is kept only if it is judged better.
7. **How it looks depends on its eyes.** We measured which models can tell a better picture from a worse one. Those that can look twice, at everything, and also choose the side the picture is taken from among small views of the scene. Those that can't write several first versions instead, and look once, only at what the request names and the picture lacks.
8. **It says a change by name,** such as `change('sofa', { color: '#5a3a2a' })`, and the harness puts it into the program (`src/host/changes.ts`). Nothing has to be copied, and the rest stays letter for letter.
9. **What you ask for next goes the same way,** starting from the scene that stands. Everything the change doesn't name stays as it was.

If a scene is to move, the model also sees six moments of it in their order.

## The parts

| Part | Files | What it does |
|---|---|---|
| Sessions | `src/host/harness.ts` | One browser, one local server, any number of sessions |
| Tools | `src/host/tools.ts`, `mcp.ts`, `http.ts` | Thirteen tools behind one registry |
| Driver | `src/host/driver.ts`, `described.ts`, `forms.ts`, `changes.ts`, `names.ts` | Runs a build with a model, as described above |
| Free way of building | `src/host/free.ts` | For models that model better by themselves than from ready-made calls: they write their own three.js and get its picture, what was measured in it, and a blind vote between two versions. The driver picks it by the model's name; `flow` sets it by hand |
| Parts to be made | `src/host/part.ts`, `src/page/making/`, `src/host/making.ts` | A request with sizes in millimetres, or for a printer: one page to read, one reply, then measuring. Solids come from Manifold; STL and 3MF are written from the same triangles that were measured |
| Older way of building | `src/host/guided.ts` | Study, first versions, then short rounds judged blind; for a model that models by hand |
| Models | `src/host/models.ts`, `doctor.ts` | Small clients for hosted and local models, and the test that finds what a model can do |
| Research | `src/host/research.ts`, `fetch.ts`, `extractor.ts`, `factcheck.ts` | Reads sources with no tools in reach, and turns agreed facts into checks |
| Critic | `src/host/critic.ts` | Yes-or-no questions about what can't be measured, answered in a fresh conversation |
| Exports | `src/host/export.ts`, `doors.ts`, `src/page/used.ts`, `player.ts`, `glb.ts`, `clips.ts` | HTML file, module, GLB, STL, 3MF. The page notes which families of the describing kit a scene called on, and an export takes along those and no others. One of a scene in which nothing was described goes without the rules for such scenes and the search as well |
| Models and pictures brought in | `src/host/assets.ts`, `src/shared/asset.ts`, `src/page/intake.ts`, `asset.ts`, `rigging.ts` | A file from outside is read once, in a closed page, and written anew as a clean GLB: plain names, no lights, cameras or extra data. Programs only ever load that copy. Bones are put in by rule: a point of the skin goes with the nearest bone it can be reached from inside the flesh, and the weights are then evened along the skin |
| Armature files | `src/app/pack.ts` | A scene with its whole history, out and in |
| Kit | `src/page/sdk.ts`, `geo/`, `surface.ts`, `outdoor.ts`, `water.ts` | Parts, shapes, materials, relations, skies |
| Rules for described scenes | `src/page/rules/` | What a name means, what stands on what, who touches what, how people and animals are finished, the light and the place a picture tells of. Each file is a class that adds to the one before it, from the plain kit in `sdk.ts` and the search in `search.ts` to the whole kit in `rules/kit.ts` |
| Describing calls | `src/page/life/` (animals), `people/`, `wings/` (birds, fish, insects), `nature/`, `places/`, `things/` | Turn facts, proportions and poses into form |
| How animals go | `src/page/life/seen.ts`, `stride.ts`, `rig.ts`, `flesh.ts`; `limp.ts` for what has no backbone | Gaits are data, not formulas: how a hound gallops was read off twelve photographs (Eadweard Muybridge, *Animal Locomotion*, 1887, plate 710, public domain), and trot, walk and the run of what has hooves are set in the same terms. A gait is given to the bones of any animal: angles are kept, lengths are its own, a foot that stands stays where it is, and back, neck, tail and legs hang on one phase. The skin follows five bones in the loin, one in the chest and a half-turned one in every joint |
| Movement from a clip | `src/host/movement.ts`, `clip.ts`, `eye.ts`, `src/shared/clip/`, `src/page/people/like.ts`, `src/page/acted.ts` | Reads how a body moves in a film and puts that on another one, as described below |
| What is seen to move | `src/page/stirs.ts` | Runs the scene for a few seconds and says how much of the picture changes, what goes how far, and what stands still. A scene that is to move and does so where nobody sees it isn't finished |
| Meaning | `src/page/meant.ts`, `apart.ts`, `pictured.ts` | Reads what the picture is to show, puts things where they were said to be, and says what in the picture isn't so |
| Movement | `src/page/motion.ts`, `going.ts`, `things/tumbles.ts`, `bake.ts` | Everything as a function of time: gaits, wheels, wings, water, what falls or topples, baked physics |
| Thinning | `src/page/thin.ts` | Simplifies what is described to half a pixel of error as seen from the picture's camera |
| Solvers | `src/page/solve.ts`, `search.ts`, `shot.ts`, `light.ts`, `params.ts` | Layout, camera, exposure, free values |
| Senses | `src/page/sense.ts`, `probes.ts`, `passes.ts` | Distances, contacts, what each camera sees |
| Checks | `src/page/gates.ts`, `support.ts`, `motiongate.ts`, `claims.ts` | What blocks completion |
| Reference pictures | `src/host/reference.ts`, `src/page/picture.ts` | Compares a render with the picture, and works out the camera that took it |

## A movement from a clip

What comes out of a film is data, so it takes a model that sees well only once. After that the smallest one can use it.

1. **The eye is measured.** Before a model reads its first clip it marks three pictures of people whose joints are known (`src/host/eye.ts`). Sonnet 5.6 and Opus 5.6 were off by one to two hundredths of the height. Sonnet 4.6 and Haiku 4.5 were off by four to thirteen, and what they mark is a body as bodies usually are, not the one in the picture. A model that can't point closely enough is refused, and told which can.
2. **The browser takes the film apart** (`clip.ts`), in a page with no network: MP4, MOV, WebM, GIF or a folder of pictures. What it can't decode, such as the HEVC of telephones, goes through a program that is on the machine already, if there is one.
3. **One look at the whole.** On a sheet of up to sixteen moments the model says who moves, on how many legs, from when to when, and draws a box round them.
4. **The joints, three pictures at a time.** About 24 moments are chosen: over two or three rounds of what repeats itself, and closer together where more happens in what is done once.
5. **Arithmetic makes one movement of the marks** (`src/shared/clip/`). No bone changes its length. Limbs that were taken for one another are put right. A round is as long as it has to be for every picture to be foretold by the others. A foot that stands stays where it is, and the ground follows from that. What fits nothing is left out, and if too much does not fit, nothing is returned.
6. **It goes on a body.** On a person or an animal of the kit the angles are kept, the lengths are their own, and strides are as long as their legs allow (`people/like.ts`, `life/moves.ts`). A `thing()` whose parts are called by what they are of a body (body, head, left-arm, left-forearm and so on) takes it too: its parts are laid apart limb by limb, each hangs where it meets the next, and what lies on one goes with it (`joints.ts`, `things/figures.ts`). `arm.sdk.movement('name').drive({ ... })` turns the parts of any figure of a program's own the same way (`acted.ts`).

People are read from any side, in what they do once and in what repeats. Animals are read from the side only, and only in what repeats: a walk, a trot, a run. Fingers and faces are not read. The clip goes to the model as single pictures and nowhere else, and the app deletes its copy when it has been read.

The app keeps what was read (`src/app/library.ts`) and shows it without a model: as lines, worked out from the data alone (`src/host/figure.ts`), with the footfalls as its timeline, and on a body of the kit or a robot of loose parts (`src/app/tryon.ts`). A scene that uses a movement keeps its own copy, so deleting one from the page breaks nothing.

What falls, topples, bounces, rolls or slides is worked out ahead from the shape and the size of the thing (`things/tumbles.ts`): over which edge it goes, how fast something so tall comes down, how often it rebounds. It is a function of time like everything else, so any moment can be shown by itself. Where many bodies meet, `bake.ts` runs a physics engine once (Rapier, its deterministic build) and plays back what came of it. Liquids are formulas, not simulated.

Whoever rides on something that moves goes along with it: `MotionSystem.carry` moves riders with the bone they sit nearest to, and `src/page/skin.ts` keeps the box of a skin up to date when its bones move, so that things are put where the body is and not where it was made.

A judge that is to say whether something moves as it should is shown six moments that follow one another through the whole of a stride (`src/page/moments.ts`). Evenly spread, they could all fall on the same point of it, and a walking animal looked like a toy that is pushed along.

## The checks

`runs`, `finite`, `frame`, `no-overlap`, `depth-conflict`, `supported`, `connected`, `in-bounds`, `relations`, `motion`, `claims`, `facts`, `hygiene` and `budget`. A scene is finished only when all of them pass. A program can declare an exception, with a reason, and the digest shows it.

A scene that a strong model builds freely is held only to `runs`, `finite`, `frame`, `claims`, `facts` and `hygiene`. The rest is measured and told to the model, which decides what of it matters: whoever models by hand may well mean two things to go into each other.

Quality measures, such as faceting or the share of flat color, are reported beside them. They don't block.

No check judges whether something is a good likeness or whether its movement looks alive. A model with eyes does that, as well as it can see.

## Repeatable by design

The same program and seed give the same scene. Animation is a function of time, physics is simulated once and kept as keyframes, and random numbers come from a seed. That is what makes it possible to compare two versions, or go back to one.

## Safety

- A program is untrusted. It runs in a page with no network and no files.
- Web pages read for research are untrusted too. The model that reads them has no tools, and what it returns is checked against the page.
- The app and the HTTP server listen on this machine only and need a secret token.
