import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// dock2d is a static SPA. RDKit-JS WASM is served from /rdkit/.
export default defineConfig({
  plugins: [react()],
  base: "./",
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8765",
        changeOrigin: true,
      },
    },
  },
});
