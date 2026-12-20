# Designing a fragrance campaign

## Make an editable version

1. Start `bun run demo` and open [Studio](http://127.0.0.1:5173/). The built-in AUREL reference stays read-only. **Edit a copy** makes a new local campaign. **Projects → New campaign** lets you choose a brief. Golden Hour uses amber faceted glass and a 55% peak. Blue Hour uses round blue glass, silver trim and a 42% peak.
2. Use **Projects → Duplicate current** before starting a variant of an existing campaign. Give it a distinct title. Duplication includes your current source edits, leaves the original untouched and opens the new revision 1.
3. Select **Subject → Hero**. Choose a shape or **Replace product**. Position fields use percentages of the canvas. The product starts bottom-centered at 71% height. Set scale uniformly and adjust rotation in degrees. Commit numbers with Enter or by leaving the field. **Reset element** restores saved properties.
4. Expand **Branding** to change the wordmark, headline and CTA. Look at frame 255 while editing the offer. An imported logo can replace the wordmark. The physical label is part of the product artwork. Use your own cutout to change the packaging.
5. Choose **Portrait** or **Landscape** in Campaign. In landscape, the offer moves to the left of the product. Review both orientations after custom positioning. The five swatches control the stage, glass, metal, light and typography. Wall peak scales all four cue levels together.
6. Use **Save** or Ctrl+S. Unsaved changes live in this tab. Undo and redo cover the last 30 changes in the current edit session. Use Ctrl+Z and Ctrl+Y outside text fields. A save or project change starts a new history. Refresh opens the last saved revision at the same local URL.

## Prepare local assets

Use approved static PNG, JPEG or WebP images. Products need transparent PNG or WebP with a visible silhouette and some fully transparent space. Avoid baked shadows, scenery or loose labels. Keep the base level. Product and logo copies trim transparent padding. Choose a complete background with extra room to crop. Import it under **Background**. Background copies fill the frame, while products and logos retain their proportions inside the target box.

Maximum input is 12 MiB, 16 million pixels and 8192 pixels per side. The workstation stores the original unchanged and creates a PNG up to 2048 pixels per side. Browser imports record the source filename as a note. Keep licenses with your source materials. Use a brief for custom credits. Failed imports leave the active composition open.

## Try a simulated viewer

In the layered Golden Hour source, enter **120** in Frame and press Enter. In **Layers**, choose **Simulate viewer**. With the video paused, move **Position** from left to right. The generated background moves against the viewer, dust moves at two depths and the reflection stays on the glass. The stone base, bottle and type remain anchored. Replacement background images stay fixed.

In **Wall**, raise **Proximity** to tint the draft halo on the viewer's side. Switch to **Clean** to inspect the artwork independently. Choose **Reset viewer** to return to the authored frame without seeking. **Reset preview** also clears other inspection changes and returns to the marker. Viewer input is temporary, consumes no camera or microphone data and cannot change a saved revision, export or installed Player.

Click the artwork to refocus after editing. Keyboard controls work only in focused simulation. Space, Home and the arrows keep their transport behavior.

| Control | Result |
| --- | --- |
| Pointer or A/D and W/S | Move horizontally or vertically. The 3D bottle turns with horizontal travel. Height shifts the highlight. |
| Wheel or = and − | Move in 5% steps. The offer appears at 65% and hides at 45%. |
| Q/E, swipe buttons or drag | After entering near mode, move at least a quarter of the artwork width in 600 ms, with twice as much horizontal as vertical travel. One switch per release, 800 ms between switches. |
| H or Raise | One 600 ms shimmer while near. Allow 1.5 seconds between raises. |
| G or Group | Toggle two viewers. The current product centers and personal reactions stop. |
| P or Leave/Enter | Leave to restore the authored product. Enter to start again. Moving to another panel keeps presence. |
| R or Reset viewer | Clear the count and gestures. R stays in simulation at idle. Reset viewer switches it off. |
| Replay 120 | Pause at 120 and watch a 5.55-second sequence. Start on Golden Hour to match the reference. |

## Prepare a 3D subject

Follow the [interactive demo](../README.md#interactive-3d-demo). Bring static Y-up, +Z-front GLBs with the label attached. Keep the editable art master separately. Check the [import limits](AD_FORMAT.md#interactive-layered-110) before preparing a replacement. Inspect the label head-on and at both allowed extremes. Use **Scale** to resize the fixed contain fit, **Front** for orientation, **Yaw limit** for the final clamp and **Turn** for the authored amplitude. **Reset turn** restores 0°, 24° and 6° respectively. **Preview fallback** shows the neutral cutout. If WebGL 2 is unavailable, the still is for review only. Restore graphics support before approving motion.

**Replace 3D assets** changes an individual slot. Undo or save as usual. **Authored product** applies the corresponding template palette, offer and light settings. Do this before fine-tuning custom copy and colors. Duplicate first to keep a separate master. Check the wall cue at 180 and inspect the offer at 255. Export uses the saved revision even if the preview is showing the other bottle.

## Review and recover

- Inspect 0, 120, 165, 180, 255 and the wrap from 359 to 0. At 120 solo the product and the effects separately. At 180 turn off environmental lighting. Check that the trail stays on screen. **Clean** hides wall spill and diagnostic zones.
- Click **Set 195** for a half-second delay. **Apply timing** adds the previewed marker to your draft. Save to persist it. The eye buttons, solo, zoom and zone overlay remain temporary.
- If another tab saves first, use **Save copy** to preserve your draft separately, or **Reopen** to load the latest revision and discard local edits. On a disk error, keep the tab open, check the workspace and retry. After an interruption, reopen from **Projects**. Back up the workspace with Studio stopped. Restore from a backup if files are missing.
- The preview estimates cinematic light. The source retains hybrid as the intended final mode. Review the actual exported frames before approval.

## Cues and delivery

1. On an editable copy, expand **Environmental Lighting**. Select the sweep, fade, bloom or hold. Set its color, level and edge. Enter a start and exclusive end for fixed intervals. The bloom follows the shared marker and has attack and release controls. Set global palette and wall peak first because these reset the individual tints and levels.
2. Save changes. Open **Export** and choose **Saved campaign**. Ambient follows decoded edge colors, cinematic uses authored cues and hybrid adds cues to the sampled edges. The reference uses hybrid. The editor's temporary visibility, marker experiments and wall settings stay out of the clean video.
3. Alternatively choose **Flattened MP4**. Supply a single upright square-pixel H.264 clip up to 60 seconds and 128 MiB, at most 4096 pixels on either side and 8.5 million pixels total. Choose the orientation. Contain preserves the whole picture and excludes the added bars from light sampling. Center crop fills the screen and can trim artwork. Studio normalizes to silent 30 fps. Set the color, intensity and edge for a fade over the clip. Ambient ignores the fade. Replace the file and rebuild to create a new source. Independent elements are unavailable in a finished video.
4. Choose **Build package**. Keep the dialog open during progress or cancel the job. If another tab saved a new revision, reopen it before retrying. Check warnings and review the clean video, then open the separate wall sheet. Verify the right-edge cue lines up with the trail, the closing offer fits and the loop is smooth. Use the printed package path for inspection and copying. Copy the four-member package only after validation.
5. Keep earlier deliveries for recovery. New flattened sources remember the chosen lighting mode in `source/cues.json`. To rebuild, pass the sibling `source/` directory to `bun run build-ad`. For an older import, check the original package’s `manifest.json` and supply the matching `--lighting` option if its mode differs from the source. To change cues, copy the entire source directory, increment the revision, edit `cues.json` on that copy and use `validate-ad` and `build-ad`. The layered project library is separate. Keep usage rights with original footage. Back up and budget disk space for each full export.

## Blank brief

Copy this JSON into a new file outside the examples. Replace every empty string and null. Keep the template identity. See [Golden Hour](../examples/briefs/golden-hour.json) and [Blue Hour](../examples/briefs/blue-hour.json) for complete values.

```json
{
  "template": { "id": "fragrance-window", "version": 1 },
  "id": "",
  "title": "",
  "artwork": "",
  "aspect": "portrait",
  "wordmark": "",
  "headline": "",
  "cta": "",
  "palette": { "back": "", "glass": "", "metal": "", "light": "", "type": "" },
  "lightIntensity": null,
  "glintExit": null
}
```

| Field | Enter |
| --- | --- |
| id, title | Lowercase slug beginning with a letter, then a display name up to 160 characters. Each creation gets a unique workspace ID. |
| artwork, aspect | `faceted` or `round`. Optional aspect is `portrait` or `landscape`. |
| wordmark, headline, cta | Literal copy up to 256 characters each. Shorten any line that triggers a safe-margin warning. |
| palette | Six-digit sRGB hex values such as `#FFC276`. Light also sets cue tint. |
| lightIntensity | Number from 0 to 1 for the right-side peak. |
| glintExit | Whole frame from 151 to 299. Use 180 for six seconds. |

For local overrides add an `images` array to the brief. Each entry needs a distinct slug, a relative file under an adjacent `assets` directory, its MIME type and a credit. Reference each image once through `productAssetId`, `backgroundAssetId` or `logoAssetId`. For example, add these members inside the root object, with a comma after the preceding field.

```json
"productAssetId": "bottle-cutout",
"images": [
  { "id": "bottle-cutout", "path": "assets/bottle.png", "mediaType": "image/png", "credit": "In-house product photography" }
]
```

Use letters, digits, underscores and hyphens in file stems. Each file must be directly inside `assets`. No links, remote locations, SVG or executable templates. The creator command validates before publishing and prints the revision path. The two commands below operate on the supplied examples.

```powershell
bun run create-ad "./examples/briefs/blue-hour.json"
bun run validate-ad "./examples/aurel"
```

Replace the first path with your brief and the second with the printed revision directory to validate your own campaign.
