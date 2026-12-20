import { handleShutdown } from "./shutdown";
import { createServer } from "vite";
import { host, origin, serveLocal } from "./api";

export async function start() {
  const api = serveLocal();
  try {
    const vite = await createServer({
      server: {
        host,
        port: 5173,
        strictPort: true,
        cors: false,
        fs: {
          deny: [
            ".env",
            ".env.*",
            "*.{crt,pem}",
            "**/.git/**",
            "**/workspace/**",
            "**/projects/**",
            "**/exports/**",
          ],
        },
        watch: {
          ignored: [
            "**/proofs/**",
            "**/test-results/**",
            "**/dist/**",
            "**/workspace/**",
            "**/projects/**",
          ],
        },
        headers: { "Permissions-Policy": "camera=(), microphone=()" },
        proxy: {
          "/api": {
            target: "http://" + host + ":" + api.port,
            changeOrigin: false,
          },
        },
      },
    });
    try {
      await vite.listen();
    } catch (error) {
      await vite.close();
      throw error;
    }
    console.log("Immersive Studio · " + origin);
    return async () => {
      await Promise.all([vite.close(), api.stop(true)]);
    };
  } catch (error) {
    await api.stop(true);
    throw error;
  }
}

if (import.meta.main) handleShutdown(await start());
