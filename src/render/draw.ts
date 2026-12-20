import type { Operation } from "../core/evaluate";
import type { Campaign, Element } from "../core/schema";
import { glow, sheet, stops, type Pen } from "./paint";
import { bottle } from "./bottle";
import { stage } from "./stage";
import type { ModelPass } from "./models";

const W = 560,
  H = 920;
function geometry(
  c: Pen,
  el: Element,
  { width, height }: Campaign["canvas"],
  w: number,
  h: number,
) {
  const [x, y] = el.position;
  c.translate(x * width, y * height);
  c.rotate((el.rotation * Math.PI) / 180);
  const fit = el.kind === "asset" && el.fit === "cover" ? Math.max : Math.min;
  const scale =
    el.scale * fit((el.box[0] * width) / w, (el.box[1] * height) / h);
  c.scale(scale, scale);
  c.translate(-el.anchor[0] * w, -el.anchor[1] * h);
  return scale;
}
function reflection(
  c: Pen,
  mask: HTMLCanvasElement | undefined,
  progress: number,
  color: string,
  vertical = 0,
) {
  c.save();
  c.translate(23 + progress * 505, 553 + vertical);
  c.rotate(0.156);
  c.fillStyle = stops(c.createLinearGradient(-126, 0, 98, 0), [
    color + "00",
    color + "55",
    "#fff0b89c",
    "#ffffffe8",
    color + "58",
    color + "00",
  ]);
  c.fillRect(-126, -690, 224, 1220);
  c.fillStyle = "#ffffee";
  c.fillRect(3, -680, 5, 1200);
  glow(c, 4, -70, 93, 215, "#fffbd6ff");
  c.restore();
  if (!mask) return;
  c.globalCompositeOperation = "destination-in";
  c.drawImage(mask, 0, 0, W, H);
  c.globalCompositeOperation = "source-over";
}
function trail(c: Pen, end: number, progress: number, color: string) {
  c.save();
  c.translate(485, 491);
  const dx = 65 + (end - 550) * progress;
  c.scale(dx / 340, 1);
  glow(c, 333, 14, 205, 178, color + "c0");
  for (let i = 0; i < 14; i++) {
    const h = (i - 7) * 6;
    c.beginPath();
    c.moveTo(-44, 91 + h * 0.3);
    c.bezierCurveTo(85, 82 + h, 166, -12 - h * 0.26, 350, 10 + h);
    c.strokeStyle = stops(c.createLinearGradient(-44, 0, 340, 0), [
      color + "00",
      color + "8c",
      "#fff2bb",
      color,
    ]);
    c.lineWidth = i === 7 ? 7 : i % 2 ? 1 : 0.5;
    c.shadowColor = color;
    c.shadowBlur = i === 7 ? 18 : 3;
    c.stroke();
  }
  c.shadowBlur = 0;
  glow(c, 337, 11, 79, 35, "#fff9d9ff");
  c.restore();
}
function text(
  c: Pen,
  el: Extract<Element, { kind: "text" }>,
  color: string,
  canvas: Campaign["canvas"],
) {
  const { width, height } = canvas;
  const size = el.fontSize * height;
  const wordmark = el.id === "wordmark",
    small = el.id === "cta";
  const spacing = size * (wordmark ? 0.29 : small ? 0.12 : 0.018);
  c.font = small ? size + "px Arial" : "400 " + size + "px Newsreader";
  c.letterSpacing = spacing + "px";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = color;
  const available = Math.min(0.84, el.box[0]) * width;
  const measured = c.measureText(el.content).width;
  const w = Math.min(available, measured);
  c.translate(el.position[0] * width, el.position[1] * height);
  c.rotate((el.rotation * Math.PI) / 180);
  c.scale(el.scale, el.scale);
  c.fillText(
    el.content,
    (0.5 - el.anchor[0]) * w + spacing / 2,
    (0.5 - el.anchor[1]) * size + (small ? 0 : size * 0.085),
    available,
  );
  return (
    measured * el.scale > available ||
    el.position[0] * width - el.anchor[0] * w * el.scale < 0.07 * width ||
    el.position[0] * width + (1 - el.anchor[0]) * w * el.scale > 0.93 * width ||
    el.position[1] - el.anchor[1] * el.fontSize * el.scale < 0.05 ||
    el.position[1] + (1 - el.anchor[1]) * el.fontSize * el.scale > 0.95
  );
}

