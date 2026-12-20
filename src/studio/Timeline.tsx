import { useMemo, useState, type CSSProperties } from "react";
import { strength } from "../lighting/cinematic";
import type { Project } from "../core/project";
import type { Transport } from "./useTransport";
import { Icon } from "./Icon";

export function timeCode(frame: number, fps: number) {
  return [
    Math.floor(frame / (fps * 60)),
    Math.floor(frame / fps) % 60,
    frame % fps,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function Timeline({
  project,
  clock,
  jump,
}: {
  project: Project;
  clock: Transport;
  jump: () => void;
}) {
  const {
    campaign: { fps, frameCount, markers },
    lighting,
  } = project;
  const { frame, playing, loop, repeat, toggle, seek } = clock;
  const [draft, setDraft] = useState<string>();
  const position = (n: number) => (100 * n) / (frameCount - 1) + "%";
  const lane = useMemo(() => {
    const stops = [];
    for (let i = 0; i < frameCount; i += 3) {
      const level = Math.max(
        0,
        ...lighting.cues.map((c) => c.intensity * strength(c, i, markers)),
      );
      stops.push(
        project.campaign.palette.light +
          Math.round(255 * Math.min(1, level * 1.9))
            .toString(16)
            .padStart(2, "0"),
      );
    }
    return "linear-gradient(90deg," + stops.join(",") + ")";
  }, [project]);
  return (
    <footer>
      <div className="transport">
        <div className="readout">
          <strong>{timeCode(frame, fps)}</strong>
          <span>/ {timeCode(frameCount, fps)}</span>
        </div>
        <div className="controls">
          <button
            aria-label="Previous frame"
            title="Previous frame (←)"
            onClick={() => seek(frame - 1)}
          >
            <Icon name="prev" />
          </button>
          <button
            className="play"
            aria-label={playing ? "Pause" : "Play"}
            title="Play or pause (Space)"
            onClick={toggle}
          >
            <Icon name={playing ? "pause" : "play"} />
          </button>
          <button
            aria-label="Next frame"
            title="Next frame (→)"
            onClick={() => seek(frame + 1)}
          >
            <Icon name="next" />
          </button>
          <button
            aria-label="Loop"
            title="Loop"
            aria-pressed={loop}
            onClick={() => repeat(!loop)}
          >
            <Icon name="loop" />
          </button>
        </div>
        <div className="frames">
          <label>
            Frame{" "}
            <input
              type="number"
              aria-label="Current frame"
              min={0}
              max={frameCount - 1}
              value={draft ?? frame}
              onFocus={() => {
                if (playing) seek(frame);
              }}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setDraft(undefined);
              }}
              onBlur={(e) => {
                if (e.target.value && e.target.validity.valid)
                  seek(e.target.valueAsNumber);
                setDraft(undefined);
              }}
            />
          </label>{" "}
          <span>{fps} fps</span>
        </div>
      </div>
      <div
        className="tracks"
        style={
          {
            "--head": position(frame),
            "--marker": position(markers.glintExit),
          } as CSSProperties
        }
      >
        <div className="trackLabels">
          <span>Timeline</span>
          <span>
            <Icon name="environmentalLighting" size={14} /> Lighting
          </span>
        </div>
        <div className="ruler">
          <div className="seconds">
            {Array.from({ length: frameCount / fps + 1 }, (_, i) => (
              <span key={i}>{i}s</span>
            ))}
          </div>
          <div className="ticks" />
          <div className="lightLane" style={{ backgroundImage: lane }} />
          <input
            type="range"
            aria-label="Seek frame"
            min={0}
            max={frameCount - 1}
            value={frame}
            onChange={(e) => seek(e.target.valueAsNumber)}
          />
          <button
            className="flag"
            title="Select glintExit"
            aria-label="Select glintExit"
            onClick={jump}
          >
            <Icon name="marker" size={13} />
            glintExit
          </button>
          <i className="head" />
        </div>
      </div>
    </footer>
  );
}
