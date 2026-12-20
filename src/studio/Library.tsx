import { useRef, useState } from "react";
import type { Editor } from "./useEditor";
import { Icon } from "./Icon";
import warm from "../../examples/briefs/golden-hour.json";
import cool from "../../examples/briefs/blue-hour.json";

export function Library({ editor: e }: { editor: Editor }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState(warm);
  const [mode, setMode] = useState<"list" | "new" | "copy">("list");
  function show(next: typeof mode) {
    setMode(next);
    setBrief(warm);
    setTitle(
      next === "new"
        ? warm.title
        : e.source.campaign.title.slice(0, 155) + " copy",
    );
    if (next === "list") void e.refresh();
    modal.current?.showModal();
  }
  async function finish(action: Promise<boolean>) {
    if (await action) modal.current?.close();
  }
  return (
    <>
      <button className="projects" onClick={() => show("list")}>
        Projects <Icon name="down" size={13} />
      </button>
      <dialog
        ref={modal}
        className="library"
        aria-label="Campaign library"
        onCancel={(event) => {
          if (e.busy) event.preventDefault();
        }}
      >
        <h2>
          {mode === "list"
            ? "Projects"
            : mode === "new"
              ? "New campaign"
              : "Duplicate campaign"}
          <button
            aria-label="Close projects"
            disabled={e.busy}
            onClick={() => modal.current?.close()}
          >
            <Icon name="close" />
          </button>
        </h2>
        {mode === "list" ? (
          <>
            <div className="projectList">
              <button
                disabled={e.busy}
                onClick={() => finish(e.open("reference"))}
              >
                AUREL · Golden Hour <small>Reference</small>
              </button>
              {e.projects.map((project) => (
                <button
                  key={project.id}
                  disabled={e.busy}
                  onClick={() => finish(e.open(project.id))}
                >
                  {project.title}
                  <small>
                    {project.revision
                      ? "Rev " + project.revision
                      : "Unavailable"}
                  </small>
                </button>
              ))}
            </div>
            <div className="actions">
              <button disabled={e.busy} onClick={() => show("copy")}>
                Duplicate current
              </button>
              <button
                className="primary"
                disabled={e.busy}
                onClick={() => show("new")}
              >
                New campaign
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void finish(
                mode === "copy" ? e.duplicate(title) : e.create(title, brief),
              );
            }}
          >
            {mode === "new" && (
              <label>
                Template variant
                <select
                  value={brief.id}
                  onChange={(ev) => {
                    const next = ev.target.value === cool.id ? cool : warm;
                    if (title === brief.title) setTitle(next.title);
                    setBrief(next);
                  }}
                >
                  <option value={warm.id}>Golden Hour · Faceted amber</option>
                  <option value={cool.id}>Blue Hour · Round glass</option>
                </select>
              </label>
            )}
            <label>
              Campaign title
              <input
                aria-label="Campaign title"
                required
                maxLength={160}
                value={title}
                onChange={(ev) => setTitle(ev.target.value)}
              />
            </label>
            <p>
              {mode === "new"
                ? "Fragrance window · 12 seconds · 30 fps"
                : "Keep the original and save your current artwork as revision 1."}
            </p>
            <div className="actions">
              <button
                type="button"
                onClick={() => show("list")}
                disabled={e.busy}
              >
                Back
              </button>
              <button className="primary" disabled={e.busy || !title.trim()}>
                {mode === "copy" ? "Make copy" : "Create campaign"}
              </button>
            </div>
          </form>
        )}
        {e.error && <p role="alert">{e.error}</p>}
      </dialog>
      <div className="editActions">
        {e.readonly ? (
          <button
            className="primary"
            disabled={e.busy}
            onClick={() => show("copy")}
          >
            Edit a copy
          </button>
        ) : (
          <>
            <small className="saveState">
              {e.busy ? "Working…" : e.dirty ? "Unsaved" : "Saved"}
            </small>
            <button
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              disabled={e.busy || !e.canUndo}
              onClick={e.undo}
            >
              <Icon name="reset" />
            </button>
            <button
              aria-label="Redo"
              title="Redo (Ctrl+Y)"
              disabled={e.busy || !e.canRedo}
              onClick={e.redo}
            >
              <Icon name="reset" />
            </button>
            <button
              className="primary"
              disabled={e.busy || !e.dirty}
              onClick={e.save}
            >
              Save
            </button>
          </>
        )}
      </div>
      {e.error && (
        <div className="notice" role="alert">
          {e.error}
          {!e.readonly && (
            <>
              <button
                disabled={e.busy}
                onClick={() => e.open(e.source.campaign.id)}
              >
                Reopen
              </button>
              <button disabled={e.busy} onClick={() => show("copy")}>
                Save copy
              </button>
            </>
          )}
          <button aria-label="Dismiss error" onClick={() => e.report("")}>
            <Icon name="close" />
          </button>
        </div>
      )}
    </>
  );
}
