# To do

What comes next, what Armature can't do yet, and what is done. The [changelog](CHANGELOG.md) says what each version brought. If you want to take something on, [open an issue first](CONTRIBUTING.md).

## Next

- [ ] **Small models: the main thing first.** With Armature, Haiku 4.5 and Sonnet 4.6 get 3.4 and 3.5 out of 10, which is still far from good. What costs them most is the shape of the main thing: machines and furniture often come out as plain boxes. Parts that lie wrong or are buried are now put right, but in two blind tests the pictures came out no better overall.
- [ ] **Small models: movement from the sentence alone.** Strong models animate what a sentence asks for. With small ones it often stood still; much more of what a sentence names now moves. On five new sentences, judged blind, movement came out no better: what moves is often badly made or placed, so the movement hardly reads.
- [ ] **Tests with other models.** Any model can be connected, but only Claude models have been tested. GPT, Gemini and models on your own computer are missing.
- [ ] **People as judges.** One person has marked one test blind (`node scripts/blind.ts`): they ordered four pairs in five as the AI judge did, and saw less gain than it did. More people are needed.

## Later, in no fixed order

- [ ] Read more from a film: fingers and faces, birds and fish, two bodies at once, and an animal that does something only once, such as a jump.
- [ ] Correct by hand what was read from a film.
- [ ] Water that spills and flows, things that break, and things that knock each other over. A glass being poured already fills.
- [ ] Save a moving scene as a video file.
- [ ] Save parts as STEP. That needs exact surfaces, and Armature works with triangles.
- [ ] Clothes on people that fold and bunch as cloth does. Flags, washing and sheets already move.

## What it can't do yet

**Movement from a film**

- No fingers and no faces. It reads the head, back, arms, legs and feet.
- Animals only from the side, on four legs, and only what repeats: a walk, a trot, a run.
- One body at a time. No birds and no fish.
- The model that reads the film has to point closely. Sonnet 5.6 and Opus 5.6 do. Haiku 4.5 and Sonnet 4.6 don't, and are refused as readers. They can use what another model has read.
- Bodies cut off by the edge of the picture, and fast movement in a dark film, are read badly.

**Movement without a film**

- Small models often leave something standing that should move. A sea turtle glides with its flippers still.
- Water doesn't spill or flow, and nothing breaks, unless the model programs it.
- An animal that walks or trots along a short path goes on stepping on the spot when it gets to the end.
- A moving scene is saved as a web page or a GLB file, not as a video.

**Measuring**

- A scene with a very large number of parts can still take too long to measure. The app shows it all the same and says "Runs, not measured".
- One note can be wrong: a scene that draws a sky of its own is said to have nothing behind it.

**Parts for making**

- STL and 3MF only.

**Tests**

- Every scene was built once, nine sentences are few, and the judge is an AI.
- Only Claude models have been tested. The connections to other services have been tried with stand-in answers, not with the real ones.
- Changes asked for in words are often only partly made. Of ten, judged blind with small models, one was made in full, seven in part and two not at all.

**Where it runs**

- It is developed on a Mac. It should run on Windows and Linux, but it hasn't been tested there. Your keys are kept between two starts on macOS only.
- There is no installer. You clone the repository and build it.

## Done

In version 0.3:

- [x] Models and pictures of your own can be placed, edited, given bones and moved.
- [x] Everybody has a face of their own.
- [x] A correction that loses something you asked for is told to the model as a fault.
- [x] An empty picture is mended, and said to be empty if it stays so.
- [x] Each movement in a GLB file as its own clip.
- [x] Weight, friction, bounce, gravity, ropes, springs and cloth in baked physics.
- [x] Corrections that name the frame they are in and don't undo each other.

In version 0.2:

- [x] Strong models build their own way, and gain from Armature instead of losing by it.
- [x] Movement from a film, in the app, on the command line and over MCP.
- [x] Animals with real proportions, and gaits taken from photographs.
- [x] Animals without a backbone move: octopus, squid, jellyfish, starfish.
- [x] Things fall, topple, roll, bounce and slide.
- [x] Parts with the sizes you ask for, measured, and saved as STL and 3MF.
- [x] One object by itself, seen from all sides.
- [x] Movement in scenes with many parts is checked in seconds, not minutes.
- [x] Pictures in the app say whether they are loading or missing, and a scene that runs is shown even if it couldn't be measured in time.
