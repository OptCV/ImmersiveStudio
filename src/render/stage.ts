import { glow, path, shade, stops, type Pen } from "./paint";
import type { Campaign } from "../core/schema";

// A painted cyclorama and a veined, curved stone dais in 1080 × 1920 space.
export function stage(
  c: Pen,
  { back, light, glass }: Campaign["palette"],
  wide = false,
) {
  const cool = parseInt(glass.slice(5), 16) > parseInt(glass.slice(1, 3), 16);
  if (wide) {
    c.scale(1080 / 1920, 1080 / 1920);
    c.translate((0.67 * 1920 * 1920) / 1080 - 540, 0);
  }
  const fill = (y: number, h: number, ...colors: string[]) => {
    c.fillStyle = stops(c.createLinearGradient(0, y, 0, y + h), colors);
    c.fillRect(-6500, y, 13000, h);
  };
  fill(
    -1920,
    5760,
    "#08070b",
    shade(back, 0.5),
    back,
    shade(back, 0.39),
    "#08070b",
  );
  glow(c, 494, 825, 1210, 975, shade(back, 2.32) + "e0");
  glow(c, 506, 1208, 850, 611, cool ? "#75b4f69c" : "#e384699c");
  glow(c, 197, 1118, 418, 506, light + "56");
  c.save();
  c.rotate(0.55);
  c.fillStyle = stops(c.createLinearGradient(390, 0, 1050, 0), [
    "#ffb09600",
    "#ffc1ad18",
    "#ffc1ad03",
    "#ffb09600",
  ]);
  c.fillRect(386, -2000, 680, 4200);
  c.restore();
  fill(1304, 2536, shade(back, 0.69), "#0d0911", "#08070c");
  glow(c, 541, 1304, 1072, 132, "#f4ac7d75");
  const top = wide
    ? "M-5200 1438C-5200 1212 6280 1212 6280 1438C6280 1643 -5200 1643 -5200 1438Z"
    : "M-390 1438C-387 1212 1467 1212 1470 1438C1467 1643 -387 1643 -390 1438Z";
  const face = wide
    ? "M-5200 1438C-5200 1643 6280 1643 6280 1438V3900H-5200Z"
    : "M-390 1438C-387 1643 1467 1643 1470 1438V3900H-390Z";
  // Low foreshortened lip keeps the copy on the dark face.
  c.save();
  c.translate(0, 1363);
  c.scale(1, 0.52);
  c.translate(0, -1363);
  path(
    c,
    face,
    stops(
      c.createLinearGradient(0, 1400, 0, 2440),
      cool
        ? ["#26394d", "#121c2e", "#0c121b", "#080a11"]
        : ["#3d2633", "#1e1422", "#100c15", "#0a080d"],
    ),
  );
  path(
    c,
    top,
    stops(
      c.createLinearGradient(0, 1273, 0, 1594),
      cool
        ? ["#6889b4", "#375578", "#202a3b", "#101826"]
        : ["#b77965", "#613748", "#382331", "#231725"],
    ),
    light + "70",
    3,
  );
  c.save();
  c.clip(new Path2D(top));
  glow(c, 222, 1343, 483, 198, light + "72");
  c.restore();
  let seed = 53;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  for (let i = 0; i < (wide ? 165 : 72); i++) {
    let x = wide ? random() * 4700 - 2650 : random() * 1900 - 510,
      y = random() * 1060 + 1370;
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 0; j < 40; j++) {
      x += random() * 20 - 3;
      y += random() * 27 - 18;
      c.lineTo(x, y);
    }
    c.strokeStyle = i % 3 ? "#0e091318" : "#ffe3b919";
    c.lineWidth = 1 + random() * 3;
    c.stroke();
  }
  path(
    c,
    wide
      ? "M-5200 1446C-5200 1651 6280 1651 6280 1446"
      : "M-390 1446C-387 1651 1467 1651 1470 1446",
    undefined,
    "#0d0714",
    10,
  );
  c.restore();
  for (let i = 0; i < (wide ? 39000 : 15500); i++) {
    c.fillStyle = i % 2 ? "#ffcba01a" : "#13091838";
    c.fillRect(
      wide ? random() * 4500 - 2400 : random() * 1380 - 150,
      1320 + random() * 870,
      random() * 4,
      random() * 2,
    );
  }
}
