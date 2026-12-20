import { useEffect, useState } from "react";
import type { Element, FileAsset } from "../core/schema";
import type { Editor } from "./useEditor";
import { bindImage, setAspect } from "../core/source";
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
export function EditFields({ editor: e, id }: { editor: Editor; id: string }) {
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
      {usage === "subject" && bottle && (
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
      {usage && (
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
