import { useEffect, useState } from "react";
import { edges, type Cue, type Element, type FileAsset } from "../core/schema";
import type { Editor } from "./useEditor";
import { bindImage, setAspect } from "../core/source";
import { applyVariant } from "../core/variant";
import { defaults } from "../core/product";
function Numeric({
  label,
  value,
  min,
  max,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  change: (n: number) => void;
}) {
  const [draft, set] = useState<string>();
  useEffect(() => set(undefined), [value]);
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        min={min}
        max={max}
        value={draft ?? Number(value.toFixed(3))}
        onChange={(ev) => set(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" && ev.currentTarget.reportValidity())
            ev.currentTarget.blur();
          if (ev.key === "Escape") set(undefined);
        }}
        onBlur={(ev) => {
          if (draft && ev.target.validity.valid)
            change(ev.target.valueAsNumber);
          set(undefined);
        }}
      />
    </label>
  );
}
function CueFields({ cue, editor: e }: { cue: Cue; editor: Editor }) {
  function patch(update: (c: Cue) => void) {
    e.edit((doc) => update(doc.lighting.cues.find((c) => c.id === cue.id)!));
  }
  const duration = e.source.campaign.frameCount;
  const span = cue.effect === "hold" ? cue.fadeInFrames + cue.fadeOutFrames : 1;
  return (
    <fieldset className="editFields" disabled={e.busy}>
      <div className="fields">
        <label>
          Cue color
          <input
            type="color"
            value={cue.color}
            onChange={(ev) => patch((c) => (c.color = ev.target.value))}
          />
        </label>
        <Numeric
          label="Cue level (%)"
          value={cue.intensity * 100}
          min={0}
          max={100}
          change={(n) => patch((c) => (c.intensity = n / 100))}
        />
      </div>
      <label>
        Target edge
        <select
          value={cue.target.edge}
          onChange={(ev) =>
            patch(
              (c) => (c.target.edge = ev.target.value as Cue["target"]["edge"]),
            )
          }
        >
          {[...edges, "all"].map((edge) => (
            <option key={edge}>{edge}</option>
          ))}
        </select>
      </label>
      <div className="fields">
        {cue.effect === "bloom" ? (
          <>
            <Numeric
              label="Attack frames"
              min={1}
              max={151}
              value={cue.attackFrames}
              change={(n) =>
                patch((c) => {
                  if (c.effect === "bloom") c.attackFrames = Math.round(n);
                })
              }
            />
            <Numeric
              label="Release frames"
              min={1}
              max={duration - 299}
              value={cue.releaseFrames}
              change={(n) =>
                patch((c) => {
                  if (c.effect === "bloom") c.releaseFrames = Math.round(n);
                })
              }
            />
          </>
        ) : (
          <>
            <Numeric
              label="Start frame"
              min={0}
              max={cue.end - span}
              value={cue.start}
              change={(n) =>
                patch((c) => {
                  if (c.effect !== "bloom") c.start = Math.round(n);
                })
              }
            />
            <Numeric
              label="End (exclusive)"
              min={cue.start + span}
              max={duration}
              value={cue.end}
              change={(n) =>
                patch((c) => {
                  if (c.effect !== "bloom") c.end = Math.round(n);
                })
              }
            />
          </>
        )}
      </div>
    </fieldset>
  );
}
function Models({ e }: { e: Editor }) {
  const p = e.source.campaign.product;
  const [files, choose] = useState<{ gold?: File; blue?: File }>({});
  const pick = (key: "gold" | "blue") => (
    <label key={key} className="upload">
      {p ? "Replace " : ""}
      {key === "gold" ? "Gold" : "Blue"} GLB
      <input
        type="file"
        accept=".glb"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            if (p) void e.replaceModel(key, file);
            else choose({ ...files, [key]: file });
          }
          event.target.value = "";
        }}
      />
    </label>
  );
  if (!p)
    return (
      <details className="modelImport">
        <summary>Interactive 3D copy</summary>
        <p>
          Choose two static bottles up to 10 MiB each. The new copy uses the
          Golden Hour palette, offer and lighting. The original stays intact.
        </p>
        {pick("gold")}
        <small>{files.gold?.name}</small>
        {pick("blue")}
        <small>{files.blue?.name}</small>
        <button
          type="button"
          className="primary"
          disabled={!files.gold || !files.blue}
          onClick={() => void e.interactive(files.gold!, files.blue!)}
        >
          Save as interactive copy
        </button>
      </details>
    );
  const active = p.models[p.selected];
  return (
    <>
      <label>
        Authored product
        <select
          value={p.selected}
          onChange={(event) =>
            e.edit((doc) =>
              applyVariant(
                doc,
                event.target.value === "blue" ? "blue" : "gold",
              ),
            )
          }
        >
          <option value="gold">Golden Hour</option>
          <option value="blue">Blue Hour</option>
        </select>
      </label>
      <small>
        Contain · Base center · {active.triangles.toLocaleString("en-US")}{" "}
        triangles
      </small>
      <small>{active.credit}</small>
      {active.warnings.map((w, i) => (
        <small key={i}>{w}</small>
      ))}
      <div className="fields">
        {(["orientation", "limit", "turn"] as const).map((key, i) => (
          <Numeric
            key={key}
            label={["Front (°)", "Yaw limit (°)", "Turn (°)"][i]}
            value={p[key]}
            min={i === 0 ? -24 : 0}
            max={i === 2 ? 12 : 24}
            change={(n) => e.edit((doc) => (doc.campaign.product![key] = n))}
          />
        ))}
        <button
          onClick={() =>
            e.edit((doc) => Object.assign(doc.campaign.product!, defaults))
          }
        >
          Reset turn
        </button>
      </div>
      <button
        aria-pressed={e.fallback}
        onClick={() => e.showFallback(!e.fallback)}
      >
        Preview fallback
      </button>
      <details className="modelImport">
        <summary>Replace 3D assets</summary>
        {pick("gold")}
        {pick("blue")}
      </details>
    </>
  );
}
export function EditFields({ editor: e, id }: { editor: Editor; id: string }) {
  const cue = e.source.lighting.cues.find((item) => item.id === id);
  if (cue) return <CueFields cue={cue} editor={e} />;
  const el = e.source.scene.elements.find((item) => item.id === id);
  if (!el || (el.kind !== "text" && el.kind !== "asset")) return null;
  function patch(fn: (el: Element) => void) {
    e.edit((doc) => fn(doc.scene.elements.find((item) => item.id === id)!));
  }
  const usage: FileAsset["usage"] | undefined =
    id === "hero"
      ? "subject"
      : id === "environment"
        ? "background"
        : id === "wordmark"
          ? "branding"
          : undefined;
  const custom = e.source.campaign.assets.find(
    (a) => !a.generator && a.usage === usage,
  );
  const bottle = e.source.campaign.assets.find(
    (a) => a.generator === "perfumeBottle",
  );
  return (
    <fieldset className="editFields" disabled={e.busy}>
      {usage === "subject" && <Models e={e} />}
      {usage === "subject" && bottle && !e.source.campaign.product && (
        <label>
          Product shape
          <select
            value={custom ? "custom" : bottle.shape}
            onChange={(ev) =>
              e.edit((doc) => {
                bindImage(doc, "subject");
                const product = doc.campaign.assets.find(
                  (a) => a.generator === "perfumeBottle",
                )!;
                product.shape =
                  ev.target.value === "round" ? "round" : "faceted";
              })
            }
          >
            <option value="faceted">Faceted</option>
            <option value="round">Round</option>
            {custom && <option value="custom">Imported artwork</option>}
          </select>
        </label>
      )}
      {el.kind === "text" && (
        <>
          <label>
            Copy
            <input
              aria-label="Copy"
              required
              maxLength={256}
              value={el.content}
              onChange={(ev) =>
                patch((item) => {
                  if (item.kind === "text") item.content = ev.target.value;
                })
              }
            />
          </label>
          <Numeric
            label="Font size (%)"
            value={el.fontSize * 100}
            min={0.5}
            max={25}
            change={(n) =>
              patch((item) => {
                if (item.kind === "text") item.fontSize = n / 100;
              })
            }
          />
        </>
      )}
      <div className="fields">
        <Numeric
          label="X (%)"
          value={el.position[0] * 100}
          min={0}
          max={100}
          change={(n) => patch((item) => (item.position[0] = n / 100))}
        />
        <Numeric
          label="Y (%)"
          value={el.position[1] * 100}
          min={0}
          max={100}
          change={(n) => patch((item) => (item.position[1] = n / 100))}
        />
        <Numeric
          label="Scale (%)"
          value={el.scale * 100}
          min={10}
          max={400}
          change={(n) => patch((item) => (item.scale = n / 100))}
        />
        <Numeric
          label="Angle (°)"
          value={el.rotation}
          min={-360}
          max={360}
          change={(n) => patch((item) => (item.rotation = n))}
        />
        {!el.tracks.opacity && (
          <Numeric
            label="Opacity (%)"
            value={el.opacity * 100}
            min={0}
            max={100}
            change={(n) => patch((item) => (item.opacity = n / 100))}
          />
        )}
      </div>
      {usage && !(usage === "subject" && e.source.campaign.product) && (
        <>
          <label className="upload">
            {usage === "branding"
              ? "Import logo"
              : usage === "subject"
                ? "Replace product"
                : "Replace background"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(ev) => {
                const file = ev.target.files?.[0];
                if (file) void e.upload(file, usage);
                ev.target.value = "";
              }}
            />
          </label>
          {custom && !custom.generator && (
            <>
              <small>{custom.credit}</small>
              <button onClick={() => e.edit((doc) => bindImage(doc, usage))}>
                Restore built-in
              </button>
            </>
          )}
        </>
      )}
      <button
        className="restore"
        onClick={() =>
          e.edit((doc) => {
            if (usage === "subject") {
              const bottle = doc.campaign.assets.find(
                (a) => a.generator === "perfumeBottle",
              )!;
              bottle.shape = e.saved.campaign.assets.find(
                (a) => a.generator === "perfumeBottle",
              )!.shape;
            }
            const baseline = structuredClone(e.saved);
            setAspect(
              baseline,
              doc.campaign.canvas.width > doc.campaign.canvas.height,
            );
            const old = baseline.scene.elements.find((a) => a.id === id)!;
            if (usage) {
              const saved = e.saved.campaign.assets.find(
                (a): a is FileAsset => !a.generator && a.usage === usage,
              );
              bindImage(doc, usage, saved);
            }
            doc.scene.elements[
              doc.scene.elements.findIndex((a) => a.id === id)
            ] = structuredClone(old);
          })
        }
      >
        Reset element
      </button>
    </fieldset>
  );
}
