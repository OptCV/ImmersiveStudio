# Operate Immersive Player

## Prepare the display

On the build workstation run `bun run build:player`. Copy the complete `player-dist` directory and the four files from one verified `package` directory to local storage. Keep the package in its own folder alongside the application. Never mix members from different builds. Only install packages from a trusted source. File hashes detect damage but cannot prove who created a package.

The Windows display needs Bun 1.4 on PATH, an H.264-capable browser such as Edge and a writable local data directory. It needs no editor, Node, Vite, media tools, dependency installation or internet. For a first run from the folder containing `player-dist` and `package`, open PowerShell there and run

```powershell
bun ./player-dist/player.js ./package --simulate
```

Open [Package review](http://127.0.0.1:5174/). The service copies the package to `workspace/player/packages` relative to the working directory. To store data elsewhere, set `$env:PLAYER_HOME` to the same dedicated private directory before every launch. Keep the terminal open and use one service per installation. If port 5174 is occupied, close the previous instance.

## Review and display

1. Check the source ID, revision and package ID against the manifest before display. The player verifies the copy and the browser checks video decoding before the selection is saved. Wait for the artwork to appear.
2. Use Play or Space. Pause and step with the arrows or use the seek bar. Home returns to zero. Shortcuts leave focused form controls alone. Reduced-motion review starts paused. At frame 180 of Golden Hour compare Wall and Clean. The trail stays on the screen in both views.
3. Choose Fullscreen to show only the fitted video. Start playback first if paused. Black margins preserve the composition on a different display shape. Escape returns to review. For an unattended view open [the kiosk URL](http://127.0.0.1:5174/?kiosk=1) and use F11 to hide browser chrome. Kiosk requests muted playback on entry. If autoplay is blocked, return to review and press Play.
4. Escape leaves the audience view. F11 toggles browser fullscreen separately. Close the tab and type `q` then Enter in the launch terminal to stop the service.

## Rehearse with the simulator

Output starts stopped. Use a single review tab. The **Wall** view shows the original logical light track and stays available when the simulated receiver is stopped. **Wiring** shows physical positions facing the screen. The horizontal strip shows the bytes in LED order with brightness scaled up for visibility. The numeric peak shows the real simulated channel limit.

1. Select **Virtual · 100 LEDs**, **Wiring**, **Start simulation** and **Play**. Choose **Corners**. Look for red across the top, green on the right, blue across the bottom and white on the left. LED 0 is at the top left heading right. A sample is 300 RGB bytes.
2. Select **Reversed · 200 LEDs**. Colors stay on the same edges. LED 0 is now slot 199, on the left edge near the top heading down. A sample is 600 bytes. **Travel** moves a point clockwise around the front of the screen once per video cycle. Watch its wire index run in opposite directions on the two profiles.
3. Select **Package** and compare the trail and light timing. Adjust **Light offset** from −2000 to +2000 ms. At six seconds on the reference, +100 selects frame 183 and −100 selects 177. Video timing stays unchanged. Changing profiles resets the offset. Controls are temporary and never edit exported bytes.
4. **Brightness** scales the profile’s 25% ceiling. Even at 100% each channel is at most 63. This simulation limit does not establish a safe physical installation setting.
5. Use **Slow** to sample the latest position every 300 ms. **Failed** simulates blackout while video continues. Restore **Normal** to recover. Pause or a stall idles the receiver. Choose **Stop simulation** or press S outside input fields to clear it. If a tab disconnects, stale output clears automatically. After a lost session wait up to six seconds and retry.

## Restart and recovery

On Windows sign-in open PowerShell in the same folder and run

```powershell
bun ./player-dist/player.js --simulate
```

Open the review or kiosk URL. For optional automatic sign-in launch, a local operator can create a shortcut to Bun with the absolute player script path and `--simulate`, set **Start in** to the installation folder, and place it in the current user’s Startup folder via `shell:startup`. Open Edge after the service is ready. Test recovery manually before leaving the display unattended. Remove the shortcut to undo. Studio never changes Windows startup.

To switch packages, stop the service and repeat the first command with the new package folder. The current and previous validated selections are recorded together in `active.json`. A missing or rejected candidate leaves the last good selection available. An audience screen with no working video stays black. Press Escape to see recovery details. Reimport a known good package if necessary. For a damaged installed copy, stop the service, move that ID’s folder aside for diagnosis, and reimport the complete original. Keep older copies for recovery. There is no automatic pruning.

If the light track fails after activation, review warns and the video keeps playing. Restore the exact approved track and reload. If the local service has stopped, restart it before reloading. All commands above use simulation. No physical output or on-site timing has been verified.

## Optional DDP and calibration

Rehearse on the build workstation first. Stop Player, free UDP 4048 on loopback and run `bun run test:transport`, then `bun run test:player`. The latter launches the installed Player with a private copy of the [loopback profile](../examples/profiles/loopback.json) and an independent receiver. The receiver checks the actual packets. The Wiring view shows the sender's values. UDP gives no delivery confirmation.

For an explicitly authorized installation only, have the installer confirm the hardware, power limits, local link, WLED realtime input, channel order and timeout. Set the controller to return to a dark state on loss of realtime input. Test that fallback and establish an independent stop method. A blackout packet can be lost and abrupt process termination can prevent it being sent.

1. Keep `--simulate` for ordinary launches. For DDP, put a private copy of the loopback profile at `device.json` inside the Player data directory. Keep it outside the application and packages. Set a unique profile ID, a verified unicast IPv4 destination, edge counts in top/right/bottom/left order, LED zero slot, direction, gains, approved ceiling and measured offset. See [profile limits](AD_FORMAT.md#ddp-profile). Do not use a broadcast address. Leave the destination at 127.0.0.1 for local rehearsal.
2. With a verified selection already installed, start `bun ./player-dist/player.js --ddp` in the same folder and reopen review. Check the profile ID, count, slot, direction and ceiling. Output starts disarmed on every launch. The service refuses invalid configuration. Restart with `--simulate` for video and simulation if configuration or UDP fails.
3. Choose **Wiring**, pause and set the brightness low. It starts at 10% of the ceiling. Select **Corners**. Only after authorization choose **Arm WLED output** (**Arm loopback** for local tests), then **Play**. Verify red, green, blue and white from the front and check a slow clockwise **Travel** pass. Pause idles the strip. Use **Stop DDP** or press S even in fullscreen to disarm. Verify darkness. Stop before changing any wiring or configuration. Restart and reload after file changes.
4. Select **Package**, arm again and observe the frame 180 event. If light is late, increase the offset. If early, decrease it. Repeat and save the measured value in the private profile. Browser adjustments are temporary. Enter fullscreen only after checking output. A lost session needs manual rearming. For a fault, stop, verify fallback, restore the local connection and restart. The service expires stale ownership after five seconds plus up to one watchdog interval.

Record the [F01 checklist](TESTING.md#field-pilot-f01) separately, including controller loss, restart, off-network operation, measured latency, wall appearance and a full business day.
