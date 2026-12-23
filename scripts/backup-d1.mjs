import { mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const backupDir = path.resolve("backups");
mkdirSync(backupDir, { recursive: true });

const now = new Date();
const pad = (n) => String(n).padStart(2, "0");
const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
const outputFile = path.join(backupDir, `rimbun-backup-${stamp}.sql`);

console.log(`Exporting remote D1 database "rimbun-db" to ${outputFile}...`);

const result = spawnSync(
  "npx",
  ["wrangler", "d1", "export", "rimbun-db", "--remote", `--output=${outputFile}`],
  {
    stdio: "inherit",
    shell: process.platform === "win32",
  },
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log("Backup complete.");
