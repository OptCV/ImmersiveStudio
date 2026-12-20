import "./csp";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Icon } from "../studio/Icon";
import { Simulation, type Feed } from "./Simulation";
import { drawWall } from "../studio/wall";
import { normalize } from "../core/time";
import { sampleRGB } from "../lighting/track";
import { watch } from "./clock";
import { fileURL, selectPackage, type Selection } from "./load";
import "./review.css";

const kiosk = new URLSearchParams(location.search).has("kiosk");
function Brand() {
  return (
    <strong className="brand">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M14 2 25 8v12l-11 6L3 20V8zM14 7l6 3.5v7L14 21l-6-3.5v-7z" />
        <circle cx="14" cy="14" r="1.5" />
      </svg>
      Immersive Player
    </strong>
  );
}
function time(n: number, fps: number) {
  return [Math.floor(n / fps / 60), Math.floor(n / fps) % 60, n % fps]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
}
function Review({
  selection,
  failed,
  display,
  show,
}: {
  selection: Selection;
  failed: () => void;
  display: boolean;
  show: (value: boolean) => void;
}) {
  const { manifest: m, track } = selection;
  const { width, height, fps, frameCount, loop } = m.video;
  const wide = width > height;
  const video = useRef<HTMLVideoElement>(null),
    wall = useRef<HTMLCanvasElement>(null),
    slider = useRef<HTMLInputElement>(null),
    readout = useRef<HTMLOutputElement>(null);
  const [playing, play] = useState(false),
    [view, choose] = useState("Wall"),
    [warning, warn] = useState(selection.warning);
  const [feed] = useState<Feed>({});
  const leds = useRef<HTMLCanvasElement>(null);
  const [light, enable] = useState(true);
  const current = useRef(0);
  function toggle() {
    const v = video.current!;
    if (v.paused)
      void v.play().catch(() => warn("Press Play to resume video."));
    else v.pause();
  }
  function seek(frame: number) {
    const v = video.current!;
    current.current = normalize(frame, m.video);
    v.currentTime = current.current / fps;
  }
  function exit() {
    show(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }
  useEffect(() => {
    const v = video.current!;
    const initial =
      display || !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (initial) void v.play().catch(() => warn("Press Play to start."));
    const changed = () => show(!!document.fullscreenElement);
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") {
        exit();
        return;
      }
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("input,select,button,textarea")
      )
        return;
      if (event.key === " ") toggle();
      else if (event.key === "Home") seek(0);
      else if (v.paused && event.key === "ArrowRight")
        seek(current.current + 1);
      else if (v.paused && event.key === "ArrowLeft") seek(current.current - 1);
      else return;
      event.preventDefault();
    }
    document.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", changed);
    };
  }, []);
  useEffect(() => {
    if (!light) return;
    const abort = new AbortController();
    let timer: number;
    async function check() {
      try {
        const result = await fetch(fileURL(m.packageId, "lighting.rgb"), {
          headers: { "If-None-Match": '"' + m.files[1].sha256 + '"' },
          signal: abort.signal,
        });
        if (result.status !== 304) throw Error();
        timer = window.setTimeout(check, 3000);
      } catch {
        if (!abort.signal.aborted) {
          enable(false);
          warn(
            "Lighting unavailable. Video continues. Restore the track and reload.",
          );
        }
      }
    }
    timer = window.setTimeout(check, 3000);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [light]);
  useEffect(() => {
    const ctx = wall.current!.getContext("2d")!;
    return watch(video.current!, m.video, (s) => {
      current.current = s.frame;
      slider.current!.value = String(s.frame);
      readout.current!.value = time(s.frame, fps);
      feed.current = s;
      if (light) feed.send?.(s);
      if (light)
        drawWall(
          ctx,
          sampleRGB(track, s.frame, frameCount),
          m.lighting.layout,
          false,
          wide,
        );
    });
  }, [light]);
  return (
    <div className={display ? "player display" : "player"}>
      <header>
        <Brand />
        <span className="context">Package review</span>
        <span className="badge">
          {selection.device
            ? selection.device.loopback
              ? "DDP loopback"
              : "WLED · DDP"
            : "Simulation only"}
        </span>
        <button
          className="primary"
          onClick={() => {
            show(true);
            void document.documentElement.requestFullscreen().catch(() => {
              show(false);
              warn("Fullscreen blocked. Open Player in a browser tab.");
            });
          }}
        >
          <Icon name="expand" />
          Fullscreen
        </button>
      </header>
      <main>
        <section className="workspace">
          <div className="bar">
            <span>
              {width} × {height} &nbsp; · &nbsp; {fps} fps
            </span>
            <div className="switch">
              {["Wall", "Wiring", "Clean"].map((name) => (
                <button
                  key={name}
                  aria-pressed={view === name}
                  onClick={() => choose(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="stage">
            <div
              className="monitor"
              style={{
                aspectRatio: width + "/" + height,
                width: "min(80cqw, " + (80 * width) / height + "cqh)",
              }}
            >
              <canvas
                hidden={view !== "Wall" || !light}
                ref={wall}
                aria-label="Compiled wall lighting"
                className={wide ? "halo wide" : "halo"}
                width={wide ? 250 : 180}
                height={wide ? 180 : 250}
              />
              <canvas
                hidden={view !== "Wiring"}
                ref={leds}
                aria-label="LED positions"
                className={wide ? "leds wide" : "leds"}
                width={wide ? 750 : 540}
                height={wide ? 540 : 750}
              />
              <video
                muted
                playsInline
                disablePictureInPicture
                loop={loop}
                ref={video}
                onPlay={() => play(true)}
                onPause={() => play(false)}
                onError={failed}
                src={fileURL(m.packageId, "video.mp4")}
              />
            </div>
          </div>
          <footer>
            <div className="transport">
              <button
                aria-label="Previous frame"
                onClick={() => {
                  video.current!.pause();
                  seek(current.current - 1);
                }}
              >
                <Icon name="prev" />
              </button>
              <button
                className="play"
                aria-label={playing ? "Pause" : "Play"}
                onClick={toggle}
              >
                <Icon name={playing ? "pause" : "play"} />
              </button>
              <button
                aria-label="Next frame"
                onClick={() => {
                  video.current!.pause();
                  seek(current.current + 1);
                }}
              >
                <Icon name="next" />
              </button>
              <output aria-live="off" ref={readout} aria-label="Timecode" />
              <span className="duration">/ {time(frameCount, fps)}</span>
            </div>
            <input
              aria-label="Seek frame"
              type="range"
              ref={slider}
              min={0}
              max={frameCount - 1}
              defaultValue={0}
              onInput={(e) => seek(e.currentTarget.valueAsNumber)}
            />
          </footer>
        </section>
        <aside>
          <section className="identity">
            <small>Active package</small>
            <h1>{m.sourceId.replaceAll("-", " ")}</h1>
            <p>
              Revision {m.sourceRevision} &nbsp; · &nbsp; {frameCount} frames
              &nbsp; · &nbsp; {loop ? "Loop" : "Once"}
            </p>
            <p className="mode">
              {m.lighting.mode} · {m.lighting.layout.reduce((a, b) => a + b)}{" "}
              logical zones
            </p>
            <code>{m.packageId}</code>
          </section>
          {warning && (
            <p className="warning" role="alert">
              {warning}
            </p>
          )}
          <Simulation
            device={selection.device}
            id={m.packageId}
            feed={feed}
            canvas={leds}
            enabled={light}
          />
        </aside>
      </main>
    </div>
  );
}
function Player() {
  const [selection, select] = useState<Selection>(),
    [error, setError] = useState(""),
    [loading, load] = useState(true);
  const failed = useRef(new Set<string>());
  const [audience, full] = useState(kiosk);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") full(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, []);
  useEffect(() => {
    if (!loading) return;
    selectPackage(failed.current)
      .then(select)
      .catch((e) => setError(e.message))
      .finally(() => load(false));
  }, [loading]);
  if (selection)
    return (
      <Review
        key={selection.manifest.packageId}
        selection={selection}
        display={audience}
        show={full}
        failed={() => {
          failed.current.add(selection.manifest.packageId);
          select(undefined);
          load(true);
        }}
      />
    );
  return (
    <div className="empty">
      {!audience && (
        <section>
          <Brand />
          {loading ? (
            <p>Checking local package…</p>
          ) : (
            <>
              <p role="alert">{error}</p>
              <button
                className="primary"
                onClick={() => {
                  failed.current.clear();
                  load(true);
                }}
              >
                Retry
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Player />);
