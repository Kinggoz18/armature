---
name: armature
description: Build three.js models, scenes, animation and interaction that hold up, using the Armature harness. Use when asked to make or fix a 3D scene, model or animation in three.js and the armature MCP tools (arm_state, arm_run, arm_check and others) are available.
---

# Building with Armature

Armature runs your three.js program in a headless browser, measures the live scene and reports facts as text. Trust the measurements over your own reading of the code.

## Which way

- **You model well in three.js by yourself** (Claude Opus 5 or later, Sonnet 5.5 or later, Fable, or a model of that strength): open with `arm_state { action: "open", way: "free" }`, read the short guide it returns, and leave out the rest of this page. Write your own geometry, materials, light and camera. Then look at the picture with `arm_look`, ask whether what was asked for really happens in it, and mend that first. The kit's calls are tools you may use, never the way you have to go. In blind tests strong models did worse when they were led through them.
- **Any other model**: the loop below. Describing a scene in the kit's calls gives far better pictures than modeling it by hand.
- **A part with exact sizes, or one to be printed**: `solid()`, in millimeters. Read `arm_docs { topic: "making" }`, then `arm_state { action: "export", formats: ["stl", "3mf"] }`.

- **The user has a clip of the movement they want**: call `arm_movement { session, clip }` first and answer what it asks. You look at the pictures and mark the joints; it takes about seven answers and works only as well as you point. Then give the movement by its name: `move: { like: "<name>" }` on `body()` or `human()`, or `arm.sdk.movement("<name>").drive({ ... })` for a figure of your own parts.

## The loop

Completion is blocked while a gate or a claim fails.

1. `arm_state { action: "open" }` gives a session id and the program format. Read `arm_docs { topic: "describe" }` and the pages it names for what is in the scene before writing code, and look up what is nearest to your subject with `arm_docs { topic: "describe-book", query: "names from its list" }`; `sdk` is the page for what you model by hand.
2. If the subject is real or the request is vague, call `arm_brief` with the subjects and their kinds. Ask the user every question it returns in one message, then pass the answers back. For a real subject, find two or three sources with your own web tools and call `arm_research`; facts that two sites agree on become checks.
3. If you or a sub-agent can see images, set three to six yes-or-no acceptance questions with `arm_judge { questions }` before building. Mix the expected answers; at least one must expect "no".
4. Describe first: `body`, `human`, `bird`, `fish`, `insect`, `land`, `trees`, `plants`, `rocks`, `building`, `street`, `room`, `vehicle`, `boat`, `aircraft` and `thing` turn proportions, places, poses and colors into finished detail, and `photo()` takes the picture. What none of them describes, build in stages, running after each: blockout at real sizes, then form, surface and light.
5. Read each digest from the top. Failing gates come first, and each says what is wrong, where, by how much and which way to fix it. Fix one failure at a time.
6. When the gates pass, ask the critic once (`arm_judge { kind: "examine" }`). Hand its packet to a fresh sub-agent that has not seen your code. Fix what fails. Stop after three rounds.
7. `arm_check` must report that all gates pass before you say you are done. Then `arm_state { action: "export" }` if the user wants files.

## Rules that save rounds

- Sizes are in metres, +Y is up and the ground is y = 0. Give every object its real size first.
- Never type a camera position. Use `photo({ of, fill, side, height })` with what is described, or declare `shot(name, { subject, framing, fill })`, and call `await solve()`.
- Never type a position that a relation can solve. Use `attach` for exact joins and `rel.on`, `rel.leftOf` and the others for layout.
- Directions always name their frame: `{ frame: "world" }` or `{ frame: "camera:hero" }`.
- Name parts `<object>-<part>` (`rover-wheel-1`). Ids are how every report refers to things.
- Motion is a pure function of time. Use `timeline`, `animate` or `clip`; bake physics. Do not start your own animation loop.
- State what the result must show and do with `claim.*`. A claim that fails blocks completion, which is the point.
- An intended exception is declared with its reason (`arm.allow.floating(id, reason)`). Do not work around a gate.
- Measure instead of guessing: `arm_sense` answers distance, clearance, support and visibility in one call.
- Look sparingly. The digest carries the scene better than a picture; use `arm_look` when a gate or a doubt points at shape or appearance.

## If you cannot see images

The text sense is the primary sense. Skip `arm_look` and the critic's self mode. Use the digest's object table, relations and per-camera lines, and `arm_sense` probes.

## If you do not write code

`arm_run` also takes a `description`: a JSON scene description with parts, groups, attachments, relations, shots, light, motions and claims. See `arm_docs { topic: "description" }`.

## Topics in `arm_docs`

describe (start here) and its pages (`describe-book` for what has been worked out already, `describe-animals`, `describe-people`, `describe-birds`, `describe-fish`, `describe-insects`, `describe-nature`, `describe-flowers`, `describe-places`, `describe-buildings`, `describe-vehicles`, `describe-craft`, `describe-things`, `describe-shapes`, `describe-moves`), sdk, shapes, materials, anchors, relations, motion, claims, look, shots, light, params, gates, brief, research, description, critic, export, and five craft packs (`craft-modelling`, `craft-hard-surface`, `craft-materials`, `craft-animation`, `craft-performance`). `arm_docs { query }` searches them.
