# Acceptance and evidence

Use the [roadmap](ROADMAP.md) IDs. Record results in [STATUS.md](../STATUS.md), including command, environment, outcome and one reproducible check. A passing type check alone cannot establish visual quality or synchronization. A local receiver cannot establish output on a physical wall.

## Test levels

- Fast tests should run offline against temporary data. Cover schema parsing, deterministic scene evaluation, time conversion, cue math, byte layout and device mapping. Do not write into tracked examples.
- Integration tests should exercise the real local HTTP service, fixture uploads, revision conflicts, render jobs, cancellation, package validation, local range requests and simulated receivers as features land.
- Browser tests should select controls by role or label, exercise actual interactions and inspect frame or pixel evidence. Run one clean install smoke test for each milestone. Keep media and browser tooling pinned. Distinguish browser setup from the normal operator launch.
- Visual reviews should examine the initial portrait framing, layer isolation, peak timing, light direction, alternate silhouette and loop. Capture comparable frames using the same renderer, dimensions, fonts and seed. Explain any pixel tolerance for encoded output. Never hide regressions by replacing reference images without reviewing them.

## Task acceptance

| Task | Required demonstration or test |
| --- | --- |
| T01 | Install from the root. Start the app with one command, fetch real health data and exercise the browser view. Stop and restart cleanly. Missing optional FFmpeg or physical hardware must not block M1. Record actual URL, tool versions and working commands. |
| T02 | Load all reference documents. Reject a bad role, duplicate element, unknown asset, cyclic binding, missing marker, invalid time, escaping path and unknown major version. Compare evaluating frame 120 directly with stepping to it and seeking backward. Verify a different seed changes only seed-dependent artwork. |
| T03 | Work through the browser walkthrough below. Inspect 1366 × 768 and 1920 × 1080 layouts, keyboard operation, narrow review mode and the loop seam. Confirm there are no controller packets or camera requests. |
| T04 | Create, save, reopen after server restart, duplicate and edit a project. Exercise undo/redo and a stale second-tab save. Interrupt a write and verify the last revision is intact. Test a missing asset, invalid upload and a project path containing spaces. |
| T05 | Produce Golden Hour and Blue Hour using their separate briefs and the same template. Compare masks, shadows, baseline, headline and colors. Replace a local transparent product without code changes. Verify changing the duplicate never changes its source. Inspect portrait and landscape fit. |
| T06 | Run a small real encode and inspect timebase, zero start, frame count, dimensions, silent audio policy and successful decode. Normalize a flat MP4 and keep it labeled flattened. Cancel a running job. Reopen the previous output. Test unavailable encoder and damaged input. |
| T07 | Run the 1080 × 1920 portrait build at 30 fps. Verify 360 video frames, 108,000 lighting bytes and the four declared members. Compile all modes, compare repeated builds, check all edges and compare clean video to proofs. A cue-only edit preserves the video. A marker edit moves both outputs. Reject a modified payload. |
| T08 | Move the package to a separate temporary workspace with no campaign sources, internet or development server. Verify local activation, media ranges, seek, pause, loop, restart and operator exit. Test corrupt video, truncated lighting, dropped callbacks, stale epochs and a missing active package. Keep the last valid selection. |
| T09 | Apply both sample profiles to one track. Check corner order, motion, offsets, physical byte count, output cap, pause, stop and stale messages. Inject slow and failed transport. The player must remain responsive. |
| T10 | Capture real DDP bytes on a loopback receiver only. Inspect channel order, offsets, order of chunks, sequence and final push. Use an additional long synthetic strip that forces more than one packet. Test unarmed startup, a second client, invalid destination, session expiry and stop. Label the result as loopback. |
| T11 | At frame 120, change simulated x and proximity. Verify relative travel, masked highlight, stable wordmark, bounded glow and no exposed edges. Reset to the baseline. Compare source and compiled bytes before and after. Complete fresh setup, documented launch, smoke tests and a software release summary. |

## Browser walkthrough for the first milestone

