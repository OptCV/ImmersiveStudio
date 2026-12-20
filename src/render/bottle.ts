import { glow, path, shade, stops, type Pen } from "./paint";
import type { Campaign } from "../core/schema";

// Local coordinates 560 × 920. Reflections below describe the material.
// The moving reflection is a separate operation masked by this surface.
export function bottle(c: Pen, palette: Campaign["palette"], round: boolean) {
  const { glass: g, metal: m, type: ivory, light } = palette;
  const dark = shade(g, 0.23),
    deep = shade(g, 0.5),
    bright = shade(g, 1.55),
    pale = shade(m, 1.7);
  const vertical = (y: number, end: number, ...colors: string[]) =>
    stops(c.createLinearGradient(0, y, 0, end), colors);
  const metal = (x: number, w: number) =>
    stops(c.createLinearGradient(x, 0, x + w, 0), [
      shade(m, 0.45),
      [0.055, m],
      [0.14, pale],
      [0.24, shade(m, 1.15)],
      [0.43, m],
      [0.62, shade(m, 0.72)],
      [0.78, shade(m, 0.37)],
      [0.9, m],
      [0.96, pale],
      shade(m, 0.43),
    ]);
  const bar = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string | CanvasGradient,
    edge?: string,
  ) => {
    const p = new Path2D();
    p.roundRect(x, y, w, h, r);
    path(c, p, fill, edge, 1.6);
  };
  const outline = round
    ? "M218 198H342V240C343 302 546 279 546 527V716Q546 908 369 917H191Q14 908 14 716V527C14 279 217 302 218 240Z"
    : "M208 196H352V240L510 300L558 357V838L497 917H63L2 838V357L50 300L208 240Z";
  const silhouette = path(
    c,
    outline,
    vertical(197, 920, dark, g, light, deep, dark, bright, deep, dark),
    m,
    3,
  );
  c.save();
  c.clip(silhouette);
  c.fillStyle = stops(c.createLinearGradient(0, 0, 560, 0), [
    dark,
    m + "90",
    g + "70",
    deep + "80",
    dark + "cc",
    light + "99",
    dark,
  ]);
  c.fillRect(0, 195, 560, 730);
  glow(c, 196, 645, 400, 500, bright + "ee");
  const chamber = round
    ? "M46 532 Q46 340 280 331 Q514 340 514 532V713Q514 852 380 858H180Q46 852 46 713Z"
    : "M72 363L116 332H444L488 363V780L436 847H124L72 780Z";
  path(
    c,
    chamber,
    vertical(328, 862, dark, deep, g, deep, dark, deep, bright, light),
    light,
    3,
  );
  c.save();
  c.clip(new Path2D(chamber));
  glow(c, 170, 749, 326, 302, bright + "ec");
  glow(c, 361, 820, 221, 60, light + "ce");
  path(
    c,
    "M25 394 Q274 411 535 394V345H25Z",
    vertical(345, 403, light + "70", deep + "be", dark + "bf"),
    light,
    2,
  );
  path(c, "M50 411 Q250 388 520 411", undefined, bright + "b5", 4);
  c.restore();
  for (const side of [0, 1]) {
    c.save();
    if (side) {
      c.translate(560, 0);
      c.scale(-1, 1);
    }
    if (round) {
      path(
        c,
        "M77 365 Q4 433 28 742 Q32 827 88 862 Q34 800 53 557 Q46 443 77 365",
        side ? m : ivory + "dd",
      );
      path(c, "M42 490 Q61 353 232 294 Q85 307 42 490", ivory + "99");
    } else {
      path(
        c,
        "M3 359L47 380L67 814L3 837Z",
        vertical(350, 843, light, dark, g, bright, light),
      );
      path(c, "M50 301L96 323L47 380L3 359Z", side ? deep : ivory + "d8", m);
      path(
        c,
        "M50 301L208 240L253 315L96 323Z",
        vertical(252, 331, deep, light, g),
        m,
      );
      path(c, "M10 368L33 389L38 777L10 817Z", dark + "c0");
      path(
        c,
        "M45 382L61 363L68 789L49 810Z",
        side ? light + "88" : ivory + "ce",
      );
      path(
        c,
        "M4 837L67 810L124 846L64 915Z",
        vertical(810, 915, dark, g, ivory, dark),
        m,
      );
      path(
        c,
        "M66 915L125 848L280 866L280 915Z",
        vertical(846, 917, bright, deep, dark, m, dark),
      );
      path(
        c,
        "M87 344L112 326L105 746L86 783Z",
        side ? dark + "82" : ivory + "40",
      );
      path(
        c,
        "M4 361L47 381L98 323L280 316M47 381L68 810L120 848L280 863M64 914L68 810",
        undefined,
        pale + "af",
        2,
      );
    }
    c.restore();
  }
  path(c, "M92 875Q280 906 468 875Q268 890 92 875", ivory + "cc");
  path(c, "M133 891L411 890L473 904L84 904Z", dark + "c2");
  path(
    c,
    "M110 309 Q210 280 236 243L324 243Q340 276 450 309Z",
    vertical(252, 315, dark, g, deep),
    m + "80",
    2,
  );
  path(c, "M67 300L211 241L158 278L88 306Z", ivory + "a6");
  c.restore();
  path(c, silhouette, undefined, pale + "88", 2);
  // Fluted brass stopper and collar.
  bar(201, 125, 158, 123, 10, metal(201, 158), m);
  bar(192, 218, 176, 26, 6, metal(192, 176), pale);
  bar(195, 207, 170, 11, 3, dark);
  bar(184, 145, 192, 42, 7, vertical(145, 187, dark, shade(m, 0.5), dark));
  bar(165, 3, 230, 150, 15, metal(165, 230), pale);
  for (let i = 170; i < 393; i += 5) {
    c.fillStyle = "#17090559";
    c.fillRect(i, 18, 1.7, 118);
    c.fillStyle = "#ffffdf52";
    c.fillRect(i + 2, 18, 1, 118);
  }
  bar(165, 8, 230, 9, 3, metal(165, 230), m);
  bar(165, 137, 230, 10, 2, metal(165, 230), m);
  bar(202, 166, 156, 3, 1, m);
  // Physical foil label stays attached when overlays are hidden.
  bar(
    112,
    464,
    336,
    231,
    4,
    round
      ? vertical(464, 699, shade(g, 0.4), shade(g, 0.17), shade(g, 0.32))
      : vertical(464, 699, "#311c1b", "#170f13", "#281617"),
    m,
  );
  bar(119, 471, 322, 217, 1, "#160f1300", shade(m, 0.76));
  c.save();
  c.translate(280, 519);
  for (let i = 0; i < 32; i++) {
    c.rotate(Math.PI / 16);
    c.fillStyle = m;
    c.fillRect(-1, 8, 2, i % 4 === 0 ? 21 : i % 2 ? 9 : 14);
  }
  c.restore();
  c.textAlign = "center";
  c.fillStyle = ivory;
  c.font = "500 61px Newsreader";
  c.letterSpacing = "10px";
  c.fillText("AUREL", 285, 615);
  c.fillStyle = m;
  c.font = "16px Arial";
  c.letterSpacing = "4px";
  c.fillText("EAU DE PARFUM", 282, 657);
}
