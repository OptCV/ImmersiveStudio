# Current project state

This is the single working handoff. Edit it as work progresses. Keep the task IDs aligned with [the roadmap](docs/ROADMAP.md). Preserve any outstanding failures and the most recent passing evidence.

## Resume here

- **Stage** · M3, campaign delivery. M1 and M2 verified.
- **Active task** · None.
- **Next action** · T06. Start with a media preflight test for missing FFmpeg and ffprobe in tests/media.test.ts, then implement the preflight in src/build. Keep preview available without either tool.
- **Current evidence** · 31 fast tests, nine Edge checks, fresh cached install and visual review passed.
- **Last working launch** · `bun run demo` at http://127.0.0.1:5173 on Windows. Type `q` and press Enter in the terminal to stop. Both servers stopped after testing.
- **Open blockers** · No M2 failures. T06 real encoding needs local FFmpeg and ffprobe, both missing from PATH. Keep examples and existing workspace revisions intact.
- **Output mode** · Simulation. Any physical verification needs separate evidence.

## Task register

Use `queued`, `active`, `blocked`, `verified` or `deferred`. Mark verified only when its acceptance checks pass. For each verified row point to a repeatable command, test name, proof or dated evidence below. Update the active task and next action above at the same time.

| ID | Deliverable | State | Evidence or blocker |
| --- | --- | --- | --- |
| T01 | Browser and local service | verified | tests/api.test.ts, browser/health.spec.ts, restart below |
| T02 | Validated six-role scene and deterministic evaluation | verified | tests/scene.test.ts |
| T03 | AUREL browser preview and simulated halo | verified | browser/studio.spec.ts, browser/layout.spec.ts and visual evidence below |
| T04 | Local editing, saving, duplication and recovery | verified | tests/store.test.ts and browser/edit.spec.ts |
| T05 | Two campaign variants from one template | verified | tests/template.test.ts, browser/variants.spec.ts and local revisions below |
| T06 | Rendered ad and flattened-video import | queued | — |
| T07 | Lighting compiler, package and proofs | queued | — |
| T08 | Offline browser player and media clock | queued | — |
| T09 | Profiles, calibration and simulated transport | queued | — |
| T10 | Local WLED adapter and loopback tests | queued | — |
| T11 | Simulated viewer and software release checks | queued | — |
| F01 | On-site hardware and business-day pilot | deferred | Requires a configured installation and authorization |

## Last session

- 2026-12-19 · Windows PowerShell 5.1, Bun 1.4.0, Node 24.19.0 and installed Edge. Git is now present. Started on clean main at d8a3180. M2 edits remain uncommitted. Checked the file inventory and diff. No example modifications, generated media or workspace data in the change set.
- Paths · package.json, bun.lock, src/core (schema, source and evaluation), src/server (routes, storage, image preparation and CLI), src/render (artwork and masks), src/studio (editing, history, library and aspect-aware preview), tests, browser, README and docs/{DESIGNER,AD_FORMAT,ARCHITECTURE,DECISIONS,TESTING}. See D11–12 for revision costs and pngjs.
- Local work · The original opens at / on frame 180. Projects lists Golden Hour (p-e49d7fff747c42ad8db842379163e00b) and Blue Hour (p-8c3e96a30f9c4bf186ad591dc8eba842) at revision 1 under ignored workspace/projects. Re-create from the two briefs on another checkout. Creation always adds a new ID. Back up the workspace separately. Earlier revisions and uploads can accumulate. No pruning or automatic draft save.
- Rendering · Reuse createRenderer in src/render/draw.ts with the saved source, evaluated operations and decoded PNG map. Keep inspection out of capture. The 100-zone wall preview remains cinematic. Saved hybrid mode is for T07. No physical adapter, camera or microphone use.
- Environment · Registry inaccessible. Used a local cache for pngjs 7.0.0 and verified its lock integrity against the cached npm tarball. Fresh install tested using `$env:BUN_INSTALL_CACHE_DIR = "$PWD\node_modules\.cache"`. Normal check, demo and browser commands passed without overrides. PowerShell 7, a registry install and physical operation remain unverified.

## Evidence log

- 2026-12-19 T05 · `bun run doctor`, `bun install --frozen-lockfile`, `bun run check` (31 tests, strict types and production build) and `bun run test:browser` (nine passed). A fresh temporary checkout from local files also passed frozen install, check and `bun run test:browser --grep 'create, transform|two briefs|local product'`. Reviewed proofs/{golden-hour,blue-hour,blue-mask,blue-peak,landscape,landscape-peak,narrow-editor}.png. Corrected one-pixel round bottle baseline discrepancy. Exact portrait base, proportional landscape fit and applied marker reload pass.
- 2026-12-19 T05 · `bun run validate-ad ./examples/aurel`, `bun run create-ad ./examples/briefs/golden-hour.json`, `bun run create-ad ./examples/briefs/blue-hour.json` and validate-ad on both printed directories passed. Opened all three independently in Edge on dev and demo. Direct workspace file requests denied (403/404), project API without editor header denied (403), q + Enter exited cleanly.

- 2026-12-19 T04 · Clean main d8a3180 reproduced the 24/6 baseline. Added revision storage, validated raster copies, editor, project picker, undo and recovery. bun run check passed (28 tests) and bun run test:browser passed (8). Verified restart in a path with spaces, interrupted pointer replacement, stale-tab recovery to a new copy, byte-identical originals, missing files, rejected uploads and junctions, plus visual review of proofs/projects.png and proofs/cutout.png.

- 2026-12-19 T01/T03 final · `bun run dev` and `bun run demo` each reached frame 180 with real local health in Edge. The terminal did not reliably pass Ctrl+C. Added and verified `q` + Enter, clean exit code 0 and same-port restart. Re-ran `bun run check` and `bun run test:browser` successfully after shutdown changes.

- 2026-12-19 T03 · bun run check passed. bun run test:browser passed 6 tests in Edge, including frame 180 clean RGBA equality with light on and off, isolated layers, linked 195 peak and reset, keyboard, scrub, narrow drawers, real-time loop and network/media checks. Observed all 360 positions in one 12.2 s run. Frame delivery varies with load. A fresh directory using bun install --frozen-lockfile from cache passed bun run check and bun run test:browser --grep 'local service|right peak'.

- 2026-12-19 T02 · Added src/core, src/lighting, tests/scene.test.ts. bun run check passed 24 tests, strict types and Vite build. Independent linear-light calculation confirmed right center RGB [196,148,89] at 180. Direct, stepped and reverse seeks, seed isolation, validation, cue timing and marker shift passed on untouched JSON.

- 2026-12-19 T01 · bun install --frozen-lockfile, bun install, bun run doctor, bun run check passed. Started, fetched /api/health and closed twice via start(). Playwright's subprocess cleanup hung on Windows. Switched to browser/run.ts with explicit shutdown. bun run test:browser passed retry against real API and released port 5173.
