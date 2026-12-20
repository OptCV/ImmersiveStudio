import { validateProject } from "../core/project";
import { evaluate } from "../core/evaluate";
import type { Source } from "../core/source";
import { createRenderer } from "../render/draw";
import { sheet } from "../render/paint";

async function setup({
  doc,
  fonts,
  images,
}: {
  doc: Source;
  fonts: string[];
  images: [string, string][];
}) {
  for (const [i, font] of fonts.entries()) {
    const face = new FontFace(
      "Newsreader",
      "url(data:font/woff2;base64," + font + ")",
      { weight: String(400 + 100 * i) },
    );
    document.fonts.add(await face.load());
  }
  await document.fonts.ready;
  const assets = new Map<string, HTMLCanvasElement>();
  for (const [key, data] of images) {
    const blob = await (await fetch("data:image/png;base64," + data)).blob();
    const image = await createImageBitmap(blob);
    const c = sheet(image.width, image.height);
    c.drawImage(image, 0, 0);
    image.close();
    assets.set(key, c.canvas);
  }
  const project = validateProject(doc.campaign, doc.scene, doc.lighting);
  const { width, height } = doc.campaign.canvas;
  const c = sheet(width, height),
    draw = createRenderer();
  window.capture = (index: number) => {
    const warnings = draw(
      c,
      doc.campaign,
      evaluate(project, index).operations,
      assets,
    );
    return { png: c.canvas.toDataURL().split(",")[1], warnings };
  };
}
declare global {
  interface Window {
    setup: typeof setup;
    capture: (index: number) => { png: string; warnings: string[] };
  }
}
window.setup = setup;
