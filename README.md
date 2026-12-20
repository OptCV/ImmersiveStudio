# Immersive Studio

**Velazquez Dev · Web application for producing illuminated digital signage**

A creator prepares a layered ad in a browser. A local builder renders it and calculates the light for the wall around the monitor. The display runs the approved package offline. The editable layers stay available for new products, new campaigns and future interactive scenes.

The original **AUREL · Golden Hour** opens read-only. Make a copy to edit artwork, copy, timing and lighting. Studio saves local revisions and exports layered campaigns or flattened MP4 footage. The editor wall shows a cinematic simulation. The approval sheet and [offline Player](docs/OPERATOR.md) use the final lighting calculated for the exported video. Physical output is off by default. See [software readiness](docs/READINESS.md) and the [current handoff](STATUS.md).

## Run the studio

Use the directory containing `package.json`. Target Windows 11, PowerShell 7, Bun 1.4, Node 24 for development tools and a current Chromium browser. The first install needs registry access or a populated Bun cache. The demo works locally after setup. FFmpeg, ffprobe, cloud accounts and LED hardware are unnecessary.

```powershell
bun install
bun run doctor
bun run demo
```

Open [Studio](http://127.0.0.1:5173/) in the browser. To stop, type `q` in the launch terminal and press Enter. The demo builds the client and serves the bundle with the local Hono API. For development, `bun run dev` serves the same address using Vite and a loopback API proxy. Run one at a time. If a port conflict occurs, close the previous studio session before restarting. If the health indicator reports a connection failure, check [local health](http://127.0.0.1:5173/api/health) and use **Retry**.

### First preview

1. Start at frame 180, six seconds into a 360-frame loop. Click the eye beside **Environmental Lighting**. The right-wall glow disappears and the trail stays on screen. Restore it and try **Zones** or **Clean**.
2. Enter 120 in **Frame** and press Enter. Hide **Subject** to inspect the stage. Use **S** to solo any role, expand a role to inspect its elements and use **Reset layers** to restore visibility.
3. In **Linked marker**, click **Set 195** or enter a whole frame from 151 through 299, between the neighboring reflection keys. The preview seeks to the new peak. Reset the marker to 180. Inspect the offer at frame 255.
4. With the artwork focused, Space plays or pauses, arrows step while paused and Home returns to zero. Inputs and buttons retain native keyboard behavior. Escape closes expanded preview or a narrow panel. Time reads minutes, seconds and frames. **Reset preview** restores the reference view. Refresh discards all experiments.
5. Pause on 120 and choose **Simulate viewer** in Layers. Move Position and Proximity, then **Reset viewer** to restore the same frame. See the [designer walkthrough](docs/DESIGNER.md#try-a-simulated-viewer).

### Interactive 3D demo

1. In a WebGL 2 browser, choose **Edit a copy → Make copy**. Select **Hero → Interactive 3D copy**. Choose `PostM5/models/aurel-gold.glb` for Gold and `PostM5/models/aurel-blue.glb` for Blue. Click **Save as interactive copy**. Once imported, the revision contains both originals and neutral PNGs.
2. Pause at frame **120**, choose **Simulate viewer** and move across the artwork. Use the wheel or **=** to reach 65% proximity. Press **E** to switch to Blue, **H** for a shimmer, **G** for a group and **P** to leave. **Replay 120** runs the supplied sequence. **Reset viewer** clears inspection at the same frame. See [all controls](docs/DESIGNER.md#try-a-simulated-viewer).
3. To author a second master, choose **Projects → Duplicate current**. Select **Blue Hour** under **Authored product**, then **Save**. Reopen and choose **Export → Build package**. This bakes the saved turn into the regular silent v1 film. The actual display needs no 3D assets, GPU scene, input service or camera.

With the media tools installed and Studio stopped, `bun run demo:3d` automates this walkthrough and prints the project URLs and package paths. It adds new local campaigns and exports on each run. Use `bun run demo` afterwards to open the saved projects. For a disposable run use `bun run test:m6`.

### Create a campaign

Choose **Edit a copy** or open **Projects → New campaign** and pick Golden Hour or Blue Hour. Select a layer to edit its copy, artwork or transform. Use **Campaign** to switch orientation and adjust the palette and wall peak. **Apply timing** includes a marker experiment in the next save. **Save** creates a revision. Open an existing campaign from **Projects** or bookmark its local URL.

The [designer guide](docs/DESIGNER.md) covers artwork preparation, proofing, recovery and an annotated brief. These optional commands validate the example and create two independent local campaigns. Each create command prints a new revision directory, which you can also pass to `validate-ad`.

```powershell
bun run validate-ad ./examples/aurel
bun run create-ad ./examples/briefs/golden-hour.json
bun run create-ad ./examples/briefs/blue-hour.json
```

The default private workspace is `workspace/projects/`. Back up the entire workspace separately from Git. To change it, set `$env:STUDIO_WORKSPACE` to an app-owned directory outside public files before starting Studio or running the CLI. Use one authoring service per workspace. Keep the same directory setting when reopening projects.

## Export and inspect

Editing and preview work without the media tools. Delivery needs local FFmpeg with libx264, ffprobe and the tested Edge build pinned in [capture.ts](src/build/capture.ts). Use trusted binaries only. Restart the terminal after installation or set `$env:FFMPEG_PATH` and `$env:FFPROBE_PATH` to full executable paths before launch. Studio also checks PATH, one WinGet Gyan full build and the project’s private `workspace/tools/` directory. Run `bun run doctor` to check discovery. A permission error requires a readable installation. Keep executable files out of campaigns.

Capture and proofing use Node 24 on PATH to drive Edge 159.0.4402.72. The verified media tools are FFmpeg and ffprobe 9.1 full with libx264. If WinGet is inaccessible to Studio, place trusted copies of `ffmpeg.exe` and `ffprobe.exe` together in `workspace/tools/` under the repository root. These files stay local and are unnecessary for editing.

Run **Export** in Studio or use this PowerShell sequence for the bundled reference. The last output line of a successful build gives its new package directory. The guard prevents inspecting an earlier export after a failure.

```powershell
bun run doctor
bun run test:media
if ($LASTEXITCODE -ne 0) { throw "Check media tools and integration tests" }
$build = bun run build-ad ./examples/aurel --lighting hybrid
if ($LASTEXITCODE -ne 0) { throw "Export failed" }
$build
bun run inspect-ad $build[-1]
```

One verified local example is `workspace/exports/ad-b9640eec57214be1aae1b5d8094480c6/package/`. Each run creates a new ID. Generated packages are absent from a fresh checkout. Transfer only the four files inside `package/`. Keep the sibling `proofs/approval.png` with the review record. A flattened upload also creates a private `source/` containing the unchanged MP4, campaign and cues. The builder accepts either kind of source directory. See the [designer guide](docs/DESIGNER.md) and [test procedure](docs/TESTING.md#m3-verification).

## Run the offline Player

After the export above, run these commands from the repository root in the same PowerShell window.

```powershell
bun run build:player
bun run play-ad $build[-1] --simulate
```

Open [package review](http://127.0.0.1:5174/). Choose **Wiring**, **Start simulation** and **Play** to test LED mapping. **Fullscreen** shows only the video. Escape returns to review. Type `q` and press Enter in the terminal to stop the service. Restart with `bun run play-ad --simulate`. For this workstation the verified example can also be loaded directly with `bun run play-ad ./workspace/exports/ad-b9640eec57214be1aae1b5d8094480c6/package --simulate`.

To install on another display, take only the three files in `player-dist/` and the four in the approved `package/`. See the [operator guide](docs/OPERATOR.md) for layout, Windows launch, recovery, simulator limits and calibration checks. Keep private player data separate from both directories.

The optional [WLED adapter](docs/OPERATOR.md#optional-ddp-and-calibration) requires a private operator profile, a separate DDP launch and explicit arming. Keep the example destination on loopback. Hardware tests require separate authorization.

## Resume in any later session

Keep the source, assets, documentation and state file together in version control. Open the latest copy in the next session. Give it this instruction even if chat history is gone.

```text
Read AGENTS.md and STATUS.md. Reconcile them with the current repository and resume the first unfinished eligible task. Finish the active milestone, test it and leave a usable handoff. Preserve existing work. Report what changed, what passed and anything still unverified.
```

To work for longer, replace “Finish the active milestone” with “Continue through M5's software tasks, verifying and updating the handoff after each milestone”. To narrow scope, name a task such as `T04`. A new session still needs to be started by you or your chosen runner. These files carry context between runs.

## When a session is interrupted

```text
Inspect the working tree and STATUS.md. Recover any partial work before adding features. Reproduce the last result or failure, finish the smallest incomplete task and run its acceptance checks. Reconcile the status, then continue the current milestone. Do not discard changes or scaffold over the project.
```

## Where things live

| Question | Read |
| --- | --- |
| What should the AI build? | [Master prompt](MASTER_PROMPT.md) |
| How should each session work? | [Agent instructions](AGENTS.md) |
| What works now and what comes next? | [Current state](STATUS.md) and [task sequence](docs/ROADMAP.md) |
| What will a designer see? | [Product and editor](docs/PRODUCT.md) and [sample campaign](docs/AUREL.md) |
| How do I run the display? | [Player installation and simulation](docs/OPERATOR.md) |
| Where does code belong? | [Architecture](docs/ARCHITECTURE.md) and [decisions](docs/DECISIONS.md) |
| What does the data mean? | [Ad format](docs/AD_FORMAT.md) and [lighting](docs/LIGHTING.md) |
| What counts as a passing result? | [Tests and installation checks](docs/TESTING.md) |

## Included reference data

The [AUREL project](examples/aurel/campaign.json), [scene](examples/aurel/scene.json) and [cues](examples/aurel/cues.json) supply the reference. Original artwork is generated locally in `src/render`. Newsreader ships through Fontsource under the [SIL Open Font License](public/newsreader-license.txt). The [warm](examples/briefs/golden-hour.json) and [cool](examples/briefs/blue-hour.json) briefs share the same template. Both [100-zone](examples/profiles/virtual-100.json) and [reversed 200-LED](examples/profiles/reversed-200.json) profiles are simulation fixtures for T09.

## Verification

Stop any running preview and Player first. Keep UDP 4048 free on loopback. `check` runs strict TypeScript, Bun tests including loopback transport and both production builds. Use `bun run test:transport` for the focused simulator and DDP checks or `bun run build` for the Studio client alone. The separate Playwright suite starts and closes the built demo, exercises the real UI and writes screenshots and a labeled contact sheet under ignored `proofs/`.

```powershell
bun run check
bun run test:browser
```

For delivery and playback verification, run these additional suites one at a time. Source capture requires the pinned Edge build. Media and delivery tests also require FFmpeg and ffprobe, as does generating the default Player fixture.

```powershell
bun run test:render
bun run test:media
bun run test:delivery
bun run test:m6
bun run test:player
```

`test:player` normally exports a new reference fixture. To use an existing unmodified AUREL hybrid package, set `$env:PLAYER_TEST_PACKAGE` to its package directory. This lets the test skip fixture rendering. The test itself uses a disposable standalone installation and installed Edge with nonlocal requests blocked.

Keep the supplied `PostM5` fixtures available for development checks and demo creation. The browser tests use installed Edge on Windows. For the Playwright-managed Chromium browser, run `bunx playwright install chromium` during setup and set `$env:STUDIO_BROWSER = 'chromium'` before testing. Normal preview requires no automation setup.

Keep private campaigns, generated exports, local controller settings and secrets out of version control. Keep the reference project, tests, lockfile and handoff in it.
