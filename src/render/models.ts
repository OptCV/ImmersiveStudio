import { sheet } from "./paint";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

type Entry = { pivot: T.Group; aspect: number };
export type ModelPass = {
  frame: (key: string, yaw: number) => HTMLCanvasElement;
  dispose: () => void;
};
export async function createModelPass(
  files: Map<string, ArrayBuffer>,
  lost?: () => void,
): Promise<ModelPass> {
  const surface = sheet(1, 1);
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) throw Error("WebGL 2 unavailable. Use a supported browser for 3D.");
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.setClearColor(0, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1.002, -0.002, 0.01, 12);
  camera.position.set(0, 0, 3);
  const manager = new T.LoadingManager();
  manager.setURLModifier((url) => {
    if (url.startsWith("blob:")) return url;
    throw Error("External model resource blocked.");
  });
  const entries = new Map<string, Entry>();
  let target: T.WebGLRenderTarget | undefined;
  let disposed = false,
    previous = "";
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (lost) canvas.removeEventListener("webglcontextlost", lost);
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const value of Object.values(m))
          if (value instanceof T.Texture) {
            if (value.image instanceof ImageBitmap) value.image.close();
            value.dispose();
          }
        m.dispose();
      }
    });
    target?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    entries.clear();
  }
  function frame(key: string, yaw: number) {
    const entry = entries.get(key);
    if (!entry || disposed || gl!.isContextLost())
      throw Error("3D context unavailable. Reload and retry.");
    if (previous === key + ":" + yaw) return surface.canvas;
    for (const item of entries.values()) item.pivot.visible = item === entry;
    entry.pivot.rotation.y = T.MathUtils.degToRad(yaw);
    const h = Math.min(1024, Math.round(1600 / entry.aspect)),
      w = Math.round(h * entry.aspect);
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(w, h, false);
      surface.canvas.width = w;
      surface.canvas.height = h;
      camera.right = (0.502 * w) / h;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
    if (gl!.isContextLost() || gl!.getError() !== gl!.NO_ERROR)
      throw Error("WebGL draw failed. Check graphics support.");
    previous = key + ":" + yaw;
    surface.clearRect(0, 0, w, h);
    surface.drawImage(canvas, 0, 0);
    return surface.canvas;
  }
  try {
    if (lost) canvas.addEventListener("webglcontextlost", lost);
    const env = new RoomEnvironment(),
      pmrem = new T.PMREMGenerator(renderer);
    try {
      target = pmrem.fromScene(env, 0.04);
      scene.environment = target.texture;
      scene.environmentIntensity = 0.88;
    } finally {
      env.dispose();
      pmrem.dispose();
    }
    for (const [x, y, z, power] of [
      [-2, 3, 4, 2.6],
      [3, 1, 2, 1.4],
      [1, 2, -2, 3.8],
    ]) {
      const light = new T.DirectionalLight(0xffffff, power);
      light.position.set(x, y, z);
      scene.add(light);
    }
    for (const [id, data] of files) {
      const model = (await new GLTFLoader(manager).parseAsync(data, "")).scene;
      const pivot = new T.Group(),
        base = new T.Group();
      scene.add(pivot);
      pivot.add(base);
      base.add(model);
      const box = new T.Box3().setFromObject(model, true);
      const size = box.getSize(new T.Vector3()),
        center = box.getCenter(new T.Vector3());
      if (!(size.y > 0 && size.x > 0 && Number.isFinite(size.length())))
        throw Error("Empty or invalid model bounds.");
      base.position.set(-center.x, -box.min.y, -center.z);
      pivot.scale.setScalar(1 / size.y);
      // The projected box width is w*cos(theta)+d*sin(abs(theta)).
      const angle = Math.min(
        Math.atan2(size.z, size.x),
        T.MathUtils.degToRad(24),
      );
      const aspect =
        (size.x * Math.cos(angle) + size.z * Math.sin(angle)) / size.y;
      if (!(aspect >= 0.15 && aspect <= 4))
        throw Error("Product is outside the supported aspect range (0.15–4).");
      entries.set(id, { pivot, aspect });
      frame(id, 0);
    }
    return { frame, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
export async function renderStill(bytes: ArrayBuffer) {
  const pass = await createModelPass(new Map([["model", bytes]]));
  try {
    const canvas = pass.frame("model", 0);
    return await new Promise<File>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(new File([blob], "neutral.png", { type: "image/png" }))
            : reject(Error("Cannot generate fallback.")),
        "image/png",
      ),
    );
  } finally {
    pass.dispose();
  }
}
