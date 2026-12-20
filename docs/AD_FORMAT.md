# Immersive Ad Package · v1 contract

A **source** is editable. A **playback package** contains the approved result. A **device profile** adapts that result to one installation. Keep all three portable within their intended context. The sample JSON files are reference inputs for implementation. They are data, never scripts.

## Editable source

Use the [AUREL campaign](../examples/aurel/campaign.json), [scene](../examples/aurel/scene.json) and [cue definitions](../examples/aurel/cues.json) as the minimum compatible example. A generated demo may have no external artwork. A client project should retain `originals/` with unchanged source files and usage notes, and `assets/` with working copies referenced by relative path.

| Field in campaign.json | Contract |
| --- | --- |
| `format`, `version` | Literal `immersive-source` and semantic format version, starting at `1.0.0`. |
| `id`, `revision`, `title` | Stable lowercase slug, positive integer revision, human display name. A duplicate gets a new ID. Saving edits increments the revision. |
| `template`, `kind` | Template ID and positive integer template version for layered work. Source kind is `layered` or `flattened`. |
| `canvas` | Positive even integer width and height in pixels and `colorSpace` of `srgb`. Default 1080 × 1920. Support a smaller preview. Benchmark 4K separately. |
| `fps`, `frameCount`, `loop` | Positive integer frames per second, positive integer count and boolean. Duration comes from count divided by fps. |
| `seed`, `markers` | Unsigned 32-bit seed and a map of unique marker names to integer frames in the interval [0, frameCount). |
| `scene`, `lighting` | Relative JSON members. Each layered source resolves both files within the current revision. |
| `palette` | Named six-digit sRGB hex colors. A color-slot reference must exist. |
| `assets` | Registry with unique IDs. Each entry selects exactly one allowlisted built-in generator or one project-local file with a supported type. |

For file assets include stable ID, relative path, media type and original credit or source note. Check real bytes and bounds. Imported files must not resolve outside the campaign, even through path aliases. Support PNG with transparency, JPEG and WebP. Optional source-only files may include 3D models, depth maps and original design files. Never execute a generator named by a path. Dispatch built-ins from a fixed local registry.

For `flattened` sources require one primary video asset ID and a crop or contain policy. Permit absence of a layered scene and template. After normalization the decoded output defines the frame count. Provide lighting and proofing. Do not expose imaginary independent product assets.

## Six semantic roles

| Key | Data location | Rendering rule |
| --- | --- | --- |
| `background` | Scene elements | Complete set extending beyond crop |
| `atmosphere` | Scene elements | Seeded haze or dust, may straddle other layers |
| `subject` | Scene elements | Artwork with independent geometry, alpha and anchor |
| `visualEffects` | Scene elements | Independent glints, shadows and trails with explicit subject bindings |
| `branding` | Scene elements | Editable overlays and local text |
| `environmentalLighting` | Cue document | Timed output, no pixels on the visual canvas |

Allow multiple elements or zero elements for visual roles. AUREL exercises all six. Preserve an empty cue track when lighting is disabled. Do not encode a specific LED count into the artwork.

## Scene semantics

The scene lists `elements`. Every element has a unique `id`, `role`, explicit numeric `z`, `kind` and boolean `visible`. Sort by z, then ID in a deterministic ascending order. Evaluate dependencies independently of draw order. Draw the contact shadow below its subject even when the subject appears later in the array.

- **Coordinates.** The top left is [0, 0]. The center is [0.5, 0.5]. Position is the location of the anchor in canvas units. Anchor is measured in local object fractions. Box width and height are fractions of canvas dimensions. AUREL uses a bottom-center anchor at [0.5, 0.71] on the stage. Use position and anchor [0.5, 0.5], box [1, 1], opacity 1, scale 1 and clockwise rotation 0 degrees as defaults. Non-text assets preserve aspect ratio. Allow intentional overscan, warn on accidental clipping.
- **Asset kind.** Resolve `assetId` against the registry. Apply `contain` or `cover`. Implement `stoneStage` with overscan, `perfumeBottle` with `faceted` and `round` silhouettes, and `goldDust` with count and a deterministic back or front plane. Use a seed derived from the project and element ID so toggling one element leaves the others stable.
- **Text kind.** Use `content` as literal text, a local typeface, center alignment by default, `fontSize` as a fraction of canvas height and `colorSlot` from the palette. Warn if a longer title exceeds safe margins. Do not silently clip the offer.
- **Attached effects.** Resolve `subjectId` to a subject. A `shadow` follows the base anchor. A `glint` is masked by the active alpha. A `trail` starts at the product and can leave its outline. For subject inspection, hiding a subject suppresses its dependent effects. When inspecting only effects, compute required transforms and masks offscreen. Never draw the missing subject as a mask substitute.
- **Time.** Default element interval is [0, frameCount). Frame 0 is first. When looping, frame 360 maps to 0 in the sample. Use integer authored keyframes with `at` set to a frame or an object containing `marker` and integer `offset`. Resolve markers before sorting. Reject duplicate resolved times on a property. Hold outside the track and interpolate linearly between adjacent keys unless an explicit easing is provided. Animatable opacity and progress range from 0 to 1.
- **Visibility.** Saved element and role visibility determines production output. Inspection overrides, solo, simulated viewer and software brightness preview stay outside the source. A committed marker edit affects every linked event.

