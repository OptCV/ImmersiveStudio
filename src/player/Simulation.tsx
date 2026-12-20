import { useEffect, useRef, useState, type RefObject } from "react";
import {
  profiles,
  settings,
  slot,
  total,
  type Profile,
  type DeviceInfo,
  type Settings,
} from "../lighting/mapping";
import type { Sample } from "./clock";
import { connect } from "./receiver";
import { Icon } from "../studio/Icon";
import { zones } from "../lighting/cinematic";

function paint(canvas: HTMLCanvasElement, p: Profile, rgb: Uint8Array) {
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width - 270,
    h = canvas.height - 270;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const points = zones(p.edgeCounts);
  for (let led = 0; led < points.length; led++) {
    const { edge, t } = points[slot(p, led)];
    const x =
      135 +
      (edge === "left"
        ? -16
        : edge === "right"
          ? w + 16
          : edge === "top"
            ? t * w
            : (1 - t) * w);
    const y =
      135 +
      (edge === "top"
        ? -16
        : edge === "bottom"
          ? h + 16
          : edge === "right"
            ? t * h
            : (1 - t) * h);
    // Normalize only this diagnostic visualization to the profile ceiling.
    const channels = Array.from(rgb.subarray(led * 3, led * 3 + 3), (v) =>
      Math.round(v / Math.max(p.brightnessCap, 1 / 255)),
    );
    ctx.fillStyle = "rgb(" + channels.join(",") + ")";
    ctx.strokeStyle = led === 0 ? "white" : "#ffffff77";
    ctx.lineWidth = led === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.arc(x, y, points.length === 100 ? 5 : 3, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    if (led === 0) {
      ctx.font = "bold 12px Segoe UI";
      ctx.fillStyle = "#fff";
      const clockwise = ["top", "right", "bottom", "left"].indexOf(edge);
      const arrow = ["→", "↓", "←", "↑"][
        (clockwise + (p.direction === 1 ? 0 : 2)) % 4
      ];
      ctx.fillText("0 " + arrow, x - 10, y - 12);
    }
  }
}
function defaultSettings(device?: DeviceInfo): Settings {
  return {
    profile: device ? "device" : "virtual-100",
    brightness: device ? 0.1 : 1,
    offsetMs: device?.profile.offsetMs ?? 0,
    pattern: "track",
    transport: "normal",
  };
}

export type Feed = { current?: Sample; send?: (sample: Sample) => void };

export function Simulation({
  device,
  id,
  feed,
  canvas,
  enabled,
}: {
  device?: DeviceInfo;
  id: string;
  feed: Feed;
  canvas: RefObject<HTMLCanvasElement | null>;
  enabled: boolean;
}) {
  const [config, configure] = useState(() => defaultSettings(device));
  const [running, start] = useState(false),
    [error, fail] = useState(false);
  const profile =
    device?.profile ?? profiles.find((p) => p.id === config.profile)!;
  const status = useRef<HTMLOutputElement>(null);
  const strip = useRef<HTMLCanvasElement>(null);
  const session = useRef<ReturnType<typeof connect> | null>(null);
  const latest = useRef(config);
  const sequence = useRef(0);
  const epoch = useRef(0);
  const videoEpoch = useRef(-1);
  function draw(p: Profile, rgb: Uint8Array, message: string) {
    if (!canvas.current || !strip.current || !status.current) return;
    paint(canvas.current, p, rgb);
    const ctx = strip.current.getContext("2d")!;
    const count = rgb.length / 3;
    ctx.clearRect(0, 0, 800, 30);
    let peak = 0;
    for (let i = 0; i < count; i++) {
      const channels = Array.from(rgb.subarray(i * 3, i * 3 + 3));
      peak = Math.max(peak, ...channels);
      ctx.fillStyle =
        "rgb(" +
        channels
          .map((v) => Math.round(v / Math.max(p.brightnessCap, 1 / 255)))
          .join(",") +
        ")";
      ctx.fillRect((i * 800) / count, 0, Math.max(1, 800 / count - 1), 30);
    }
    status.current.value =
      message + " · peak " + peak + " / " + Math.floor(255 * p.brightnessCap);
  }
  function dark(message: string) {
    const p =
      device?.profile ?? profiles.find((p) => p.id === latest.current.profile)!;
    draw(p, new Uint8Array(total(p.edgeCounts) * 3), message);
  }
  function stop() {
    session.current?.stop();
    session.current = null;
    start(false);
    dark("Stopped");
  }
  function send(sample: Sample) {
    if (!session.current) return;
    if (videoEpoch.current !== sample.epoch) {
      videoEpoch.current = sample.epoch;
      epoch.current++;
    }
    session.current.submit({
      epoch: epoch.current,
      sequence: ++sequence.current,
      seconds: sample.seconds,
      idle: sample.paused || sample.stalled,
      settings: latest.current,
    });
  }
  function begin() {
    fail(false);
    start(true);
    dark("Starting");
    session.current = connect(
      id,
      (sample, result) => {
        const p =
          device?.profile ??
          profiles.find((p) => p.id === sample.settings.profile)!;
        const message = result.failed
          ? "Failure · blackout"
          : sample.idle
            ? "Idle · video paused or stalled"
            : "Light frame " + result.frame;
        draw(p, result.rgb, message);
      },
      () => {
        stop();
        fail(true);
      },
      device,
    );
    if (feed.current) send(feed.current);
  }
  useEffect(() => {
    feed.send = send;
    const key = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === "s" &&
        !e.ctrlKey &&
        !e.metaKey &&
        (device ||
          !(
            e.target instanceof HTMLInputElement ||
            e.target instanceof HTMLSelectElement
          ))
      )
        stop();
    };
    document.addEventListener("keydown", key);
    window.addEventListener("pagehide", stop);
    return () => {
      feed.send = undefined;
      document.removeEventListener("keydown", key);
      window.removeEventListener("pagehide", stop);
      session.current?.stop();
    };
  }, []);
  useEffect(() => {
    if (!enabled) stop();
  }, [enabled]);
  useEffect(() => {
    latest.current = config;
    epoch.current++;
    dark(session.current ? "Updating" : "Stopped");
    if (feed.current) send(feed.current);
  }, [config]);
  function change(delta: Partial<Settings>) {
    configure(settings.parse({ ...config, ...delta }));
  }
  return (
    <section className="simulation">
      <h2>
        <Icon name="environmentalLighting" />
        {device
          ? device.loopback
            ? "DDP · Loopback only"
            : "WLED · Local output"
          : "LED simulator"}
      </h2>
      {device ? (
        <p className="deviceName">
          {profile.id} · {total(profile.edgeCounts)} LEDs
        </p>
      ) : (
        <label>
          Installation profile
          <select
            value={config.profile}
            onChange={(e) => {
              const p = profiles.find((p) => p.id === e.target.value)!;
              change({
                profile: p.id as Settings["profile"],
                offsetMs: p.offsetMs,
              });
            }}
          >
            <option value="virtual-100">Virtual · 100 LEDs</option>
            <option value="reversed-200">Reversed · 200 LEDs</option>
          </select>
        </label>
      )}
      <p className="wiring">
        LED 0 → slot {profile.physicalZeroSlot} ·{" "}
        {profile.direction === 1 ? "Clockwise" : "Counterclockwise"}
      </p>
      <div className="pair">
        <label>
          Light offset (ms)
          <input
            key={config.profile}
            type="number"
            min={-2000}
            max={2000}
            step={1}
            defaultValue={config.offsetMs}
            onBlur={(e) => {
              e.target.value = String(config.offsetMs);
            }}
            onChange={(e) => {
              const n = e.target.valueAsNumber;
              if (Number.isInteger(n) && Math.abs(n) <= 2000)
                change({ offsetMs: n });
            }}
          />
        </label>
        <label>
          Brightness · {Math.round(config.brightness * 100)}%
          <input
            type="range"
            aria-label="Brightness"
            value={config.brightness * 100}
            min={0}
            max={100}
            onChange={(e) =>
              change({ brightness: e.target.valueAsNumber / 100 })
            }
          />
        </label>
      </div>
      <p>
        Ceiling {profile.brightnessCap * 100}% · positive offset leads video
      </p>
      <div className="pair">
        <label>
          Test pattern
          <select
            value={config.pattern}
            onChange={(e) =>
              change({ pattern: settings.shape.pattern.parse(e.target.value) })
            }
          >
            <option value="track">Package</option>
            <option value="corners">Corners</option>
            <option value="travel">Travel</option>
          </select>
        </label>
        {device ? (
          <p>Press S to stop output, even in fullscreen.</p>
        ) : (
          <label>
            Transport
            <select
              value={config.transport}
              onChange={(e) =>
                change({
                  transport: settings.shape.transport.parse(e.target.value),
                })
              }
            >
              <option value="normal">Normal</option>
              <option value="slow">Slow · 300 ms</option>
              <option value="failed">Failed</option>
            </select>
          </label>
        )}
      </div>
      <div className="wire">
        <small>Wire order</small>
        <span>{total(profile.edgeCounts) * 3} RGB bytes</span>
      </div>
      <canvas
        ref={strip}
        width={800}
        height={30}
        aria-label="Received LEDs in wire order"
      />
      <output aria-live="off" ref={status} aria-label="Receiver status" />
      <button
        disabled={!enabled}
        className={running ? "stop" : ""}
        onClick={running ? stop : begin}
      >
        {device
          ? running
            ? "Stop DDP"
            : device.loopback
              ? "Arm loopback"
              : "Arm WLED output"
          : running
            ? "Stop simulation"
            : "Start simulation"}
      </button>
      {error && (
        <p role="alert" className="warning">
          Receiver unavailable. Check the connection, close other sessions and
          reload.
        </p>
      )}
      <p className="help">
        {device
          ? "Play to send. UDP delivery is unconfirmed. Verify controller fallback."
          : "Play video to drive the test. Wiring shows LED positions from the front. Colors are scaled for visibility."}
      </p>
    </section>
  );
}
