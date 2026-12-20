import { drawWall } from "../studio/wall";
import { sheet } from "../render/paint";
import type { Lighting } from "../core/schema";
type Proof = {
  title: string;
  revision: number;
  fps: number;
  layout: Lighting["layout"];
  mode: Lighting["mode"];
  wide: boolean;
  frames: { frame: number; png: string; rgb: number[] }[];
};
async function approval({
  title,
  revision,
  fps,
  layout,
  mode,
  wide,
  frames,
}: Proof) {
  const w = wide ? 384 : 243,
    h = wide ? 216 : 432,
    pad = 70;
  const stride = w + 2 * pad;
  const c = sheet(frames.length * stride, h + 2 * pad + 116);
  c.fillStyle = "#212128";
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.font = "bold 22px Segoe UI";
  c.fillStyle = "#fcfaf5";
  c.fillText(title, 26, 37, c.canvas.width - 52);
  c.font = "16px Segoe UI";
  c.fillStyle = "#c9b6f6";
  c.fillText(
    "REV " +
      revision +
      "    /    " +
      mode.toUpperCase() +
      "    /    SIMULATED WALL",
    26,
    64,
    c.canvas.width - 52,
  );
  c.fillStyle = "#303035";
  c.fillRect(0, 84, c.canvas.width, h + 2 * pad - 8);
  for (const [i, { frame, png, rgb }] of frames.entries()) {
    const x = i * stride + pad,
      y = 80 + pad;
    const halo = sheet(wide ? 250 : 180, wide ? 180 : 250);
    drawWall(halo, Uint8Array.from(rgb), layout, false, wide);
    const margin = Math.min(w, h) / 2;
    c.save();
    c.beginPath();
    c.rect(x - pad, 84, stride, h + 2 * pad - 8);
    c.clip();
    c.globalCompositeOperation = "screen";
    c.filter = "blur(5px)";
    c.drawImage(
      halo.canvas,
      x - margin,
      y - margin,
      w + 2 * margin,
      h + 2 * margin,
    );
    c.restore();
    const img = new Image();
    img.src = "data:image/png;base64," + png;
    await img.decode();
    c.fillStyle = "#0b0b0e";
    c.fillRect(x - 4, y - 4, w + 8, h + 8);
    c.imageSmoothingQuality = "high";
    c.drawImage(img, x, y, w, h);
    c.fillStyle = "#fcfaf5";
    c.textAlign = "center";
    c.fillText(
      "Frame " + frame + "    /    " + (frame / fps).toFixed(3) + " s",
      x + w / 2,
      c.canvas.height - 14,
    );
  }
  return c.canvas.toDataURL().split(",")[1];
}
declare global {
  interface Window {
    approval: typeof approval;
  }
}
window.approval = approval;
