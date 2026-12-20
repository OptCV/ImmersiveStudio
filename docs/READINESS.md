# Software readiness · 20 December 2026

**M1–M5 passed on the Windows workstation.** Studio and Player are ready for local creative work, package review and a separately authorized installation trial. The field pilot remains open. Keep ordinary launches in simulation.

| Area | Release evidence |
| --- | --- |
| Studio | Eleven Edge checks covered editing, revision recovery, both fragrance campaigns, layered inspection, the simulated viewer and responsive layouts. The playback sample observed all 360 frame positions. |
| Delivery | Full-size source capture, both media integration cases and the browser round trip passed. Fresh exports with and without viewer input matched each other and the prior reference video, RGB, poster and approval sheet byte for byte. |
| Offline Player | A standalone installation with nonlocal browser requests blocked passed range, playback, kiosk, transfer damage, restart and rollback checks. Both documented applications stopped with q and Enter. |
| Lighting | Both simulator profiles passed. Loopback UDP captured RGB from the installed Player and reconstructed 1,001 pixels across three DDP packets per frame. Tests covered the ceiling, stale messages, competing clients, idle, loss of ownership, write failure and stop. |
| Reproduction | A temporary source tree with a frozen install from cache passed strict types, 50 tests, both production builds, Studio smoke tests and the full standalone Player check. |

## Operating limits

- Tested with Bun 1.4.0, Node 24.19.0, Edge 159.0.4402.72 and FFmpeg/ffprobe 9.1. Revalidate the pinned Edge version after updates. Registry installation and physical network disconnection were not exercised.
- Keep project backups, approved packages and their review sheets. Keep local device profiles private. The Player needs the three built application files, a verified four-file package, Bun and an H.264-capable browser. Only a separately configured and armed DDP launch can send controller traffic.
- Loopback verifies sender behavior. It cannot establish hardware compatibility, acceptable brightness, wall appearance, network delivery or visible timing. Before unattended use, complete [F01](TESTING.md#field-pilot-f01) with explicit authorization, the installer and an observer. Record stop, controller fallback, restart, actual offset, loss of internet and a full business day.

See [setup and commands](../README.md), [designer workflow](DESIGNER.md), [operator and calibration guide](OPERATOR.md), [repeatable checks](TESTING.md#m5-software-verification) and [session evidence](../STATUS.md).
