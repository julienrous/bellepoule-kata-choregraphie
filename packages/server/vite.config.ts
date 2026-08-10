import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    emptyOutDir: true,
    minify: false,
    outDir: fileURLToPath(new URL("./dist", import.meta.url)),
    rollupOptions: {
      external: ["express", "vite", "ws"],
      input: fileURLToPath(new URL("./src/standalone.ts", import.meta.url)),
      output: {
        entryFileNames: "standalone.js",
        format: "es",
      },
    },
    sourcemap: true,
    ssr: true,
    target: "node22",
  },
  resolve: {
    alias: {
      "@kcsl/shared": fileURLToPath(new URL("../shared/src", import.meta.url)),
    },
  },
  ssr: { noExternal: ["@kcsl/shared"] },
});
