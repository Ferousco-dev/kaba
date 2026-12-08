import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
  // Share previews need the site's full address for their image. Locally that's
  // localhost; a build uses VITE_SITE_URL from .env and stops if it's missing,
  // so a live site never ships previews that point at someone's laptop.
  const site = loadEnv(mode, process.cwd(), "VITE_").VITE_SITE_URL;
  if (command === "build" && (!site || site.includes("localhost"))) {
    throw new Error("Set VITE_SITE_URL in .env to the live address (https://kaba.appmd.dev) before building.");
  }
  process.env.VITE_SITE_URL = command === "build" ? site : "http://localhost:5173";

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      // changeOrigin: Wrangler rewrites an Origin that matches the Host to the live domain.
      proxy: { "/api": { target: "http://localhost:8787", changeOrigin: true } },
    },
    build: { outDir: "dist", assetsDir: "assets", sourcemap: false },
  };
});
