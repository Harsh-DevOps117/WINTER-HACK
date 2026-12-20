import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
await mkdir("dist/worker", { recursive: true });
await build({
  entryPoints: ["worker/monitor.ts", "worker/notify.ts"],
  outdir: "dist/worker",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  minify: true,
  sourcemap: false,
});
console.log("Built monitoring and notification Lambda bundles.");
