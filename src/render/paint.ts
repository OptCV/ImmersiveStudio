export type Pen = CanvasRenderingContext2D;
export type Paint = string | CanvasGradient;
export function stops(
  gradient: CanvasGradient,
  colors: (string | [number, string])[],
) {
  colors.forEach((c, i) =>
    typeof c === "string"
      ? gradient.addColorStop(i / (colors.length - 1), c)
      : gradient.addColorStop(...c),
  );
  return gradient;
}
export function path(
  c: Pen,
  d: string | Path2D,
  fill?: Paint,
  stroke?: Paint,
  lineWidth = 1,
) {
  const p = typeof d === "string" ? new Path2D(d) : d;
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lineWidth;
    c.stroke(p);
  }
  return p;
}
export function glow(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  c.fillStyle = stops(c.createRadialGradient(0, 0, 0, 0, 0, 1), [
    color,
    [0.52, color.slice(0, 7) + "36"],
    color.slice(0, 7) + "00",
  ]);
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
export function shade(hex: string, power: number) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * power))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function sheet(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d", { willReadFrequently: true })!;
}