Run `bun run check` for fast checks. With port 5173 free, run `bun run test:browser` for the Edge walkthrough. The runner builds and hosts Studio, writes local screenshots to `proofs/` and releases the port. Compare `contact-sheet.png`, `stage.png`, `effects.png`, `subject.png`, `dark.png` and `zones.png`. The suite compares unencoded RGBA without tolerance. At the shifted peak it hides dust and branding because particle motion continues and the headline starts fading in at 190. The lighting comparison at 180 includes all five visual roles. Playback samples over 12.2 seconds check actual wrap and travel, without assuming every repaint arrives.

1. Start `bun run demo` after dependency setup. A complete original bottle appears against a plum stage. The workspace lists all six roles. The wall is distinct from the display. Play and pause without losing selection.
2. Seek to frame 120. Hide the subject. The complete stage should remain with no bottle, detached shadow, reflection or trail. Restore it. Hide only atmosphere and confirm bottle geometry is unchanged. Solo the subject and reset.
3. Pause at frame 165. Disable visual effects and check that the glass highlight disappears while the bottle and authentic label remain. Restore effects. At frame 180 toggle environmental lighting and compare **only the clean canvas**. The on-screen trail must remain pixel-identical, while the right-wall glow disappears and returns.
4. Move the shared exit marker to 195. Check the cue peak and trail at 6.5 seconds. Reset to 180. Step across the end of the loop, then inspect the motion at normal speed. At 255 hide branding without disturbing the product.
5. Test Space, arrows, Home and focus handling. Check that the current frame, slider, artwork and light stay synchronized. Note visible defects and verify fixes after refresh.

## M2 repeatable checks

- `bun test tests/store.test.ts tests/template.test.ts` exercises local HTTP and temporary stores, including paths with spaces, restart, bad uploads, junctions, missing files, exact original bytes, stale writes and a forced interruption between revision rename and pointer publication. CLI fixtures include product, background and logo overrides. Golden Hour must normalize to the reference.
- `bun run test:browser` uses a disposable workspace. The editing tests exercise both tabs, saving a conflicted draft to a separate ID, reload, undo, redo and an unsaved-change warning. The synthetic product has an internal hole. The reflection must respect that hole through save and reload.
- Review `proofs/golden-hour.png`, `blue-hour.png`, `blue-mask.png`, `blue-peak.png`, `cutout.png`, `landscape.png`, `landscape-peak.png` and `narrow-editor.png`. Compare baseline, outline, label, shadow, copy and light. The browser checks the bottom occupied pixel of both portrait silhouettes and compares the landscape ratio at the different backing sizes.
- Run the creation commands in the [README](../README.md). Validate the printed directories, restart Studio and reopen both through Projects. Creation always adds new local campaigns. Set `STUDIO_WORKSPACE` to a temporary directory for disposable checks.

## Exact numerical checks

| Input | Expected result |
| --- | --- |
| 30 fps, 360 frames, 0 ms offset, loop enabled | 0 s → 0, 4 s → 120, 6 s → 180, 11.99 s → 359, 12 s → 0 |
| 6 s with +100 ms or −100 ms | 183 or 177 respectively |
| 0 s with −100 ms | 357 when looping, 0 when clamped |
| Frame 180, first right-edge sample | Byte offset 54,054 from the start of the RGB track |
| 100 simulated loops plus 4 seconds | Frame 120 with no accumulated drift |
| Four solid test edges | Top red, right green, bottom blue and left white. Add a traveling point to distinguish forward and reverse order. |
| 100 and 200 simulated RGB LEDs | 300 and 600 mapped bytes per frame. In the reversed profile LED 0 reads canonical slot 199. |
| Full white, unit gain and brightness with 0.25 ceiling | Each output channel is at most 63. |

## M3 verification

