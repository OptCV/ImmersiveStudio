# Architecture and implementation boundaries

## Runtime model

The workstation runs the authoring service and browser. The production export uses the same renderer in a controlled local capture process. Each monitor installation runs a small local playback service and fullscreen browser. The operator copies a validated package to that machine. A disconnected internet cable must have no effect on playback. If a network controller is in use, its local link is still required.

```mermaid
flowchart TD
    A["Studio in browser"] --> B["Editable revision"]
    B --> C["Shared scene evaluator"]
    C --> D["Canvas preview"]
    C --> E["Frame capture"]
    D --> F["Wall simulation"]
    E --> G["FFmpeg and lighting compiler"]
    G --> H["Portable playback package"]
    H --> I["Local browser player"]
    I --> J["Monitor"]
    I --> K["Media time and logical RGB"]
    K --> L["Device mapping"]
    L --> M["Simulator"]
    L --> N["Local WLED adapter"]
```

## Repository layout

Use one root package, TypeScript strict mode, one Bun lockfile, common tooling and no workspace manager. Existing equivalent paths are fine. Introduce directories as they become necessary.

| Suggested path | Responsibility | Boundary |
| --- | --- | --- |
| `src/core/` | Zod contracts, timeline, interpolation, normalized input and scene evaluation | Portable TypeScript. No React, browser, process, transport or disk dependencies. |
| `src/render/` | Canvas drawing, asset loading, text layout and mask handling | Uses evaluated drawing operations. No storage or lighting I/O. |
| `src/lighting/` | Edge sampling math, cue envelopes, mixing, track I/O on byte arrays and mapping | Pure logic shared by browser, builder and service. |
| `src/studio/` | React routes, editor state, selection, inspector, timeline and wall preview | Keep transient controls out of project data. |
| `src/player/` | Local package review, kiosk, media clock, stale-event handling | Should not need the source project or editor. |
| `src/server/` | Hono application, local workspace, job state, validation and range responses | Own filesystem operations and local permissions. |
| `src/build/` | Preflight, frame capture, FFmpeg, ffprobe, publishing and CLI | Local trusted process. No encoder binaries in browser code. |
| `src/devices/` | Session ownership, calibration, pacing, DDP and simulated sinks | Only this boundary can address a controller. |
| `tests/` | Units, fixtures, integration, browser and recovery tests | Temporary workspaces. No real network devices by default. |

Use a reproducible browser automation tool for end-to-end tests and capture if appropriate. Pin versions in the lockfile. Share the drawing functions between Studio, capture and any later live scene player. Preview scale can change the backing resolution, never the normalized layout. Avoid putting per-frame pixel data in React state.

## Suggested interfaces

```ts
type ViewerInput = {
  present: boolean
  x: number
  proximity: number
}

type SceneEvaluator = (
  project: ValidatedProject,
  frame: number,
  inspection?: { viewer?: ViewerInput, hidden?: readonly Role[], solo?: Role, hiddenIds?: readonly string[] }
) => EvaluatedScene

type LightSink = {
  submit(frame: number, rgb: Uint8Array): void
  stop(): Promise<void>
}
```

Treat these as boundary sketches. Derive the concrete project and output types from validated data. Both x and proximity range from 0 to 1. Default viewer state is absent with x = 0.5 and proximity = 0. A sink accepts the newest mapped frame and never stalls the clock. Imported campaign data cannot choose a renderer executable or a network destination.

The original three-field viewer input remains supported. Its generated backdrop travels up to 4% against the viewer within overscan, back dust moves 1.6% against them, front dust travels 7% with them and proximity scales cinematic gain up to 1.24. The glint moves up to 0.16 of its sweep inside the product mask. The plinth and imported backgrounds stay fixed.

### Interactive source preview and capture

The [focused adapter](../src/studio/Viewer.tsx) owns a session, sequence and monotonic interaction time. It coalesces pointer moves, discards interrupted drags and passes gesture edges and normalized state to the [pure reducer](../src/core/interaction.ts). The same reducer consumes the bundled synthetic trace at its recorded times. Hysteresis, group precedence, swipe and raise cooldowns and reset live here. Only four recent events are retained. A temporary presentation selects the active model, mask, palette, offer and lighting together. The inspector still edits the authored campaign.

