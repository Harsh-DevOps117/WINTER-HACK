import { build } from "esbuild";
import { mkdir, cp, rm } from "node:fs/promises";
await mkdir("dist/worker", { recursive: true });
await build({
  entryPoints: ["worker/monitor.ts", "worker/notify.ts"],
  outdir: "dist/worker",
  bundle: true,
  external: ["railkit"],
  platform: "node",
  target: "node22",
  format: "cjs",
  minify: true,
  sourcemap: false,
});
for (const name of ["monitor", "notify"]) {
  const directory = `dist/lambda/${name}`;
  await rm(directory, { recursive: true, force: true });
  await mkdir(`${directory}/node_modules`, { recursive: true });
  await cp(`dist/worker/${name}.js`, `${directory}/${name}.js`);
  // Ship the official ESM package unchanged so its runtime support is preserved.
  await cp("node_modules/railkit", `${directory}/node_modules/railkit`, {
    recursive: true,
  });
}
console.log(
  "Built monitoring and notification Lambda bundles with the official RailKit SDK.",
);
