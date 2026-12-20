import { spawn } from "node:child_process";
import { resolve } from "node:path";
const child = spawn(process.execPath, [".next/standalone/server.js"], {
  stdio: "inherit",
  env: {
    ...process.env,
    HOSTNAME: process.env.HOSTNAME === "localhost" ? "localhost" : "0.0.0.0",
    PORT: process.env.PORT || "3000",
    DEMO_DATA_DIR: process.env.DEMO_DATA_DIR || resolve(".data"),
  },
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
