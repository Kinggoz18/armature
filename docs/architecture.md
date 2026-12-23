# Architecture

A model writes a program. Armature runs it in a closed browser page, measures the scene that results, and answers in text and pictures. This page says which part does what.

```
app        command line        MCP client        HTTP client
  \              |                  |               /
   +-------------+--- eleven tools -+--------------+        src/host/tools.ts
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
3. **The program builds the scene** with the kit (`arm.sdk`) or with plain three.js. A guard turns a wrong name into a sentence that says the right one.
4. **Solvers fill in what the program asked for without numbers:** where things stand, how the camera frames them, how bright the light is.
5. **The harness puts right what needs no decision,** such as a hairline gap.
6. **The live scene is measured,** never the source code.
7. **The checks run.** Each failure names the part, the distance and the way to move it.
8. **The digest goes back to the model.** It is text, with the failures first. Pictures come as sheets with a ruler.

The page stays open for questions until the next run. Every version is kept on disk.

## The parts

| Part | Files | What it does |
|---|---|---|
| Sessions | `src/host/harness.ts` | One browser, one local server, any number of sessions |
| Tools | `src/host/tools.ts`, `mcp.ts`, `http.ts` | Eleven tools behind one registry |
| Driver | `src/host/driver.ts`, `guided.ts` | Runs a build with a model: study, first versions, then short rounds, each judged blind |
| Models | `src/host/models.ts`, `doctor.ts` | Small clients for hosted and local models, and the test that finds what a model can do |
| Research | `src/host/research.ts`, `fetch.ts`, `extractor.ts`, `factcheck.ts` | Reads sources with no tools in reach, and turns agreed facts into checks |
| Critic | `src/host/critic.ts` | Yes-or-no questions about what can't be measured, answered in a fresh conversation |
| Exports | `src/host/export.ts`, `src/page/player.ts`, `glb.ts` | HTML file, module, GLB |
| Armature files | `src/app/pack.ts` | A scene with its whole history, out and in |
| Kit | `src/page/sdk.ts`, `geo/`, `surface.ts`, `outdoor.ts`, `water.ts` | Parts, shapes, materials, relations, skies |
| Solvers | `src/page/solve.ts`, `shot.ts`, `light.ts`, `params.ts` | Layout, camera, exposure, free values |
| Senses | `src/page/sense.ts`, `probes.ts`, `passes.ts` | Distances, contacts, what each camera sees |
| Checks | `src/page/gates.ts`, `support.ts`, `motiongate.ts`, `claims.ts` | What blocks completion |
| Reference pictures | `src/host/reference.ts`, `src/page/picture.ts` | Compares a render with the picture, and works out the camera that took it |

## The checks

`runs`, `finite`, `frame`, `no-overlap`, `depth-conflict`, `supported`, `connected`, `in-bounds`, `relations`, `motion`, `claims`, `facts`, `hygiene` and `budget`. A scene is finished only when all of them pass. A program can declare an exception, with a reason, and the digest shows it.

Quality measures, such as faceting or the share of flat color, are reported beside them. They don't block.

## Repeatable by design

The same program and seed give the same scene. Animation is a function of time, physics is simulated once and kept as keyframes, and random numbers come from a seed. That is what makes it possible to compare two versions, or go back to one.

## Safety

- A program is untrusted. It runs in a page with no network and no files.
- Web pages read for research are untrusted too. The model that reads them has no tools, and what it returns is checked against the page.
- The app and the HTTP server listen on this machine only and need a secret token.
