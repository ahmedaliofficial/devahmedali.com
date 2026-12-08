# Portfolio motion design

The homepage introduces Ahmed Ali through the software he builds. It follows the opening, editorial pause, project reel and closing flight of [Lusion’s homepage](https://lusion.co/). The live opening and reel were studied through successive wheel inputs. Published captures informed the tunnel and glass transition. [Lusion v3 motion breakdown](https://rickcreates.com/design/r/2023-10-02-lusion-v3)

## Scroll sequence

1. Four segmented rings turn around a finned rotor. Scrolling unfolds the rings, shifts the lighting from copper to plum and indigo, and carries the camera through the aligned assembly. Moving the pointer turns the sculpture. Pressing it briefly pushes the pieces apart.
2. A colored line draws through the next headline. The 15-second product reel begins playing silently when it enters the viewport and expands with scroll. Visitors can enlarge it for native video controls.
3. The line continues into Selected work, follows TrackHRS, AgentX and Hysab Kytab through their pinned chapters, and exits into the capabilities section. Visitors can also select a project directly or open its case study.
4. The camera crosses a colored lattice and corridor, then reflective shards part to reveal “What’s next?”
5. The same camera passes through the aperture with a sample TrackHRS activity. Its amber marker follows a Kafka partition, a Redis duplicate check, a MongoDB batch write and a BullMQ job into an individual FastAPI worker. The return path leads to a team and project report. The worker assignments, activity identifier and displayed hours illustrate a sample day.

The geometry, materials and scene choreography are built for this portfolio. The reel uses the portfolio’s existing mockups and product artwork. Captions identify the sources and Ahmed’s contributions, including backend engineering on Hysab Kytab. The case studies and [Ahmed’s public GitHub profile](https://github.com/ahmedaliofficial) inform the copy. Image provenance is recorded in `design-assets/README.md`.

## Implementation and verification

- `ExperienceHero.tsx` maps the browser’s scroll position to each sequence. `OrbitalSculpture.tsx` manages the opening renderer and input. `orbitalWorld.ts` builds the Three.js assembly. `IdeaSculpture.tsx` renders the closing flight and `serviceInterior.ts` builds its internal architecture. `orbitalCanvas.ts` and `FlightFallback.tsx` provide depth-projected 2D versions on devices without WebGL.
- `StudioReel.tsx` draws the line to a point in the viewport, scales the preview inside a fixed-size slot, and runs muted playback independently of scroll speed. A keyboard-accessible dialog offers a larger view. `scripts/render-selected-work-reel.mjs` renders the local media.
- `ProjectJourney.tsx` serves the case-study content. `ProjectJourneyMotion.tsx` handles chapter changes, keyboard controls and scroll-synchronized transforms.
- Wheel gestures are interpolated by a single Lenis instance across the homepage. Phone swipes, keyboard input and the scrollbar keep their native behavior. The opening, reel, projects and closing flight read the document’s scroll position. With reduced motion enabled, the 3D scenes hold their pose at rest and skip links provide direct access to the following sections. The first-frame artwork, written content and project links are available without JavaScript.

Run `pnpm test:experience` against a running server. Set `TEST_BASE_URL` to test another address. The Chrome checks compare rendered frames across wheel input, pause and reverse travel. They also exercise the reel, case-study chapters, keyboard navigation, responsive layouts and motion preferences. Screenshots are saved to `test-results/experience/`.
