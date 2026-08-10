import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    emptyOutDir: true,
    minify: false,
    outDir: fileURLToPath(new URL("./dist", import.meta.url)),
    rollupOptions: {
      external: ["electron", "vite"],
      input: fileURLToPath(new URL("./src/main.ts", import.meta.url)),
      output: {
        codeSplitting: false,
        entryFileNames: "main.js",
        format: "es",
      },
    },
    sourcemap: true,
    ssr: true,
    target: "node22",
  },
  resolve: {
    alias: {
      "@kcsl/server": fileURLToPath(
        new URL("../server/src/index.ts", import.meta.url),
      ),
      "@kcsl/shared": fileURLToPath(new URL("../shared/src", import.meta.url)),
    },
  },
  ssr: {
    noExternal: true,
  },
});
