import { useLayoutEffect, useRef, useState } from "react";
import { createRenderer } from "../render/draw";
import { drawWall } from "./wall";
import { Icon } from "./Icon";
import { evaluate, type Inspection } from "../core/evaluate";
import type { Project } from "../core/project";

export function Monitor({
  project,
  frame,
  inspection,
  full,
  expand,
}: {
  project: Project;
  frame: number;
  inspection: Inspection;
  full: boolean;
  expand: () => void;
}) {
  const monitor = useRef<HTMLCanvasElement>(null);
  const wall = useRef<HTMLDivElement>(null);
  const halo = useRef<HTMLCanvasElement>(null);
  const dots = useRef<HTMLCanvasElement>(null);
  const [draw] = useState(() => createRenderer());
  const [zones, show] = useState(false);
  const [actual, zoom] = useState(false);
  const [clean, compare] = useState(false);
  const [warning, warn] = useState("");
  const { campaign, lighting } = project;
  const { width, height } = campaign.canvas;
  useLayoutEffect(() => {
    const result = evaluate(project, frame, inspection);
    // Keep the same raster path before and after pixel inspection.
    warn(
      draw(
        monitor.current!.getContext("2d", { willReadFrequently: true })!,
        campaign,
        result.operations,
      ).join(", "),
    );
    drawWall(
      halo.current!.getContext("2d", { willReadFrequently: true })!,
      result.rgb,
      lighting.layout,
      false,
    );
    if (zones)
      drawWall(
        dots.current!.getContext("2d")!,
        result.rgb,
        lighting.layout,
        true,
      );
  }, [project, frame, inspection, zones, actual]);
  useLayoutEffect(() => {
    const view = wall.current!;
    view.scrollTo(
      actual ? (view.scrollWidth - view.clientWidth) / 2 : 0,
      actual ? (view.scrollHeight - view.clientHeight) / 2 : 0,
    );
  }, [actual]);
  return (
    <main>
      <div className="viewbar">
        <div className="segment">
          <button aria-pressed={!clean} onClick={() => compare(false)}>
            Wall
          </button>
          <button aria-pressed={clean} onClick={() => compare(true)}>
            Clean
          </button>
        </div>
        <div className="tools">
          <button
            title="Show logical RGB zones"
            disabled={clean}
            aria-pressed={zones && !clean}
            onClick={() => show(!zones)}
          >
            <Icon name="zones" size={15} />
            Zones
          </button>
          <div className="segment">
            <button aria-pressed={!actual} onClick={() => zoom(false)}>
              Fit
            </button>
            <button aria-pressed={actual} onClick={() => zoom(true)}>
              1:1
            </button>
          </div>
          <button
            title="Expand preview (Esc to close)"
            aria-label={full ? "Close expanded preview" : "Expand preview"}
            onClick={expand}
          >
            <Icon name={full ? "close" : "expand"} />
          </button>
        </div>
      </div>
      <div
        ref={wall}
        className={"wall" + (clean ? " clean" : "") + (actual ? " actual" : "")}
      >
        <div className="mount">
          <div
            className="screen"
            style={actual ? { width, height } : undefined}
          >
            <canvas
              ref={halo}
              className="halo"
              width="180"
              height="250"
              aria-label="Wall simulation"
            />
            <canvas
              ref={monitor}
              className="art"
              width={actual ? width : width / 2}
              height={actual ? height : height / 2}
              aria-label="Clean artwork"
            />
            {zones && (
              <canvas
                ref={dots}
                className="dots"
                width="540"
                height="750"
                aria-label="Zone colors"
              />
            )}
          </div>
        </div>
      </div>
      <div className="caption">
        <span>
          {width} × {height} <b>·</b> 9:16
        </span>
        <span>
          {warning ||
            (clean
              ? "Clean artwork"
              : inspection.hidden?.includes(lighting.role) ||
                  (inspection.solo && inspection.solo !== lighting.role)
                ? "Wall light off"
                : "Cinematic draft · " +
                  lighting.layout.reduce((a, b) => a + b) +
                  " zones")}
        </span>
      </div>
    </main>
  );
}
