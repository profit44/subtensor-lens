#!/usr/bin/env node
// Thin launcher so the package "bin" entry works without a build step.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

let tsxCli;
try {
  tsxCli = require.resolve("tsx/cli");
} catch {
  console.error("subtensor-lens CLI requires the 'tsx' dev dependency. Run: npm install");
  process.exit(1);
}

const result = spawnSync(process.execPath, [tsxCli, path.join(here, "cli.ts"), ...process.argv.slice(2)], {
  stdio: "inherit",
});
process.exit(result.status ?? 1);
