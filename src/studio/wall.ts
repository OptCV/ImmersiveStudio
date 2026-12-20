import { zones } from "../lighting/cinematic";
import type { Lighting } from "../core/schema";

// Half a display width of padding on every side. The monitor occludes the center.
export function drawWall(
  c: CanvasRenderingContext2D,
  rgb: Uint8Array,
  layout: Lighting["layout"],
  diagnostic: boolean,
  wide = false,
) {
  const w = wide ? 480 : 270,
    h = wide ? 270 : 480,
    p = 135;
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.save();
  c.scale(c.canvas.width / (w + 2 * p), c.canvas.height / (h + 2 * p));
  c.translate(p, p);
  c.globalCompositeOperation = diagnostic ? "source-over" : "lighter";
  zones(layout).forEach(({ edge, t }, i) => {
    const [r, g, b] = rgb.subarray(i * 3, i * 3 + 3);
    const d = diagnostic ? 10 : 0;
    const x =
      edge === "top"
        ? w * t
        : edge === "bottom"
          ? w * (1 - t)
          : edge === "right"
            ? w + d
            : -d;
    const y =
      edge === "right"
        ? h * t
        : edge === "left"
          ? h * (1 - t)
          : edge === "bottom"
            ? h + d
            : -d;
    if (diagnostic) {
      c.fillStyle = "rgb(" + [r, g, b] + ")";
      c.strokeStyle = "#b8bbc380";
      c.beginPath();
      c.arc(x, y, 4, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    } else if (r + g + b) {
      const radius = 134;
      const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
      for (const [f, alpha] of [
        [0, 0.24],
        [0.23, 0.11],
        [0.6, 0.027],
        [1, 0],
      ])
        gradient.addColorStop(f, "rgba(" + [r, g, b, alpha] + ")");
      c.fillStyle = gradient;
      c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  });
  c.restore();
}
