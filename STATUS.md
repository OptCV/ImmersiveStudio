# Current project state

This is the single working handoff. Edit it as work progresses. Keep the task IDs aligned with [the roadmap](docs/ROADMAP.md). Preserve any outstanding failures and the most recent passing evidence.

## Resume here

- **Stage** · M4, offline playback. M1 through M3 verified.
- **Active task** · None.
- **Next action** · Start T08 by writing an offline activation test that copies only `workspace/exports/ad-b9640eec57214be1aae1b5d8094480c6/package/` into a disposable installation without source files or Vite. On a fresh checkout generate the package using [Export and inspect](README.md#export-and-inspect).
- **Current evidence** · 39 fast tests, ten Edge checks, both media cases, full source and browser delivery tests, clean cached install and two matching full renders. See below.
- **Last working launch** · `bun run demo` at http://127.0.0.1:5173 on Windows. Type `q` and press Enter in the terminal to stop. Both servers stopped after testing.
- **Open blockers** · None for T08. The installed player and device simulation are still queued. Physical output and the field pilot remain unverified.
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
| T06 | Rendered ad and flattened-video import | verified | Three consecutive bun run test:media passes under Node 24 and Bun 1.4, 61 assertions per run. |
| T07 | Lighting compiler, package and proofs | verified | Full edits, matching uncached renders, test:delivery and clean installation below. |
| T08 | Offline browser player and media clock | queued | — |
| T09 | Profiles, calibration and simulated transport | queued | — |
| T10 | Local WLED adapter and loopback tests | queued | — |
| T11 | Simulated viewer and software release checks | queued | — |
| F01 | On-site hardware and business-day pilot | deferred | Requires a configured installation and authorization |

## Last session · M3 verified, 2026-12-20

- Started clean on `milestone-3` at `aeb181b`. The prior M3 implementation was committed between sessions. These fixes and tests remain uncommitted. No changes to examples, saved projects, lockfile, Windows settings or hardware.
- Environment · Windows, PowerShell 7.7.1, Bun 1.4.0, Node 24.19.0, Edge 159.0.4402.55, FFmpeg and ffprobe 9.1 full with libx264. Copied the installed WinGet executables to ignored `workspace/tools/` after reproducing denied access. Sandbox logon error 1909 required approved Windows runs. A different checkout needs accessible media tools. Revalidate after an Edge update.
- T06 · FFmpeg initially omitted color primaries and transfer tags. Set filtered frame metadata, retained strict checks and bumped the visual cache key. The new full browser round trip caught a cinematic upload saved as hybrid. New flat sources retain the selected mode. Older sources can use an explicit CLI override. Original files and old packages stay intact.
- T06 recovery · Reopened after intermittent test timeouts and an Edge proof interruption. Playwright traces showed stalls in script injection and shutdown under Bun. D15 moves browser automation to a local Node child with one frame in flight. Canceled jobs now have to return the exact abort reason in tests. Three consecutive `bun run test:media` runs passed with both cases and 61 assertions each, including real decode, fit, damaged input, cleanup, previous output, all modes, reuse and tamper detection. Removed abandoned test directories. A diagnostic rebuild from the first browser run is under ignored `proofs/diagnostic-flat-45995391/`. CLI rebuild tests now explicitly use the disposable workspace.
- T07 · `bun run doctor`, `bun run validate-ad ./examples/aurel`, `bun run build-ad ./examples/aurel --lighting hybrid` and `bun run inspect-ad ./workspace/exports/ad-b9640eec57214be1aae1b5d8094480c6/package` passed. Use this package for T08. Four members, silent 1080 × 1920 H.264, zero start, 30 fps, time base 1/15360, 360 frames, 108,000 RGB bytes, clean poster at 255. Review `proofs/approval.png` beside the package.
- Full edits · In an ignored copy raised bloom intensity from 0.55 to 0.8 at revision 2. Export `ad-486d0b61e2ed4659adfdc50f8d9bb6b9` reused identical video and poster hashes with new RGB. At revision 3 moved glintExit to 195. Export `ad-4325a46bdcaa4400a6c53781394919fd` regenerated both tracks. Right-center zone 33 red at frames 180 and 195 changed from 248/209 to 177/248. Decoded right-edge mean red near the trail changed from 191/146 to 71/191. The reference seam mean absolute RGB difference was 0.67 out of 255.
- Checks · `bun run check` passed strict types, 39 tests and Vite build. `bun run test:browser` passed ten checks, including cancellation and all 360 observed frame positions in the loop sample. `bun run test:render` passed 360 full-size source captures and ten assertions. `bun run test:delivery` passed the real clean loop, seek, both 1920 × 1080 imports, cinematic fades, byte-preserved originals, matching CLI rebuilds and unchanged layered artwork.
- Visual review · Inspected the source and decoded approval sheets, clean peak, WebP poster, cue edit, export error, contain and crop proofs. The glint reaches the right wall at six seconds, labels sit outside the screens, and the clean clip has no wall. The offer remains readable at 255. Contain retains the full composition with bars. Center crop removes the wordmark and offer on this portrait-to-landscape conversion.
- Paths · `src/build/{capture,edge,delivery,flat,media,proofs}.ts`, `src/server/doctor.ts`, `tests/{capture,delivery,render}.integration.ts`, `tests/media.test.ts`, `browser/full-delivery.spec.ts`, package.json, README, STATUS and docs/{ARCHITECTURE,DECISIONS,DESIGNER,TESTING}. No new package dependencies.
- Repeated the full build in an empty `STUDIO_WORKSPACE`. Package `ad-555228a6f86a4297bbf0f6910621c774` passed inspection and matched the reference SHA-256 hashes for video, RGB, poster and approval sheet exactly. Manifest IDs are intentionally different.
- Clean setup · Temporary copy with `BUN_INSTALL_CACHE_DIR` pointed at the existing `node_modules/.cache` and explicit tool paths to the local copies. `bun install --frozen-lockfile` installed 35 packages. `bun run doctor`, `bun run check`, `bun run test:browser --grep "saved cue edits"` and `bun run test:media` passed. Registry installation remains untested. `git diff --check` passed with Windows line-ending warnings. Only source, tests and documentation are in the change set.

## Previous session · M2

- 2026-12-19 · Windows PowerShell 5.1, Bun 1.4.0, Node 24.19.0 and installed Edge. Git is now present. Started on clean main at d8a3180. M2 edits remain uncommitted. Checked the file inventory and diff. No example modifications, generated media or workspace data in the change set.
- Paths · package.json, bun.lock, src/core (schema, source and evaluation), src/server (routes, storage, image preparation and CLI), src/render (artwork and masks), src/studio (editing, history, library and aspect-aware preview), tests, browser, README and docs/{DESIGNER,AD_FORMAT,ARCHITECTURE,DECISIONS,TESTING}. See D11–12 for revision costs and pngjs.
- Local work · The original opens at / on frame 180. Projects lists Golden Hour (p-e49d7fff747c42ad8db842379163e00b) and Blue Hour (p-8c3e96a30f9c4bf186ad591dc8eba842) at revision 1 under ignored workspace/projects. Re-create from the two briefs on another checkout. Creation always adds a new ID. Back up the workspace separately. Earlier revisions and uploads can accumulate. No pruning or automatic draft save.
- Rendering · Reuse createRenderer in src/render/draw.ts with the saved source, evaluated operations and decoded PNG map. Keep inspection out of capture. The 100-zone wall preview remains cinematic. Saved hybrid mode is for T07. No physical adapter, camera or microphone use.
- Environment · Registry inaccessible. Used a local cache for pngjs 7.0.0 and verified its lock integrity against the cached npm tarball. Fresh install tested using `$env:BUN_INSTALL_CACHE_DIR = "$PWD\node_modules\.cache"`. Normal check, demo and browser commands passed without overrides. PowerShell 7, a registry install and physical operation remain unverified.

## Evidence log

- 2026-12-19 T06/T07 partial · The previous run stopped at media preflight. Resolved above. The workspace had three local projects, including an additional revision-one campaign.
- 2026-12-19 T06/T07 partial · `bun run validate-ad ./examples/aurel`, `bun run check` (39 passed, strict types, production build), `bun run test:browser` (10 passed, missing-tool branch), `bun run test:render` (360 source frames in about 28 seconds, 10 assertions) and `git diff --check` passed. A shared timing refactor initially changed the missing-marker diagnostic. Restored scene validation order and the existing regression test passed unchanged. A fresh temporary copy with cached `bun install --frozen-lockfile` passed check and `bun run test:browser --grep "saved cue edits"`. Removed that temporary copy. No servers left running.
- 2026-12-19 visual review · Inspected `proofs/cue-edit.png`, `proofs/export-dialog.png` and `proofs/source-wall.png`. Edited cue moved spill left. The reference source sheet shows the glint at 120, right-side trail and bloom at 180, readable offer at 255 and consistent framing across the seam. Exact clean PNG at 180 survives changing cue intensity and changes when the marker moves to 195. The cinematic source sheet is separate from pending final hybrid approval. Track length, edge traversal, smoothing, synthetic file corruption, binary streaming and child cancellation passed independently of FFmpeg.

- 2026-12-19 T05 · `bun run doctor`, `bun install --frozen-lockfile`, `bun run check` (31 tests, strict types and production build) and `bun run test:browser` (nine passed). A fresh temporary checkout from local files also passed frozen install, check and `bun run test:browser --grep 'create, transform|two briefs|local product'`. Reviewed proofs/{golden-hour,blue-hour,blue-mask,blue-peak,landscape,landscape-peak,narrow-editor}.png. Corrected one-pixel round bottle baseline discrepancy. Exact portrait base, proportional landscape fit and applied marker reload pass.
- 2026-12-19 T05 · `bun run validate-ad ./examples/aurel`, `bun run create-ad ./examples/briefs/golden-hour.json`, `bun run create-ad ./examples/briefs/blue-hour.json` and validate-ad on both printed directories passed. Opened all three independently in Edge on dev and demo. Direct workspace file requests denied (403/404), project API without editor header denied (403), q + Enter exited cleanly.

- 2026-12-19 T04 · Clean main d8a3180 reproduced the 24/6 baseline. Added revision storage, validated raster copies, editor, project picker, undo and recovery. bun run check passed (28 tests) and bun run test:browser passed (8). Verified restart in a path with spaces, interrupted pointer replacement, stale-tab recovery to a new copy, byte-identical originals, missing files, rejected uploads and junctions, plus visual review of proofs/projects.png and proofs/cutout.png.

- 2026-12-19 T01/T03 final · `bun run dev` and `bun run demo` each reached frame 180 with real local health in Edge. The terminal did not reliably pass Ctrl+C. Added and verified `q` + Enter, clean exit code 0 and same-port restart. Re-ran `bun run check` and `bun run test:browser` successfully after shutdown changes.

- 2026-12-19 T03 · bun run check passed. bun run test:browser passed 6 tests in Edge, including frame 180 clean RGBA equality with light on and off, isolated layers, linked 195 peak and reset, keyboard, scrub, narrow drawers, real-time loop and network/media checks. Observed all 360 positions in one 12.2 s run. Frame delivery varies with load. A fresh directory using bun install --frozen-lockfile from cache passed bun run check and bun run test:browser --grep 'local service|right peak'.

- 2026-12-19 T02 · Added src/core, src/lighting, tests/scene.test.ts. bun run check passed 24 tests, strict types and Vite build. Independent linear-light calculation confirmed right center RGB [196,148,89] at 180. Direct, stepped and reverse seeks, seed isolation, validation, cue timing and marker shift passed on untouched JSON.

- 2026-12-19 T01 · bun install --frozen-lockfile, bun install, bun run doctor, bun run check passed. Started, fetched /api/health and closed twice via start(). Playwright's subprocess cleanup hung on Windows. Switched to browser/run.ts with explicit shutdown. bun run test:browser passed retry against real API and released port 5173.
