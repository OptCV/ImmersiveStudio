# Current project state

This is the single working handoff. Edit it as work progresses. Keep the task IDs aligned with [the roadmap](docs/ROADMAP.md). Preserve any outstanding failures and the most recent passing evidence.

## Resume here

- **Stage** · M2, editable campaigns. M1 verified.
- **Active task** · None.
- **Next action** · T04. Add a temporary-workspace integration test for creating a writable copy of the AUREL template and reopening it after service restart. Implement the local project store in src/server against that test.
- **Current evidence** · 24 fast tests, six Edge checks and clean-install smoke passed. Visual review complete.
- **Last working launch** · `bun run demo` at http://127.0.0.1:5173 on Windows. Type `q` and press Enter in the terminal to stop. Both servers stopped after testing.
- **Open blockers** · None for T04. Keep the examples read-only. Durable edits, exports, package playback and controller work are later tasks.
- **Output mode** · Simulation. Any physical verification needs separate evidence.

## Task register

Use `queued`, `active`, `blocked`, `verified` or `deferred`. Mark verified only when its acceptance checks pass. For each verified row point to a repeatable command, test name, proof or dated evidence below. Update the active task and next action above at the same time.

| ID | Deliverable | State | Evidence or blocker |
| --- | --- | --- | --- |
| T01 | Browser and local service | verified | tests/api.test.ts, browser/health.spec.ts, restart below |
| T02 | Validated six-role scene and deterministic evaluation | verified | tests/scene.test.ts |
| T03 | AUREL browser preview and simulated halo | verified | browser/studio.spec.ts, browser/layout.spec.ts and visual evidence below |
| T04 | Local editing, saving, duplication and recovery | queued | — |
| T05 | Two campaign variants from one template | queued | — |
| T06 | Rendered ad and flattened-video import | queued | — |
| T07 | Lighting compiler, package and proofs | queued | — |
| T08 | Offline browser player and media clock | queued | — |
| T09 | Profiles, calibration and simulated transport | queued | — |
| T10 | Local WLED adapter and loopback tests | queued | — |
| T11 | Simulated viewer and software release checks | queued | — |
| F01 | On-site hardware and business-day pilot | deferred | Requires a configured installation and authorization |

## Last session

- 2026-12-19 · Windows build 26300, Windows PowerShell 5.1 (pwsh alias inaccessible), Bun 1.4.0, Node 24.19.0, Edge 159.0.4402.55. No Git metadata. Fresh starter inspected directly.
- Paths · Added root package, lock, configs, index, .gitignore, src/{core,lighting,render,studio,server}, tests, browser and public/newsreader-license.txt. Updated README, docs/TESTING.md, docs/DECISIONS.md (D09–10) and this handoff. Reviewed the file inventory directly. No original examples changed.
- Runtime · The reference opens paused at frame 180. Fit uses 540 × 960 backing resolution, 1:1 uses 1080 × 1920. The read-only layered v1 reader supports the named JSON members and built-in assets only. The draft evaluates authored cues at 100 zones. Keep hybrid in the source for T07. No controller adapter, camera or microphone use.
- Environment · Registry inaccessible and global cache read-only here. Used cached packages with `$env:BUN_INSTALL_CACHE_DIR = "$PWD\node_modules\.cache"` for installation. Normal check, demo and browser commands passed without overrides. PowerShell 7 and a network install were not verified. FFmpeg and ffprobe absent, optional until M3. No physical trial.
- Reviewed generated Edge proofs · `proofs/studio-{1366,1920,1093,390}.png` (1093 × 614 approximates laptop zoom), `proofs/contact-sheet.png`, frames 0, 120, 165, 180, 255, 345 and 359, isolated stage, subject, effects, dark wall and zones. Clear stage behind the bottle, visible right trail, intact offer and no visible seam flash. Fixed halo dithering, Canvas readback variability and Fit retaining zoom scroll. Regenerate locally with `bun run test:browser`.

## Evidence log

- 2026-12-19 T01/T03 final · `bun run dev` and `bun run demo` each reached frame 180 with real local health in Edge. The terminal did not reliably pass Ctrl+C. Added and verified `q` + Enter, clean exit code 0 and same-port restart. Re-ran `bun run check` and `bun run test:browser` successfully after shutdown changes.

- 2026-12-19 T03 · bun run check passed. bun run test:browser passed 6 tests in Edge, including frame 180 clean RGBA equality with light on and off, isolated layers, linked 195 peak and reset, keyboard, scrub, narrow drawers, real-time loop and network/media checks. Observed all 360 positions in one 12.2 s run. Frame delivery varies with load. A fresh directory using bun install --frozen-lockfile from cache passed bun run check and bun run test:browser --grep 'local service|right peak'.

- 2026-12-19 T02 · Added src/core, src/lighting, tests/scene.test.ts. bun run check passed 24 tests, strict types and Vite build. Independent linear-light calculation confirmed right center RGB [196,148,89] at 180. Direct, stepped and reverse seeks, seed isolation, validation, cue timing and marker shift passed on untouched JSON.

- 2026-12-19 T01 · bun install --frozen-lockfile, bun install, bun run doctor, bun run check passed. Started, fetched /api/health and closed twice via start(). Playwright's subprocess cleanup hung on Windows. Switched to browser/run.ts with explicit shutdown. bun run test:browser passed retry against real API and released port 5173.
