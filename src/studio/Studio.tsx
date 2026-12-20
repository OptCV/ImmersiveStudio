import { useEffect, useMemo, useState } from "react";
import { useEditor, type Editor } from "./useEditor";
import { Library } from "./Library";
import { Delivery } from "./Delivery";
import { Campaign } from "./Campaign";
import { EditFields } from "./EditFields";
import { validateProject, type Project } from "../core/project";
import type { Role } from "../core/schema";
import type { ViewerInput } from "../core/evaluate";
import { Health } from "./Health";
import { Icon } from "./Icon";
import { Monitor } from "./Monitor";
import { Timeline, timeCode } from "./Timeline";
import { useTransport } from "./useTransport";
import "./style.css";
import "./editing.css";

const labels = {
  background: "Background",
  atmosphere: "Atmosphere",
  subject: "Subject",
  visualEffects: "Visual Effects",
  branding: "Branding",
  environmentalLighting: "Environmental Lighting",
};
const roles = Object.keys(labels) as Role[];
const pretty = (id: string) =>
  id === "cta" ? "CTA" : id[0].toUpperCase() + id.slice(1).replaceAll("-", " ");
const percent = (n: number) => +(100 * n).toFixed(2) + "%";

function details(project: Project, id: string) {
  const el = project.layers.find((l) => l.element.id === id)?.element;
  if (!el) {
    const cue = project.lighting.cues.find((item) => item.id === id)!;
    return {
      role: project.lighting.role,
      kind: cue.effect,
      rows: {
        Edge: cue.target.edge,
        Color: cue.color,
        Intensity: percent(cue.intensity),
        Priority: cue.priority,
        ...(cue.effect === "bloom"
          ? { Peak: cue.peakMarker }
          : { Frames: cue.start + " – " + (cue.end - 1) }),
      },
    };
  }
  const asset =
    el.kind === "asset" ? project.assets.get(el.assetId) : undefined;
  return {
    role: el.role,
    kind: asset?.generator ?? el.kind,
    rows: {
      ...(asset?.generator === "perfumeBottle" ? { Shape: asset.shape } : {}),
      ...(el.kind === "asset"
        ? {
            Fit: el.fit,
            Position: el.position.map(percent).join("  ·  "),
            Anchor: el.anchor.map(percent).join("  ·  "),
            Size: el.box.map(percent).join(" × "),
          }
        : {}),
      ...(el.kind === "text"
        ? { Copy: el.content, "Font size": percent(el.fontSize) }
        : {}),
      ...("subjectId" in el
        ? { Subject: el.subjectId, Binding: el.binding }
        : {}),
      ...("colorSlot" in el
        ? { Color: project.campaign.palette[el.colorSlot] }
        : {}),
      ...("peakMarker" in el ? { Peak: el.peakMarker } : {}),
      ...(el.kind === "asset" && el.plane ? { Plane: el.plane } : {}),
      Opacity: el.tracks.opacity ? "Animated" : percent(el.opacity),
      "Draw order": el.z,
    },
  };
}
function Properties({
  project,
  id,
  editor,
}: {
  project: Project;
  id: string;
  editor: Editor;
}) {
  const { role, kind, rows } = details(project, id);
  return (
    <section className="properties">
      <div className="object">
        <span>
          <Icon name={role} size={21} />
        </span>
        <div>
          <h3>{pretty(id)}</h3>
          <small>{kind}</small>
        </div>
      </div>
      {!editor.readonly && <EditFields id={id} editor={editor} />}
      <dl>
        {Object.entries(rows).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              {k === "Color" && <i style={{ background: String(v) }} />}
              {String(v)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
export function Studio() {
  const editor = useEditor();
  return <Document key={editor.generation} editor={editor} />;
}
function Document({ editor }: { editor: Editor }) {
  const { campaign: source, scene, lighting: cues } = editor.source;
  const reference = source.markers.glintExit;
  const [marker, setMarker] = useState(reference);
  useEffect(() => setMarker(reference), [reference]);
  const project = useMemo(() => {
    try {
      return validateProject(
        { ...source, markers: { ...source.markers, glintExit: marker } },
        {
          elements: scene.elements.map((el) =>
            el.kind === "text" && !el.content ? { ...el, content: " " } : el,
          ),
        },
        cues,
      );
    } catch (error) {
      return error instanceof Error
        ? error
        : new Error("Invalid reference campaign");
    }
  }, [marker, source, scene, cues]);
  if (project instanceof Error)
    return (
      <section role="alert">
        <h2>Cannot open AUREL</h2>
        <p>{project.message}</p>
        <button onClick={() => location.reload()}>Reload source</button>
      </section>
    );
  return <Workspace project={project} setMarker={setMarker} editor={editor} />;
}
function Workspace({
  project,
  setMarker,
  editor,
}: {
  project: Project;
  setMarker: (n: number) => void;
  editor: Editor;
}) {
  const reference = editor.source.campaign.markers.glintExit;
  const [resetId, resetView] = useState(0);
  const marker = project.campaign.markers.glintExit;
  const { campaign, lighting, layers } = project;
  const clock = useTransport(campaign);
  const [hidden, hide] = useState<Role[]>([]);
  const [solo, isolate] = useState<Role>();
  const [selected, select] = useState("hero");
  const [expanded, expand] = useState<Role[]>(["subject"]);
  const [drawer, open] = useState<"layers" | "inspector">();
  const [full, focus] = useState(false);
  const role = details(project, selected).role;
  const [viewer, setViewer] = useState<ViewerInput>();
  const inspect = useMemo(
    () => ({ hidden, solo, viewer }),
    [hidden, solo, viewer],
  );
  const reset = () => {
    hide([]);
    isolate(undefined);
  };
  function jump(value: number) {
    setMarker(value);
    clock.seek(value);
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        focus(false);
        open(undefined);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const altered = !!(solo || hidden.length || marker !== reference || viewer);
  return (
    <div className={"studio " + (full ? "full " : "") + (drawer ?? "")}>
      <header>
        <div className="brand">
          <svg
            viewBox="0 0 32 32"
            width="29"
            height="29"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M3 21V9l13-6 13 6v12l-13 7-13-7ZM8 19v-7l8-4 8 4v7l-8 4-8-4Zm5-3v-2l3-1.5 3 1.5v2l-3 2-3-2Z" />
          </svg>
          <span>Immersive Studio</span>
        </div>
        <h1 title={campaign.title}>{campaign.title}</h1>
        <small className="revision">
          Rev {String(campaign.revision).padStart(2, "0")}
        </small>
        <Library editor={editor} />
        <Delivery editor={editor} />
        <div className="right">
          <Health />
          <span className="source">
            <Icon name="monitor" size={16} />
            Source preview
          </span>
        </div>
      </header>
      <nav>
        <button onClick={() => open("layers")}>
          <Icon name="layers" />
          Layers
        </button>
        <button onClick={() => open("inspector")}>
          <Icon name="tune" />
          Inspector
        </button>
      </nav>
      {drawer && (
        <button
          aria-label="Dismiss panel"
          className="scrim"
          onClick={() => open(undefined)}
        />
      )}
      <aside className="left">
        <h2>
          Layers
          <button
            title="Reset visibility and solo"
            aria-label="Reset layers"
            onClick={reset}
            disabled={!hidden.length && !solo}
          >
            <Icon name="reset" size={15} />
          </button>
          <button
            className="dismiss"
            aria-label="Close layers"
            onClick={() => open(undefined)}
          >
            <Icon name="close" />
          </button>
        </h2>
        <div className="list">
          {roles.map((r) => {
            const ids =
              r === lighting.role
                ? lighting.cues.map((c) => c.id)
                : layers
                    .filter((l) => l.element.role === r)
                    .map((l) => l.element.id);
            const active = role === r;
            const shown = expanded.includes(r);
            const visible = !hidden.includes(r);
            return (
              <div
                key={r}
                className={
                  "group " +
                  (active ? "chosen " : "") +
                  (!visible || (solo && solo !== r) ? "muted" : "")
                }
              >
                <div className="row">
                  <button
                    className="role"
                    aria-label={labels[r]}
                    aria-expanded={shown}
                    onClick={() => {
                      select(ids[0]);
                      expand(
                        shown
                          ? expanded.filter((a) => a !== r)
                          : [...expanded, r],
                      );
                    }}
                  >
                    <Icon name="down" size={12} />
                    <Icon name={r} />
                    <span>
                      {labels[r]} <small>{ids.length}</small>
                    </span>
                  </button>
                  <button
                    className="solo"
                    aria-pressed={solo === r}
                    aria-label={"Solo " + labels[r]}
                    title={"Solo " + labels[r]}
                    onClick={() => {
                      hide(hidden.filter((h) => h !== r));
                      isolate(solo === r ? undefined : r);
                    }}
                  >
                    S
                  </button>
                  <button
                    className="eye"
                    aria-label={(visible ? "Hide " : "Show ") + labels[r]}
                    title={(visible ? "Hide " : "Show ") + labels[r]}
                    onClick={() => {
                      if (solo === r) isolate(undefined);
                      hide(
                        visible
                          ? [...hidden, r]
                          : hidden.filter((h) => h !== r),
                      );
                    }}
                  >
                    <Icon name={visible ? "eye" : "off"} size={16} />
                  </button>
                </div>
                {shown &&
                  ids.map((id) => (
                    <button
                      key={id}
                      className="child"
                      aria-pressed={selected === id}
                      onClick={() => {
                        select(id);
                        if (window.innerWidth < 1060) open("inspector");
                      }}
                    >
                      {pretty(id)}
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
        {!editor.readonly && <Campaign editor={editor} />}
        <section className="viewer">
          <div>
            <button
              aria-pressed={!!viewer}
              onClick={() =>
                setViewer(
                  viewer ? undefined : { present: true, x: 0.5, proximity: 0 },
                )
              }
            >
              <Icon name="viewer" size={16} /> Simulate viewer
            </button>
            {viewer && (
              <button onClick={() => setViewer(undefined)}>
                <Icon name="reset" size={13} /> Reset viewer
              </button>
            )}
          </div>
          {viewer &&
            (["x", "proximity"] as const).map((key) => {
              const label = key === "x" ? "Position" : "Proximity";
              return (
                <label key={key}>
                  {label}
                  <input
                    type="range"
                    aria-label={"Viewer " + label.toLowerCase()}
                    min="0"
                    max="1"
                    step="0.01"
                    value={viewer[key]}
                    onChange={(e) =>
                      setViewer({
                        ...viewer,
                        [key]: e.currentTarget.valueAsNumber,
                      })
                    }
                  />
                  <span>{Math.round(viewer[key] * 100)}%</span>
                </label>
              );
            })}
        </section>
        <div className="note">
          <span>
            {altered
              ? "Temporary preview changes"
              : editor.readonly
                ? "Read-only reference"
                : "Inspection only · visibility and solo"}
          </span>
          <button
            onClick={() => {
              reset();
              setViewer(undefined);
              jump(reference);
              clock.repeat(campaign.loop);
              select("hero");
              expand(["subject"]);
              resetView(resetId + 1);
              open(undefined);
            }}
          >
            <Icon name="reset" size={14} />
            Reset preview
          </button>
        </div>
      </aside>
      <Monitor
        images={editor.images}
        key={resetId}
        project={project}
        frame={clock.frame}
        inspection={inspect}
        full={full}
        expand={() => {
          focus(!full);
          open(undefined);
        }}
      />
      <aside className="rightPanel">
        <h2>
          Inspector
          <button
            className="dismiss"
            aria-label="Close inspector"
            onClick={() => open(undefined)}
          >
            <Icon name="close" />
          </button>
        </h2>
        <Properties project={project} id={selected} editor={editor} />
        <section className="marker">
          <h3>
            <Icon name="link" size={16} />
            Linked marker
          </h3>
          <div className="markerName">
            <button title="Seek to glintExit" onClick={() => jump(marker)}>
              <Icon name="marker" size={14} />
              glintExit
            </button>
            <span>{timeCode(marker, campaign.fps)}</span>
          </div>
          <div className="adjust">
            <label>
              Frame
              <input
                key={marker}
                aria-label="glintExit frame"
                title="Whole frames 151–299"
                type="number"
                min={151}
                max={299}
                defaultValue={marker}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && e.currentTarget.reportValidity())
                    e.currentTarget.blur();
                  if (e.key === "Escape")
                    e.currentTarget.value = String(marker);
                }}
                onBlur={(e) => {
                  const input = e.currentTarget;
                  if (
                    input.value &&
                    input.validity.valid &&
                    input.valueAsNumber !== marker
                  )
                    jump(input.valueAsNumber);
                  else input.value = String(marker);
                }}
              />
            </label>
            <button
              title="Move peak to 6.5 seconds"
              onClick={() => jump(195)}
              disabled={marker === 195}
            >
              Set 195
            </button>
            <button
              title={"Reset glintExit to " + reference}
              aria-label="Reset marker"
              onClick={() => jump(reference)}
            >
              <Icon name="reset" size={15} />
            </button>
          </div>
          <p>Links the glass reflection, edge trail and right-wall bloom.</p>
          {!editor.readonly && marker !== reference && (
            <button
              className="primary"
              onClick={() =>
                editor.edit((doc) => (doc.campaign.markers.glintExit = marker))
              }
            >
              Apply timing
            </button>
          )}
        </section>
      </aside>
      <Timeline
        project={project}
        clock={clock}
        jump={() => {
          focus(false);
          jump(marker);
          select("bottle-glint-wall");
          if (window.innerWidth < 1060) open("inspector");
        }}
      />
    </div>
  );
}
