import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // spessasynth's AudioWorklet needs to be served as a top-level module.
  // The big .sf2 lives in public/ and is fetched at runtime.
  build: {
    target: "es2020",
    chunkSizeWarningLimit: 2000,
  },
});
