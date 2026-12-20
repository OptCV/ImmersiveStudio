import { useEffect, useState } from "react";
import { normalize, playbackFrame } from "../core/time";
import type { Campaign } from "../core/schema";
export function useTransport(campaign: Campaign) {
  const [frame, setFrame] = useState(campaign.markers.glintExit);
  const [playing, play] = useState(false);
  const [loop, repeat] = useState(campaign.loop);
  function seek(n: number) {
    play(false);
    setFrame(normalize(n, { ...campaign, loop }));
  }
  function toggle() {
    if (!playing && !loop && frame === campaign.frameCount - 1) setFrame(0);
    play(!playing);
  }
  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const initial = frame;
    let id = requestAnimationFrame(tick);
    function tick(now: number) {
      const next = playbackFrame(initial, start, Math.max(start, now), {
        ...campaign,
        loop,
      });
      setFrame(next);
      if (!loop && next === campaign.frameCount - 1) play(false);
      else id = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(id);
  }, [playing, loop, campaign.fps, campaign.frameCount]);
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      const el = event.target;
      if (
        el instanceof HTMLElement &&
        (el.isContentEditable || el.matches("input,textarea,select"))
      )
        return;
      if (event.code === "Space") {
        if (el instanceof HTMLButtonElement) return;
        if (!event.repeat) toggle();
      } else if (event.key === "Home") seek(0);
      else if (!playing && event.key === "ArrowLeft") seek(frame - 1);
      else if (!playing && event.key === "ArrowRight") seek(frame + 1);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return { frame, playing, loop, repeat, seek, toggle };
}
export type Transport = ReturnType<typeof useTransport>;