## Briefs and validation

Both [warm](../examples/briefs/golden-hour.json) and [cool](../examples/briefs/blue-hour.json) briefs instantiate template `fragrance-window` version 1. Bind template ID, title, product shape or supplied replacement, copy, palette, bloom intensity and marker value. Parameterize optional background and logo overrides through validated asset IDs. A new campaign must never require editing source code. Keep generated projects separate from the reference fixtures.

Validate structure with Zod at every import boundary. Derive TypeScript types. Then validate cross-file semantics. Check resource limits, finite numbers, duplicate IDs, unresolved colors or bindings, cycles, marker positions, bounds, alpha expectations, decoded dimensions, timing and file containment. Return a precise error such as “scene.json · reflection · subjectId refers to missing element hero”. Use warnings for issues a designer can intentionally accept. Block invalid or unsafe inputs.

### M2 reader and compatibility

The fragrance editor uses the existing layered 1.0.0 documents and named JSON members. No migration is needed for the reference or either original brief. Readers predating M2 can open built-in portrait sources. Use the M2 reader for file assets, logo artwork and landscape. The CLI validates a revision directory independently of its workspace. Workspace IDs, revision directories and current pointers are assigned by the service.

An image registry entry omits `generator` and carries an `img-` ID followed by 32 lowercase hexadecimal digits. The working `path` is `assets/<id>.png`. The unchanged `original` is `originals/<id>.<format>`, where format is png, jpeg or webp. `mediaType` describes the original. `width` and `height` describe the working image. `credit` is a source note. `usage` must match the attached role, one of subject, branding or background. A logo replaces the wordmark element with a branding asset retaining its element ID. Product bindings still refer to the hero element.

The optional brief field `aspect` defaults to portrait. Landscape uses 1920 × 1080, a 32/18/32/18 clockwise layout, left-aligned grouping of centered copy and a right-hand subject. Both arrangements retain a 71% baseline. For all four cues the light color comes from the palette. Intensities scale in proportion to the reference 0.55 bloom. Base channels scale by the new tint relative to the warm tint. See the [designer guide](DESIGNER.md) for the optional CLI-only image list and ID fields. The HTTP API accepts direct image uploads separately and never resolves a client-supplied brief path.

### Interactive layered 1.1.0

