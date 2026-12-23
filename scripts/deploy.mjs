import { spawnSync } from "node:child_process";

const isCi = process.argv.includes("--ci");

function run(command, args) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return result.status === 0;
}

function main() {
  console.log(`Rimbun deploy started (${isCi ? "CI" : "local"} mode)`);

  // Normal upgrade path: apply D1 migrations before deploying Worker code.
  const migratedFirst = run("npx", [
    "wrangler",
    "d1",
    "migrations",
    "apply",
    "DB",
    "--remote",
  ]);

  if (migratedFirst) {
    const deployed = run("npx", ["wrangler", "deploy"]);
    if (!deployed) process.exit(1);
    console.log("\nDeploy complete (upgrade path).");
    return;
  }

  // Fresh-install fallback: deploy first to trigger auto-provisioning of bindings,
  // then apply D1 migrations.
  console.warn(
    "\nInitial D1 migration failed (likely fresh install). Attempting deploy first to provision bindings...",
  );
  const deployed = run("npx", ["wrangler", "deploy"]);
  if (!deployed) process.exit(1);

  const migratedAfter = run("npx", [
    "wrangler",
    "d1",
    "migrations",
    "apply",
    "DB",
    "--remote",
  ]);
  if (!migratedAfter) {
    console.error("\nD1 migration failed even after deploy.");
    process.exit(1);
  }

  console.log("\nDeploy complete (fresh-install fallback path).");
}

main();