This adapter adds reaction data to inspection. It uses 2.5% background travel, 5% front dust, vertical glint travel, a near offer, a brief shimmer and up to ±18° yaw. A directional tint mixes into the draft wall in linear light with weight at most 0.25 times proximity. Group and absence remove the personal component. The transport supplies the only campaign frame. No simulation state crosses the saved revision or export boundary.

The [local importer](../src/server/glb.ts) validates the GLB before the browser generates its hashed still. Project routes stage the model and still under the current project, then publish a [portable copy](AD_FORMAT.md#interactive-layered-110). The service checks bytes again before serving model data. The browser permits only embedded resources via blob URLs. Switching projects aborts stale requests and releases geometries, materials, textures and the WebGL context.

The [model pass](../src/render/models.ts) preloads two products in Studio. Capture prepares the authored selection only. Both use an orthographic camera, a fixed envelope for ±24°, local virtual studio lights, a reflection environment and sRGB output. The shared Canvas renderer projects a contact shadow from the lower silhouette, composites the transparent product, masks the glint at display resolution and draws the separate trail, front dust and branding. It never draws the wall. Capture fails on a missing font, model or WebGL context. The neutral PNG is an explicitly labeled preview fallback.

## Local service contract

Expose only operations needed by the current milestone. Serve the built web bundle and local API from one origin in production. In development proxy the API through Vite. Default to loopback, choose one documented URL, detect conflicts clearly and serve assets without internet dependencies.

| Operations | Expected behavior |
| --- | --- |
| `GET /api/health` | Service and format versions, capability flags and missing optional tools. No secrets or absolute paths. |
| `GET /api/projects` and `POST /api/projects` | List project summaries or create a new ID from a validated template brief. |
| `GET /api/projects/:id` and `PUT /api/projects/:id` | Load or save with expected revision. Return the new revision or a 409 conflict. Never silently overwrite a newer draft. |
| `POST /api/projects/:id/duplicate` and `POST /api/projects/:id/assets` | Create a separate working copy or stage a validated upload with a server-generated ID. |
| `POST /api/projects/:id/builds` | Snapshot a saved revision, lighting mode and quality preset. Return a job ID. Do not accept raw shell flags. |
| `GET /api/jobs/:id` and `POST /api/jobs/:id/cancel` | Phase, progress, recoverable warnings, failure reason, cancellation and resulting package ID. |
| `GET /api/packages/:id` and `GET /api/packages/:id/files/:file` | Validate manifest and serve only named members, supporting range requests for media. |
| `POST /api/player/activate` | Validate an installed package and switch the local active pointer. Retain the last working selection. |

For hardware mode, use a short-lived local session tied to the current package, player and profile. A same-origin WebSocket can carry playback epoch, frame index and explicit state transitions to the local service. The service reads the validated track and maps it to the authorized device. Drop late or previous-session messages. A second browser tab must not take over active output silently.

## File safety and failure recovery

- Keep trusted examples read-only. Use a configurable, app-owned local working directory for campaigns, staging, package revisions, profiles and logs. Keep it out of version control and outside the static web root. Avoid absolute source paths in portable files.
- Validate request origin and host, authorize state changes with a local session or equivalent safeguard, and reject foreign WebSocket origins. Keep the API private to the machine. No arbitrary URL fetches, remote fonts, live credentials, permissive cross-origin policy or directory listing.
- Use opaque IDs and canonical path containment. Reject traversal, absolute or drive paths, escaping symlinks or junctions, shell input, scriptable content and executable templates. Use safe filenames on Windows. Verify content type by decoding. Set bounded sizes, dimensions and job concurrency. Document chosen limits.
- Use trusted built-ins for illustrations. Treat imported text as literal content. Prefer raster uploads. Support SVG only through a safe offline rasterization path that rejects active content and external references. Passing arguments directly to FFmpeg avoids shell interpretation. Limit local media inputs to approved formats and protocols.
- Save a complete immutable revision in staging, validate it, then publish its directory and atomically update a pointer on the same volume. Preserve the prior pointer on errors. Recheck the expected base revision at publish time. Ensure a canceled process ends its child jobs. Remove only its own temporary files.
- An invalid manifest or corrupt video blocks activation. Continue the last valid package. If a previously verified light track later fails during playback, disable lighting, show an operator warning and keep healthy video going. Never show debug traces to customers.

### Implemented M2 workspace

The single local service owns edits. Access to project routes requires `X-Studio: editor`, a header requiring cross-origin preflight. The service disables CORS, checks the loopback Host and requires the exact Studio Origin on writes. This guards browser requests on the trusted workstation. Other local programs running as the operator are inside the trust boundary.

- POST a built-in brief to create. GET and PUT use the normalized `{campaign, scene, lighting}` source. PUT wraps it in `{expectedRevision, source}`. Duplication accepts a title, expected revision and optional unsaved source to fork. It always publishes under a new ID. Conflicts on PUT return 409.
- Upload a raw image with matching Content-Type, `usage` and `credit` query fields. GET `/api/projects/:id/assets/:key?revision=N` serves a validated working PNG only. Zero addresses staged artwork. The studio decodes before switching projects. It never displays an uploaded original directly.
- Bound JSON inputs to 512 KiB, image uploads to 12 MiB, 16 million pixels and 8192 pixels per side. Process one upload at a time. Retain at most three active file assets per source. Normalize PNG, JPEG and WebP to PNG with a 2048-pixel maximum side. Reject empty cutouts, misplaced file IDs and links.
- Store private work in `STUDIO_WORKSPACE` or ignored `workspace/`. Each `projects/p-…/current.json` names an immutable `r-…/` directory and revision number. Stage on the same volume, validate, rename the whole revision, recheck the base and replace the pointer in one synchronous publication step. No request can interleave publication within that service. Keep one writer per workspace. The CLI only creates new IDs.
- Unreferenced staging files, image uploads and earlier revisions may remain on disk. Only current pointers select projects. There is no automatic pruning. Keep backups, budget for repeated copies and avoid placing private work under public or build directories.

## Installed Player

- `bun run build:player` bundles the loopback service and review client independently of Studio. Only the built player files and Bun run on the display. `bun run play-ad` launches the existing bundle. See the [operator guide](OPERATOR.md) for startup. Player imports are CLI-only. The browser can select only the candidate or validated history IDs. The server checks Host and Origin, requires `X-Player: review` on mutations and restricts browser resources to the local origin.
- Package import shares path checks, hashes, poster decoding and the manifest reader with delivery. Before publication it checks single-track AVC sample descriptions, dimensions, decode cadence, sample count, edit lead and unique zero-based presentation slots in the unfragmented MP4. The browser also verifies duration, dimensions and decoding at both ends. This lightweight check assumes trusted Studio exports. Keep the builder’s full FFmpeg inspection for delivery.
- `GET /api/player` lists candidate, current and fallback IDs in preference order. `POST /api/player/activate` takes a package ID in the `id` field. It rechecks the installed copy and atomically replaces `active.json` with up to two ID and manifest digest pairs. File routes serve only declared payloads. Video supports single inclusive, suffix and open byte ranges, with 416 for invalid or multipart requests. The client rechecks light integrity every three seconds. Lost lighting stops the simulator and leaves video running.
- The viewer uses [video presentation timestamps](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback) with a media-time repaint fallback for missing callbacks. Seeking, wrapping and source disposal invalidate old callbacks. Light offsets apply only to receiver samples. The compiled wall remains on the original media timeline.
- The simulator reads verified lighting locally. Same-origin POSTs under `/api/simulation/` start one session for the active ID. A random session token authenticates frame, hold and stop requests. The receiver takes media time, epoch, sequence and validated profile settings. It never accepts a device destination or arbitrary pixel payload. The browser retains only the newest pending sample. Stop invalidates the session, and heartbeat messages never advance the clock. See [simulation behavior](LIGHTING.md#simulation-behavior).
- Only an explicit `--ddp` launch reads `PLAYER_HOME/device.json` and replaces simulation routes with `/api/ddp/`. Review receives the profile without its address, a loopback flag and a fresh instance ID. An explicit `arm` POST must match that instance and the active package. The exclusive session uses the same frame, hold and stop contract with the fixed device mapping and normal transport. `src/devices/ddp.ts` alone sends UDP. A restart invalidates old pages and sessions.

## M3 delivery boundaries

- `POST /api/projects/:id/builds` accepts a saved revision and lighting mode. Use `reference` for the read-only example. `POST /api/jobs/flattened` takes a bounded MP4 body and validated title, credit, orientation, fit and cue options. The job reads fixed local paths. Campaign data cannot provide executable paths or flags. All routes require the same Studio safeguards as project editing.
- Poll `GET /api/jobs/:id` and cancel with `POST /api/jobs/:id/cancel`. Recent jobs are in memory, limited to 20, with one build running per service. Only a successful job can serve its clean video and sheet via the fixed filenames under the job URL. The editor reviews bounded local blobs. Installed playback and media ranges belong to M4.
- The build process uses Playwright 1.63 with offline Edge 159.0.4402.72 and embedded local Newsreader 400 and 500. PNG frames cross one at a time to [FFmpeg](https://ffmpeg.org/ffmpeg.html) through image2pipe. Use libx264, CRF 17, veryfast and four encoder threads. Inspect all presentation timestamps with [ffprobe](https://ffmpeg.org/ffprobe.html). Verify silent CFR, 8-bit yuv420p, square pixels, BT.709 metadata, dimensions and zero start. Decode to RGB24 in bounded chunks. Retain edge statistics and up to five stills. Poster and proof pixels come from the decoded video.
- Bun starts `src/build/edge.ts` with Node 24 and a private IPC channel for each capture or proof. Only the locally built script runs as code. The driver passes scene data as arguments, waits for acknowledgement between frames and closes Edge on disconnect. Bun cancels a stalled worker after 45 seconds without progress.
- FFmpeg 9.1 omitted primaries and transfer tags on Canvas input with output flags alone. Both encoding paths now request limited range when scaling and attach BT.709 metadata to the filtered frames with `setparams`. Cache key version 2 invalidates earlier video lookups. Existing deliveries stay intact. This workflow assumes standard dynamic range footage and does not tone-map HDR.
- Bound media to 128 MiB per file, 4096 per side and 8.5 MP. Limit external footage to one upright H.264 video stream up to 60 seconds, crop scaling to 8192 per side, the source render budget to four billion pixels and lighting to 1.2 million triplets. Enforce a ten-minute child process timeout. The import path restricts demuxing to MOV/MP4 and local file access, with external data references disabled.
- Each new delivery is staged under `STUDIO_WORKSPACE/exports` and renamed to a fresh `ad-…` after verification. A saved project must still match the expected revision. Cancel and failure remove that job's staging directory. An abrupt process kill may leave incomplete hidden staging. The video index is disposable and excluded from portable packages. It keys on visual source and timing, artwork, fonts, capture bundle, browser pin, media versions and encoding settings. Flat inputs use their byte digest, framing and output geometry. Verify prior hashes and timing before copying. Increment the cache version in `visualKey` if changing filters outside the fingerprint.

## Rendering and publishing

Use one controlled renderer to capture the clean layers by integer frame. Wait for fonts, images and local generators. Stream frames with backpressure to FFmpeg. Remove audio, specify constant fps and a compatible pixel format such as yuv420p. Verify zero-based timestamps, orientation, dimensions, frame count and decoding before computing final lighting. Do not rely on elapsed wall time or canvas screen recording for export.

A build cache may reuse validated media only when all visual inputs match. Include referenced assets, fonts, dimensions, seed, visual marker values, renderer and encoder settings. A cue color edit should reuse video. A shared marker edit must invalidate video and light. Keep preview proofs separate from the playback directory.

## Commands to deliver by milestone

| Available by | Commands |
| --- | --- |
| M1 | `bun run dev`, `bun run demo`, `bun run doctor`, `bun run check`, `bun run build` |
| M2 | `bun run validate-ad ./examples/aurel`, `bun run create-ad ./examples/briefs/blue-hour.json` |
| M3 | `bun run build-ad ./examples/aurel --lighting hybrid` and `bun run inspect-ad <package-directory>` |
| M4 | `bun run play-ad <package-directory> --simulate` using the locally built application |
| M5 | `bun run test:transport` with a local receiver only |

The bracketed path is a placeholder. Replace it in the actual README with a real exported example. Make `check` noninteractive and add fast tests as features land. Keep full-resolution, physical and long-duration checks explicit. A missing optional tool should disable only the affected capability. Log tool versions and actionable remedies. Never silently report a missing capability as verified.

## Documentation for implementers

Check [Bun](https://bun.com/docs), [Hono on Bun](https://hono.dev/docs/getting-started/bun), [Vite](https://vite.dev/guide/), [FFmpeg](https://ffmpeg.org/ffmpeg.html) and [ffprobe](https://ffmpeg.org/ffprobe.html) against installed versions when implementing the relevant task. Record version-sensitive choices in the repository.
