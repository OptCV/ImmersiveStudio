import { useLayoutEffect, useRef, useState } from "react";
import { createRenderer } from "../render/draw";
import { drawWall } from "./wall";
import { Icon } from "./Icon";
import { evaluate, type Inspection } from "../core/evaluate";
import type { Project } from "../core/project";
import type { Campaign } from "../core/schema";
import { useProduct } from "./useProduct";

export function Monitor({
  saved,
  fallback,
  monitor,
  simulating,
  project,
  frame,
  inspection,
  full,
  expand,
  images,
}: {
  saved: Campaign;
  fallback: boolean;
  monitor: React.RefObject<HTMLCanvasElement | null>;
  simulating: boolean;
  project: Project;
  frame: number;
  inspection: Inspection;
  full: boolean;
  expand: () => void;
  images: ReadonlyMap<string, HTMLCanvasElement>;
}) {
  const wall = useRef<HTMLDivElement>(null);
  const halo = useRef<HTMLCanvasElement>(null);
  const dots = useRef<HTMLCanvasElement>(null);
  const [draw] = useState(() => createRenderer());
  const [zones, show] = useState(false);
  const [actual, zoom] = useState(false);
  const [clean, compare] = useState(false);
  const [warning, warn] = useState("");
  const { campaign, lighting } = project;
  const model = useProduct(campaign, saved);
  const selected = campaign.product?.selected;
  const previous = useRef(selected);
  useLayoutEffect(() => {
    const changed = previous.current !== selected;
    previous.current = selected;
    const art = monitor.current;
    if (
      !art ||
      !changed ||
      !selected ||
      !simulating ||
      !inspection.reaction ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const fade = art.animate([{ opacity: 0.86 }, { opacity: 1 }], {
      duration: 180,
      easing: "ease-out",
    });
    return () => fade.cancel();
  }, [selected, simulating]);
  const { width, height } = campaign.canvas;
  const wide = width > height;
  useLayoutEffect(() => {
    if (campaign.product && !model.ready) return;
    const result = evaluate(project, frame, inspection);
    // Keep the same raster path before and after pixel inspection.
    warn(
      draw(
        monitor.current!.getContext("2d", { willReadFrequently: true })!,
        campaign,
        result.operations,
        images,
        fallback
          ? model.stills.current
          : (model.pass.current ?? model.stills.current),
      ).join(", "),
    );
    drawWall(
      halo.current!.getContext("2d", { willReadFrequently: true })!,
      result.rgb,
      lighting.layout,
      false,
      wide,
    );
    if (zones)
      drawWall(
        dots.current!.getContext("2d")!,
        result.rgb,
        lighting.layout,
        true,
        wide,
      );
  }, [
    project,
    frame,
    inspection,
    zones,
    actual,
    images,
    model.ready,
    model.error,
    fallback,
  ]);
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
            className={wide ? "screen landscape" : "screen"}
            style={actual ? { width, height } : undefined}
          >
            <canvas
              ref={halo}
              className="halo"
              width={wide ? 250 : 180}
              height={wide ? 180 : 250}
              aria-label="Wall simulation"
            />
            <canvas
              ref={monitor}
              data-renderer={
                campaign.product
                  ? model.ready
                    ? fallback || model.error
                      ? "still"
                      : "webgl"
                    : "pending"
                  : "canvas"
              }
              tabIndex={simulating ? 0 : undefined}
              className="art"
              width={actual ? width : width / 2}
              height={actual ? height : height / 2}
              aria-label="Clean artwork"
            />
            {zones && (
              <canvas
                ref={dots}
                className="dots"
                width={wide ? 750 : 540}
                height={wide ? 540 : 750}
                aria-label="Zone colors"
              />
            )}
          </div>
        </div>
      </div>
      <div className="caption">
        <span>
          {width} × {height} <b>·</b> {wide ? "16:9" : "9:16"}
        </span>
        <span>
          {model.error ||
            (campaign.product && !model.ready
              ? "Preparing 3D products…"
              : fallback
                ? "Still fallback · preview only"
                : "") ||
            warning ||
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