**Save as interactive copy** creates a new project. Existing layered and flattened 1.0.0 sources stay readable and retain their version when saved. Only layered 1.1.0 accepts and requires `campaign.product`. Earlier strict editors should use the unchanged original or the baked review package. For a reproducible source example use [the demo importer](../README.md#interactive-3d-demo). Back up the printed revision directory, including its assets, scene and cues.

The [product schema](../src/core/product.ts) binds version 1, kind `model3d`, to the existing `hero` subject with the `bottle` asset slot, contain fit, anchor [0.5, 1] and `base-center` pivot. The authored `selected` value is `gold` or `blue`. Each entry in `models` holds its immutable local ID, credit, GLB and still paths, SHA-256 digests, triangle count, estimated texture bytes and warnings. IDs are `glb-` plus 32 lowercase hex digits. Only `assets/<id>.glb` and `assets/<id>.png` resolve. No kit paths, sensor state, event log or renderer objects enter the source.

Orientation spans −24° to 24°, final absolute limit 0° to 24° and turn 0° to 12°. Defaults are 0°, 24° and 6°. The 360-frame shot at 30 fps eases through −turn, zero, +turn, zero and −turn at frames 0, 120, 180, 255 and virtual 360. Only frames 0–359 are delivered. The package remains [prerendered v1](#compiled-playback-v1).

Studio accepts one static binary glTF 2.0 scene per slot. Use normals, triangle meshes, opaque or masked PBR materials and embedded PNG or JPEG. No URI, extras, extensions, animation, morphs, skins, sparse accessors, cameras or external decoders. [Intake](../src/server/glb.ts) caps each GLB at 10 MiB with at most 1 MiB of JSON, 128 nodes at depth ≤24, 24 MiB of accessor data, 100,000 triangles, 24 primitives and eight textures up to 2,048 pixels per side. Both slots together get 64 MiB of estimated RGBA8 texture storage with mipmaps. The browser requires a nonempty model with projected width divided by height between 0.15 and 4. These are Studio limits. Validation errors block publication.

### Flattened 1.0.0 example

The M3 reader adds a separate schema in [flat.ts](../src/build/flat.ts). Existing layered documents are unchanged. Older layered readers cannot edit a flattened source. No migration is necessary. A 12-second normalized clip could have this campaign. Supply its actual local file and a matching cue document. Use the frame count measured after normalization.

```json
{
  "format": "immersive-source", "version": "1.0.0", "kind": "flattened",
  "id": "window-film", "revision": 1, "title": "Window film",
  "canvas": { "width": 1080, "height": 1920, "colorSpace": "srgb" },
  "fps": 30, "frameCount": 360, "loop": true, "markers": {},
  "primaryVideo": "master", "fit": "contain", "lighting": "cues.json",
  "assets": [{ "id": "master", "mediaType": "video/mp4",
    "path": "originals/master.mp4", "credit": "In-house film" }]
}
```

The alternative `fit` value is `crop`. A flattened source has no scene, template, palette or seed. It uses the standard lighting schema and cue timing rules. The import dialog generates an editable fade named `wash` covering the whole clip.

## Compiled playback v1

A published directory contains exactly `manifest.json`, `video.mp4`, `lighting.rgb` and `poster.webp`. A separate proof directory holds the annotated contact sheet and any diagnostics. A player installation must not require campaign sources or FFmpeg for normal playback. Give each export its own package ID even if the same source revision is compiled with different lighting modes.

| Manifest member | Required meaning |
| --- | --- |
| `format`, `version`, `mode` | `immersive-ad`, `1.0.0` and `prerendered` |
| `packageId`, `sourceId`, `sourceRevision`, `builderVersion` | Immutable identity and build provenance |
| `video` | Relative path, codec, width, height, integer fps, frameCount, loop, zero first presentation timestamp and declared color handling |
| `lighting` | Relative path, mode, `rgb8` encoding, frame-major order, four logical edge counts, sample frames equal to video frame count and one sample set per frame |
| `poster` | Path to clean WebP still and source frame number |
| `files` | For each of the three payloads, path, exact length in bytes and SHA-256 digest. Do not hash the manifest into itself. |

Check the declared file set, lengths, hashes, playable media and frame/time correspondence before activation. Integrity checks detect damaged transfers. They do not establish publisher identity. Reject unknown major versions. Accept only understood compatible changes. Preserve the original if migration is needed and test a round trip on a copy. Keep device addresses, host paths, credentials, source-only artwork and executable code out of the export.

A later `realtime` mode may carry bounded scene data, approved assets and an MP4 fallback. Reserve the concept only. The v1 player must reject unsupported modes rather than silently run the wrong experience.

The exact reader is [manifest.ts](../src/core/manifest.ts). It requires zero `firstPts`, `bt709-limited-yuv420p` color, `frame-major-clockwise` order, a four-count `layout`, and `samplesPerFrame` equal to one. The ordered `files` array lists video, lighting and poster, each with `path`, `bytes` and lowercase hex `sha256`. Package IDs use `ad-` followed by 32 lowercase hexadecimal characters. Only the understood 1.0.0 schema is accepted.

## Installation profile

Use [virtual-100](../examples/profiles/virtual-100.json) and [reversed-200](../examples/profiles/reversed-200.json). Both are simulation-only. The profile is local. Its `version` is a positive integer independent of the campaign version. Validate four positive edge counts, zero-based slot, direction of 1 or −1, finite three-channel gains, cap from 0 to 1 and signed millisecond compensation. Use the [lighting rules](LIGHTING.md) for physical mapping. A real profile adds a trusted operator-configured destination outside the campaign and requires explicit arming.

### DDP profile

The optional [version 1 example](../examples/profiles/loopback.json) uses `transport: "ddp"` and exactly one `destination`. Only 127.0.0.1 or literal RFC 1918 IPv4 addresses with a final octet from 1 to 254 are accepted. The operator must confirm unicast for the actual subnet. UDP port 4048 is fixed. No DNS, port, arm flag or channel reordering field is accepted. Configure the controller for RGB input. Each edge takes 1–1024 LEDs, gains are 0–4, and compensation is an integer from −2000 to 2000 ms. Use an ID starting with a lowercase letter, followed by lowercase letters, digits or hyphens, 64 characters maximum. This is a separate local file. Existing simulator profiles, sources and playback packages need no migration.