1. Run `bun run doctor`, `bun run check` and `bun run test:browser`. Inspect `proofs/cue-edit.png` and `proofs/export-dialog.png`. The delivery browser check exercises the missing-tool message when tools are absent and job cancellation when installed.
2. Run `bun run test:render`. This renders all 360 clean source frames, checks that cue intensity leaves the exact peak PNG unchanged while moving the marker changes it, and writes `proofs/source-wall.png`. This evidence covers source capture only.
3. With both tools available run `bun run test:media`. This separate suite fails on missing dependencies. The 12-frame fixture exercises encode, ffprobe timestamps, decode, contain and crop, corrupt input, cancellation, immutable delivery, video reuse, all modes, marker edits and tamper detection. Compare decoded RGB to the clean Canvas with mean absolute error under 8 per channel on each frame. This allows lossy H.264 quantization and reduced chroma resolution. Hash comparisons on reused video and RGB8 tracks are exact.
4. Run the [full build and inspection](../README.md#export-and-inspect). Check 1080 × 1920, 30 fps, 360 frames and 108,000 lighting bytes. Check exactly four package members, clean poster at 255, labels outside the five screens and right-edge spill at 180 only on the wall. Review the clean video, compare against source and inspect the loop in motion. Repeat with a cue edit and a shared marker edit to 195. Record versions, output paths and any discrepancies. Keep the generated files local.
5. Run `bun run test:delivery` separately with port 5173 free. The Edge test builds the reference through Studio in a disposable workspace, plays the clean video through wrap, seeks to six seconds and imports it through **Export → Flattened MP4**. It checks both landscape fits, original bytes, the cinematic fade, matching payloads after CLI rebuild without a mode override and the unchanged layered artwork and revision. Review `proofs/clean-peak.png`, `proofs/contain.png` and `proofs/crop.png`. The first includes the browser’s video controls. The crop intentionally trims portrait artwork. Run the browser and media suites serially to avoid competing capture processes.

## M4 offline verification

1. Use `bun run check` for both production builds, timing, stale callbacks, RGB offsets, interpolation, wiring, gain, ceiling and receiver tests. The slow-sink test submits 1000 messages while the first one is blocked and checks that only the newest pending frame follows.
2. Free port 5174 and run `bun run test:player`. It renders a fresh reference by default. For an existing Golden Hour hybrid build, set `$env:PLAYER_TEST_PACKAGE` to its package path before testing. The harness runs the three production files in a separate temporary directory, disables media tool overrides there, imports only the four package members and blocks all nonlocal browser requests. Node and Playwright drive the browser from the test workstation.
3. Check media range bytes and error responses, signed timing, seek and wrap, pause, fullscreen exit, kiosk fallback timing without video callbacks, lost lighting and continuous video. Repeated service launches remove the transfer, reject damaged payloads and bad frame timing, and restore the previous ID after a missing active package. With no valid package the operator gets a recovery view and the kiosk remains black.
4. Inspect `proofs/player-{review,offer,kiosk,narrow,corners,reversed}.png`. Labels and the simulated wall must disappear from the audience view. Check the wire strip reverses while all four test edges remain correctly placed. The walkthrough exercises travel, transport delay, failure, recovery, pause and stop. HTTP checks cover exclusive sessions, bad settings, stale epochs and stop. This is software simulation only.

## M5 software verification

Run the suites serially. Free TCP 5173 and 5174 and loopback UDP 4048. No LAN destination or equipment is required.

1. `bun run test:transport` includes a local UDP receiver independent of the sender. Six frames of 1,001 synthetic pixels must reconstruct exactly with payload sizes 1440, 1440 and 123, byte offsets 0, 1440 and 2880, sequence wrap and only the last push. Check invalid addresses, byte limits and write failure. These cases also run in `check`.
2. `bun run test:player` exercises both launch modes with disposable data and UDP confined to 127.0.0.1. It checks no traffic before arming, rejected ownership and settings, stale requests, actual package RGB at frame 183, idle blackout, expiry, stop, injected send failure and fullscreen S. Inspect `proofs/player-ddp.png`. This is loopback evidence only.
3. `bun run test:browser` includes the frame 120 walkthrough. Inspect `proofs/viewer-left.png` and `proofs/viewer-right.png`. Check opaque coverage, fixed base, isolated subject and wordmark, highlight within the mask, independent proximity response and exact RGBA reset. `bun run test:delivery` compares the three original source files and the video, RGB, poster and approval sheet from independent builds with and without viewer input. Manifest IDs differ by design.
4. Repeat setup in a clean source tree with `bun install --frozen-lockfile`, `bun run doctor`, `bun run check`, and the browser and Player smoke checks. Include the other media and rendering checks above for a software release. Keep any tool, installation or field limitations in [the handoff](../STATUS.md).

## M6 interactive authoring

Use the [extension matrix](../PostM5/guides/ACCEPTANCE.md) alongside the checks above. T12 retains a source, package and reader baseline. T13 compares the application reducer to all 18 trace rows and exercises scoped input in Edge. T14 covers bounded asset import, alpha, fitting, fallback and replacement. T15 verifies authored defaults, independent exports, clean frame probes, the existing v1 reader, damage and performance. Keep physical tests separate.

1. Keep the supplied kit for test inputs. Run `node PostM5/examples/check-reference.mjs`, `bun run doctor` and `bun run check`. The independent reference check covers the kit. The app reducer is exercised by `tests/interaction.test.ts`. The GLB tests also generate corrupt and oversized inputs and embedded textures.
2. Run `bun run test:browser` with WebGL 2 available. Check `proofs/interaction-2d.png` and `proofs/model-{gold,mask,fallback}.png`. At half resolution expect the base at row 681 ±2 and no vertical pulsing. Compare the same pinned Edge frame directly and by stepping from 119. Allow a maximum 3/255 channel difference and mean below 0.05/255 for 3D raster rounding. The isolated glint check excludes the detached trail and shadow. The 2D checks keep their exact comparisons.
3. Run `bun run test:m6` with local media tools. This adds a disposable end-to-end walkthrough and `tests/m6.integration.ts`. Inspect `proofs/m6-{left,blue,group,right,clean}.png`. Expect −9° on Gold at 800 ms, a single Blue swap at 1,300 ms, centered Blue at 2,500 ms, Gold on departure and cleared counts after reset. Watch the terminal for elapsed import, reopen and export times, observed frame changes at 1:1 and sampled JS heap. These figures exclude GPU memory.
4. The two Blue exports use the same saved revision and may reuse verified encoded frames. Compare source JSON and video, lighting and poster bytes, then compare decoded frames 0, 120, 165, 180, 255 and 359. Each clean seek must average under 8 levels of RGB error versus the compressed frame. Mean decoded seam difference must stay under 4. Check the authored peak and the right-side track. Rebuild from a separate copy with an empty cache and require identical video, poster and lighting bytes. Corrupt only a temporary copy, test cancellation and remove fonts from the capture input. Verify the approved package again.
5. For a retained example, run `bun run demo:3d` instead of the disposable walkthrough. Use the printed paths with `bun run validate-ad` and `bun run inspect-ad`. For compatibility testing in a fresh shell, set `$env:PLAYER_TEST_PACKAGE` to the Blue package and `$env:PLAYER_TEST_DIST` to a preserved M5 Player directory. Run `bun test ./tests/player.integration.ts`. The standalone installation receives only the four package members. Run the remaining [regression suites](../README.md#verification) in an ordinary shell.

## Field pilot F01

After the software checks, arrange an authorized installation test. Keep a separate dated record with display model, OS/browser, controller firmware, strip arrangement, chosen ceiling and measured timing. Keep private addresses and credentials out of shared records.

- Confirm the installation and power arrangements have been checked by the responsible installer. Start dim. Identify all four corners from the front. Verify a slow sweep and stop control before playing the ad.
- Compare the right-edge event to the monitor. Measure visible lead or lag, adjust the signed offset and repeat. Record the method and range observed. Never claim frame-accurate physical sync based on an API callback.
- Test controlled controller loss and recovery, loss of internet, player restart and approved power restoration. Confirm fallback behavior and startup state. Ensure the screen never exposes debug controls.
- Run a full business day and record playback interruptions, drift, resource trends, operator interventions and field observations. Assess wall color and spill in actual ambient conditions. Report results by installation and identify what remains unverified.

## Handoff rule

Mark each software task verified only with observable evidence. A missing browser, codec, Windows host or device is a specific verification gap. Keep the affected check open and proceed with independent work. Preserve the last known working launch command and give a single next action.