// Per-renderer caches are limited to the current palette, stage and two silhouettes.
export function createRenderer() {
  const cache = new Map<string, HTMLCanvasElement>();
  let key = "";
  const shiny = sheet(W, H);
  let contact: Pen | undefined;
  let shifted: Pen | undefined;
  return function draw(
    c: Pen,
    campaign: Campaign,
    operations: Operation[],
    images: ReadonlyMap<string, HTMLCanvasElement> = new Map(),
    pass?: Pick<ModelPass, "frame">,
  ) {
    const { canvas, palette } = campaign;
    const next = JSON.stringify(palette);
    if (key !== next) {
      cache.clear();
      key = next;
    }
    function product(shape: string) {
      if (!cache.has(shape)) {
        const image = sheet(W, H);
        bottle(image, palette, shape === "round");
        cache.set(shape, image.canvas);
      }
      return cache.get(shape)!;
    }
    const warnings: string[] = [];
    function checkCrop(width: number, height: number) {
      const transform = c.getTransform();
      for (const x of [0, width])
        for (const y of [0, height]) {
          const pt = transform.transformPoint({ x, y });
          if (
            pt.x < 0 ||
            pt.x > c.canvas.width ||
            pt.y < 0 ||
            pt.y > c.canvas.height
          ) {
            warnings.push("Product extends beyond the canvas");
            return;
          }
        }
    }
    c.save();
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.scale(c.canvas.width / canvas.width, c.canvas.height / canvas.height);
    for (const {
      element: el,
      asset,
      opacity,
      progress,
      color,
      subject,
      particles,
      backdropShift,
      viewerGlint,
      vertical,
      model,
    } of operations) {
      if (opacity <= 0) continue;
      c.save();
      c.globalAlpha = opacity;
      const surface = model ? pass?.frame(model.id, model.yaw) : undefined;
      if (model && !surface) throw Error("3D product is not ready.");
      if (surface && el.kind === "asset") {
        geometry(c, el, canvas, surface.width, surface.height);
        checkCrop(surface.width, surface.height);
        c.drawImage(surface, 0, 0);
      } else if (asset && !asset.generator) {
        const image = images.get(asset.id);
        if (!image) warnings.push("Missing " + asset.usage + " image");
        else {
          geometry(c, el, canvas, image.width, image.height);
          if (el.role === "subject") checkCrop(image.width, image.height);
          c.drawImage(image, 0, 0);
        }
      } else if (asset?.generator === "stoneStage") {
        const wide = canvas.width > canvas.height;
        const w = wide ? 1920 : 1080,
          h = wide ? 1080 : 1920;
        const x = Math.ceil(w * asset.overscan),
          y = Math.ceil(h * asset.overscan);
        const id = "stage" + w + "," + x + "," + y;
        if (!cache.has(id)) {
          const bg = sheet(w + 2 * x, h + 2 * y);
          bg.translate(x, y);
          stage(bg, palette, wide);
          cache.set(id, bg.canvas);
        }
        geometry(c, el, canvas, w, h);
        const stageImage = cache.get(id)!;
        let shift = 0;
        if (backdropShift) {
          // Move only the cyclorama. The stone and its contact shadow stay fixed.
          // Limit travel to the unused margin after the authored transform.
          const inverse = c.getTransform().inverse();
          const corners = [0, c.canvas.width].flatMap((x) =>
            [0, c.canvas.height].map((y) => inverse.transformPoint({ x, y }).x),
          );
          const margin =
            backdropShift > 0
              ? Math.min(...corners) + x
              : w + x - Math.max(...corners);
          shift =
            Math.sign(backdropShift) *
            Math.min(Math.abs(backdropShift * w), Math.max(0, margin));
        }
        if (shift) {
          const cut = y + Math.round((1304 * h) / 1920);
          const width = stageImage.width,
            bottom = stageImage.height - cut;
          c.drawImage(stageImage, 0, 0, width, cut, -x + shift, -y, width, cut);
          c.drawImage(
            stageImage,
            0,
            cut,
            width,
            bottom,
            -x,
            cut - y,
            width,
            bottom,
          );
        } else c.drawImage(stageImage, -x, -y);
      } else if (asset?.generator === "perfumeBottle") {
        geometry(c, el, canvas, W, H);
        checkCrop(W, H);
        c.drawImage(product(asset.shape), 0, 0);
      } else if (particles) {
        geometry(c, el, canvas, canvas.width, canvas.height);
        for (const p of particles) {
          const x = p.x * canvas.width,
            y = p.y * canvas.height,
            r = (p.radius * canvas.height) / 1920;
          c.globalAlpha = p.alpha * opacity;
          glow(c, x, y, r * 3.8, r * 3.8, palette.light + "db");
          c.fillStyle = palette.type;
          c.beginPath();
          c.arc(x, y, r * 0.8, 0, Math.PI * 2);
          c.fill();
        }
      } else if (el.kind === "text" && color) {
        if (text(c, el, color, canvas))
          warnings.push(el.id + " exceeds safe margins");
      } else if (subject) {
        const mask =
          surface ??
          (subject.asset.generator
            ? product(subject.asset.shape)
            : images.get(subject.asset.id));
        if (!mask) {
          c.restore();
          continue;
        }
        geometry(c, subject.element, canvas, mask.width, mask.height);
        const subjectTransform =
          viewerGlint || model ? c.getTransform() : undefined;
        // Project the effect coordinates into the same fitted box as the active alpha.
        c.scale(mask.width / W, mask.height / H);
        if (el.kind === "shadow") {
          if (surface) {
            // Flatten the actual lower profile onto the plinth, including on turns.
            contact ??= sheet(W + 80, 96);
            contact.clearRect(0, 0, W + 80, 96);
            contact.save();
            contact.filter = "blur(6px)";
            contact.drawImage(
              mask,
              0,
              mask.height * 0.91,
              mask.width,
              mask.height * 0.09,
              40,
              33,
              W,
              26,
            );
            contact.filter = "none";
            contact.globalCompositeOperation = "source-in";
            contact.fillStyle = "#100711";
            contact.fillRect(0, 0, W + 80, 96);
            contact.restore();
            glow(c, 280, 915, 432, 54, "#100711bb");
            c.drawImage(contact.canvas, -40, 870);
          } else {
            glow(c, 280, 915, 489, 66, "#100711fb");
            glow(c, 286, 916, 377, 34, "#100711ff");
          }
        } else if (el.kind === "glint" && color) {
          shiny.clearRect(0, 0, W, H);
          reflection(
            shiny,
            subjectTransform ? undefined : mask,
            progress,
            color,
            vertical,
          );
          c.globalCompositeOperation = "screen";
          if (subjectTransform) {
            // Mask moving highlights at display resolution. Filtering an already
            // masked glint can leak a subpixel past the resampled silhouette.
            const { width, height } = c.canvas;
            if (
              !shifted ||
              shifted.canvas.width !== width ||
              shifted.canvas.height !== height
            )
              shifted = sheet(width, height);
            shifted.clearRect(0, 0, width, height);
            shifted.save();
            shifted.setTransform(c.getTransform());
            shifted.drawImage(shiny.canvas, 0, 0);
            shifted.setTransform(subjectTransform);
            shifted.globalCompositeOperation = "destination-in";
            shifted.drawImage(mask, 0, 0);
            shifted.restore();
            c.resetTransform();
            c.drawImage(shifted.canvas, 0, 0);
          } else c.drawImage(shiny.canvas, 0, 0);
        } else if (el.kind === "trail" && color) {
          c.globalCompositeOperation = "screen";
          // Rotate the attachment with the product, keeping the exit on the right.
          const matrix = c.getTransform();
          const start = matrix.transformPoint({ x: 485, y: 491 });
          const sx = Math.hypot(matrix.a, matrix.b),
            sy = Math.hypot(matrix.c, matrix.d);
          c.setTransform(sx, 0, 0, sy, start.x - 485 * sx, start.y - 491 * sy);
          trail(c, 485 + (c.canvas.width - start.x) / sx, progress, color);
        }
      }
      c.restore();
    }
    c.restore();
    return warnings;
  };
}
