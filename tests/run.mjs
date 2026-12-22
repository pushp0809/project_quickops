// VS Code terminals on Windows can start in "c:\..." instead of "C:\...".
// Vitest then loads itself twice and finds no tests, so start it from the real path.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";

const { status } = spawnSync(
  process.execPath,
  ["node_modules/vitest/vitest.mjs", "run", ...process.argv.slice(2)],
  { cwd: realpathSync.native(process.cwd()), stdio: "inherit" },
);
process.exit(status ?? 1);
