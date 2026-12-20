import { setAspect, setLight } from "../core/source";
import type { Editor } from "./useEditor";

const colors = {
  back: "Stage",
  glass: "Glass",
  metal: "Metal",
  light: "Light",
  type: "Type",
};
export function Campaign({ editor: e }: { editor: Editor }) {
  const { campaign, lighting } = e.source;
  const wide = campaign.canvas.width > campaign.canvas.height;
  const peak = lighting.cues.find((c) => c.effect === "bloom")!.intensity;
  return (
    <fieldset className="campaignTools" disabled={e.busy}>
      <legend>Campaign</legend>
      <div className="segment">
        <button
          aria-pressed={!wide}
          onClick={() => e.edit((doc) => setAspect(doc, false))}
        >
          Portrait
        </button>
        <button
          aria-pressed={wide}
          onClick={() => e.edit((doc) => setAspect(doc, true))}
        >
          Landscape
        </button>
      </div>
      <div className="colors">
        {Object.entries(colors).map(([key, label]) => (
          <label key={key} title={campaign.palette[key]}>
            <input
              type="color"
              aria-label={label + " color"}
              value={campaign.palette[key]}
              onChange={(ev) =>
                e.edit((doc) => {
                  doc.campaign.palette[key] = ev.target.value.toUpperCase();
                  if (key === "light") setLight(doc, peak);
                })
              }
            />
            {label}
          </label>
        ))}
      </div>
      <label className="peak">
        Wall peak{" "}
        <input
          type="range"
          aria-label="Wall peak"
          min={0}
          max={100}
          value={Math.round(peak * 100)}
          onChange={(ev) =>
            e.edit((doc) => setLight(doc, ev.target.valueAsNumber / 100))
          }
        />
        <span>{Math.round(peak * 100)}%</span>
      </label>
    </fieldset>
  );
}
