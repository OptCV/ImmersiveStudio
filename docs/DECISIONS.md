# Decision log

These starting decisions implement the web-first brief. They are design choices, not results of a hardware benchmark. Keep previous entries when a decision changes. Add an ID and mark the old entry superseded.

| ID | Decision | Reason and cost | Reconsider when |
| --- | --- | --- | --- |
| D01 | Build browser views with a local Bun and Hono service. | Designers can work in a familiar browser. Local file storage, media tools and optional network output require a running local process. | A deployment requires a managed desktop shell, or distribution moves online. |
| D02 | Share one pure TypeScript evaluator and one Canvas 2D renderer. | Preview and export use the same scene. Exact capture needs a controlled browser and fonts. | Profiling shows a real rendering bottleneck or a campaign requires 3D. |
| D03 | Keep six creative roles independent of draw order. | Shadows, masks and cues can be reused. The editor must model dependencies explicitly. | A new role has behavior the existing model cannot express. |
| D04 | Keep editable campaign, compiled output and device configuration separate. | A master can be reworked. The small playback package needs no design assets. A live experience needs a separate future variant. | A live scene has verified recovery and resource limits on the target computer. |
| D05 | Compile logical RGB samples offline and map at the venue. | Reuse one approved package across installations. A new edit requires rebuilding its affected tracks. | Viewer-driven scenes require live sampling. |
| D06 | Default to simulation. Use a local DDP bridge for the first physical adapter. | The same service can enforce output limits and keep the controller address out of project data. Direct browser WebSocket output remains an optional experiment. | Measured transport behavior or deployment constraints favor a different adapter. |
| D07 | Keep one repository, one local workspace and one lockfile. | Simple setup for one operator. Revision checks handle stale tabs, without collaborative editing. | Multiple users must coordinate live changes. |
| D08 | Ship an original, silent, 12-second portrait demonstration first. | A visible result exposes timing and layering problems early. Audio and additional display formats need their own proof. | The demonstration succeeds and a customer requests more formats. |
| D09 | Run Vite 8.4 and Hono 4.13 under one Bun 1.4 process. Dev proxies to an ephemeral loopback port. Demo serves a fresh build and API together. | One URL and shutdown owner. Demo pays a small build cost. The browser runner uses the same start and stop functions after automatic subprocess cleanup failed on Windows. | Production package playback needs its own installed service. |
| D10 | Use local Newsreader 5.3 via Fontsource and request a consistent readback path for Canvas 2D. | Edge changed raster paths during repeated pixel reads. The software-friendly context keeps inspection repeatable at the cost of potential GPU acceleration. Browser tests compare exact RGBA. | Profile full-size T06 capture with its pinned browser. |
| D11 | M2 stores complete revisions and replaces a small current pointer under one local writer. | Restart and interrupted-publication tests preserve the last saved revision. Opaque directories prevent a retry colliding with a partial save. Repeated assets consume more disk. | Revisit retention or writer coordination before multiple services or large media collections. |
| D12 | Decode uploads using Bun.Image and use server-only pngjs 7.0.0 to inspect alpha, trim padding and verify the bounded PNG derivative. | Bun.Image supplies local codecs. The extra dependency provides pixel access without a second browser renderer. A transparent cutout test covers trim, original bytes, mask and baseline. | Revisit for a native raw-pixel API or color-managed import. |
| D13 | Pin the installed Edge version for offline Canvas capture through the existing Playwright dependency. | Source capture uses the editor's painter and local fonts. A browser update blocks new capture until checked. Editor preview stays available. | On an Edge update compare the source sheet and full integration checks before updating the pin. |
| D14 | Stage a whole delivery beside immutable previous deliveries. Keep a small local index of visual inputs and reuse a validated video copy. | An independent ID, hashes and full copies keep old packages portable after cache loss. Costs extra disk and validation time. | Revisit for large collections or multiple concurrent builders. |
| D15 | Run Playwright capture and proofing under the existing Node 24 toolchain, one local child per Edge session. | Repeated Windows runs under Bun stalled in Playwright script injection and browser shutdown. Bun now waits for a single PNG, flushes the encoder and requests the next frame. This costs process startup and a local JSON transfer. No new dependency or listening socket. | Revisit if native Bun driver tests become reliable on Windows. |
| D16 | Ship Player as its own Bun service and browser bundle on 127.0.0.1:5174. Install a verified copy with the CLI. Recheck timing and hashes locally and decode in the browser before committing the selection. | The target needs Bun and an AVC-capable browser. No editor or media tools are loaded. Extra copies and validation cost disk and startup time. The MP4 reader targets Studio’s single-track, unfragmented output. | Revisit for a different container or multi-display installation. |
| D17 | Use an exclusive loopback simulation session. Keep one request in flight and replace a single pending sample. Reuse the device-independent mapping function. | A delayed receiver skips samples without blocking video. The short idle cutoff keeps abandoned output dark. Diagnostics illustrate order and brightness limits only. | Revisit transport pacing and session policy with T10 loopback evidence. |
| D18 | Use mutually exclusive Player launch modes and the existing latest-sample POST session for opt-in DDP. | The private profile and arming decision stay separate from creative content. A fresh instance ID prevents an old page from arming a changed installation. UDP provides no delivery acknowledgement. | Revisit after measuring latency and fallback in F01. |
| D19 | Pass normalized viewer values through transient inspection. Mask the displaced glint at the preview resolution. | A fitted glint masked before resizing leaked one alpha level beyond the fitted bottle. One reusable display-sized buffer keeps the shifted highlight inside the silhouette. Capture retains the authored path. | Revisit if a live scene format is approved. |

## New entry template

- ID, date, status and superseded ID if applicable
- Problem observed and relevant user direction
- Decision, alternatives considered and cost
- Affected files, data migration or rollback
- Tests or measurements supporting the change
- Condition for revisiting it

Prefer a short entry for an important change. Routine implementation notes belong in the handoff.
