import { useEffect, useRef, useState } from "react";
import {
  clamp,
  drag,
  logical,
  owner,
  reduceInput,
  tracePacket,
  type Gesture,
  type Visitor,
  type Variant,
  type Interaction,
} from "../core/interaction";
import trace from "../../examples/viewer-trace.json";
import { Icon } from "./Icon";

export function useViewer(initial: Variant, seek: (n: number) => void) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [active, toggle] = useState(false);
  const [state, show] = useState(() => owner("idle", initial));
  const current = useRef(state);
  const origin = useRef(0);
  const [playing, replay] = useState(false);
  const [now, tick] = useState(0);
  function publish(next: Interaction) {
    current.current = next;
    show(next);
    tick(next.tMs);
  }
  function reset(on = false) {
    replay(false);
    origin.current = performance.now();
    publish(owner(crypto.randomUUID(), initial));
    toggle(on);
  }
  function send(delta: Partial<Visitor>, gesture?: Gesture) {
    const i = current.current;
    const visitor = { ...i.visitor, ...delta };
    visitor.present = visitor.count > 0;
    const tMs = Math.max(performance.now() - origin.current, i.tMs + 0.001);
    publish(
      reduceInput(i, {
        session: i.session,
        seq: i.seq + 1,
        tMs,
        state: visitor,
        gesture,
      }),
    );
  }
  function start() {
    reset(true);
    send({ count: 1 });
  }
  function run() {
    reset(true);
    seek(120);
    replay(true);
  }
  useEffect(() => {
    reset();
  }, [initial]);
  useEffect(() => {
    if (!playing) return;
    const session = current.current.session;
    let index = 0,
      timer: number;
    function next() {
      if (current.current.session !== session) return;
      const elapsed = performance.now() - origin.current;
      while (index < trace.rows.length && trace.rows[index].tMs <= elapsed)
        publish(
          reduceInput(
            current.current,
            tracePacket(session, trace.rows[index++]),
          ),
        );
      if (index === trace.rows.length) {
        replay(false);
        return;
      }
      timer = window.setTimeout(
        next,
        Math.max(1, trace.rows[index].tMs - elapsed),
      );
    }
    next();
    return () => clearTimeout(timer);
  }, [playing]);
  useEffect(() => {
    if (!state.shimmer) return;
    const id = window.setInterval(() => {
      const t = performance.now() - origin.current;
      tick(t);
      if (t - state.lastRaise >= 600) clearInterval(id);
    }, 32);
    return () => clearInterval(id);
  }, [state.lastRaise, state.shimmer]);
  useEffect(() => {
    const c = canvas.current;
    if (!active || !c || playing) return;
    c.focus({ preventScroll: true });
    let down: { x: number; y: number; time: number; id: number } | undefined;
    const modified = (e: MouseEvent | KeyboardEvent) =>
      e.ctrlKey || e.altKey || e.metaKey || e.shiftKey;
    function point(e: PointerEvent) {
      const r = c!.getBoundingClientRect();
      return {
        x: clamp((e.clientX - r.left) / r.width),
        y: clamp((e.clientY - r.top) / r.height),
      };
    }
    let move = 0;
    function cancel() {
      down = undefined;
      cancelAnimationFrame(move);
    }
    function pointer(e: PointerEvent) {
      if (modified(e) || !e.isPrimary) {
        cancel();
        return;
      }
      const p = point(e);
      if (e.type === "pointerdown" && e.button === 0) {
        c!.focus({ preventScroll: true });
        c!.setPointerCapture(e.pointerId);
        down = { ...p, time: e.timeStamp, id: e.pointerId };
      }
      if (document.activeElement !== c || !document.hasFocus()) return;
      cancelAnimationFrame(move);
      if (e.type === "pointermove") {
        move = requestAnimationFrame(() => {
          if (
            current.current.visitor.present &&
            document.activeElement === c &&
            document.hasFocus()
          )
            send(p);
        });
        return;
      }
      let g: Gesture | undefined;
      if (e.type === "pointerup") {
        if (down?.id === e.pointerId)
          g = drag(p.x - down.x, p.y - down.y, e.timeStamp - down.time);
        cancel();
      }
      if (current.current.visitor.present) send(p, g);
    }
    function step(key: "x" | "y" | "proximity", sign: number) {
      const v = current.current.visitor;
      if (v.present)
        send({ [key]: clamp(Math.round((v[key] + sign * 0.05) * 100) / 100) });
    }
    function wheel(e: WheelEvent) {
      if (
        modified(e) ||
        document.activeElement !== c ||
        !document.hasFocus() ||
        !e.deltaY
      )
        return;
      e.preventDefault();
      step("proximity", -Math.sign(e.deltaY));
    }
    function key(e: KeyboardEvent) {
      if (modified(e) || !document.hasFocus() || document.activeElement !== c)
        return;
      const k = e.key.toLowerCase();
      const count = current.current.visitor.count;
      if (k === "a" || k === "d") step("x", k === "d" ? 1 : -1);
      else if (k === "w" || k === "s") step("y", k === "s" ? 1 : -1);
      else if (["+", "=", "-"].includes(k))
        step("proximity", k === "-" ? -1 : 1);
      else if (e.repeat) return;
      else if (k === "p") send({ count: count ? 0 : 1 });
      else if (k === "g") send({ count: count === 2 ? 1 : 2 });
      else if (k === "r") {
        cancel();
        reset(true);
      } else if (k === "q" || k === "e" || k === "h")
        send({}, k === "h" ? "raise" : k === "e" ? "swipeRight" : "swipeLeft");
      else return;
      e.preventDefault();
    }
    for (const name of ["pointerdown", "pointermove", "pointerup"] as const)
      c.addEventListener(name, pointer);
    c.addEventListener("pointercancel", cancel);
    c.addEventListener("blur", cancel);
    window.addEventListener("blur", cancel);
    c.addEventListener("wheel", wheel, { passive: false });
    c.addEventListener("keydown", key);
    return () => {
      cancel();
      for (const name of ["pointerdown", "pointermove", "pointerup"] as const)
        c.removeEventListener(name, pointer);
      c.removeEventListener("pointercancel", cancel);
      c.removeEventListener("blur", cancel);
      window.removeEventListener("blur", cancel);
      c.removeEventListener("wheel", wheel);
      c.removeEventListener("keydown", key);
    };
  }, [active, playing, initial]);
  const info = logical(state, Math.max(now, state.tMs));
  const single = state.visitor.count === 1;
  const reaction =
    active && single
      ? {
          y: state.visitor.y,
          near: state.state === "near",
          flare: info.flare
            ? Math.sin(Math.PI * clamp((now - state.lastRaise) / 600))
            : 0,
        }
      : undefined;
  return {
    active,
    canvas,
    state,
    info,
    playing,
    reset,
    start,
    send,
    run,
    reaction,
    visitor:
      active && single
        ? {
            present: true,
            x: state.visitor.x,
            proximity: state.visitor.proximity,
          }
        : undefined,
  };
}
export function Viewer({ input }: { input: ReturnType<typeof useViewer> }) {
  const { active, canvas, state, info, playing, reset, start, send, run } =
    input;
  const v = state.visitor;
  function press(delta: Partial<Visitor>, gesture?: Gesture) {
    send(delta, gesture);
    canvas.current?.focus({ preventScroll: true });
  }
  return (
    <section className="viewer">
      <div>
        <button
          aria-pressed={active}
          onClick={() => (active ? reset() : start())}
        >
          <Icon name="viewer" size={16} />
          Simulate viewer
        </button>
        {active && (
          <button onClick={() => reset()}>
            <Icon name="reset" size={13} />
            Reset viewer
          </button>
        )}
      </div>
      {active && (
        <>
          <output
            aria-label="Viewer state"
            data-seq={state.seq}
            data-swaps={info.swaps}
            data-yaw={info.yawDeg}
            data-variant={info.variant}
            data-mode={info.state}
          >
            {info.state} · {info.variant} · {info.yawDeg}° · {info.swaps}{" "}
            {info.swaps === 1 ? "swap" : "swaps"}
          </output>
          {(["x", "y", "proximity"] as const).map((k) => (
            <label key={k}>
              {k === "x" ? "Position" : k === "y" ? "Height" : "Proximity"}
              <input
                type="range"
                aria-label={
                  "Viewer " +
                  (k === "x" ? "position" : k === "y" ? "height" : "proximity")
                }
                min="0"
                max="1"
                step="0.01"
                disabled={playing || !v.present}
                value={v[k]}
                onChange={(e) => send({ [k]: e.currentTarget.valueAsNumber })}
              />
              <span>{Math.round(v[k] * 100)}%</span>
            </label>
          ))}
          <div>
            <button
              disabled={playing}
              onClick={() => press({ count: v.count ? 0 : 1 })}
            >
              {v.count ? "Leave" : "Enter"}
            </button>
            <button
              disabled={playing}
              aria-pressed={v.count === 2}
              onClick={() => press({ count: v.count === 2 ? 1 : 2 })}
            >
              Group
            </button>
            <button disabled={playing} onClick={run}>
              {playing ? "Replaying…" : "Replay 120"}
            </button>
          </div>
          <div>
            {(["swipeLeft", "raise", "swipeRight"] as const).map((g, j) => (
              <button
                key={g}
                disabled={playing || info.state !== "near"}
                onClick={() => press({}, g)}
              >
                {["← Swipe", "Raise", "Swipe →"][j]}
              </button>
            ))}
          </div>
          <p aria-label="Viewer event">
            {state.events[0] ?? "Focus artwork · WASD · wheel to approach"}
          </p>
        </>
      )}
    </section>
  );
}
