// The portable Windows runtime from packed tarballs (change runtime-portatil-y-skills-al-dia). The
// release check calls `buildWindowsRuntime` with its tarballs; `pnpm runtime:windows [--out <folder>]`
// packs the public packages itself (run `pnpm build` first), assembles the runtime, checks it and,
// on Windows, runs it. The archive's own logic lives in scripts/windows-runtime.mjs, which the
// release's Windows job runs with nothing installed.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  NODE,
  RUNTIME_ASSET,
  assembleRuntime,
  checkRuntimeZip,
  defaultCache,
  nodeArchive,
  runRuntime,
} from "../../../scripts/windows-runtime.mjs";
import { REPO_ROOT, TOOL_VERSION } from "./corpus.js";
import { type Tarball, output, pnpm, tarballName, workspacePackages } from "./workspace.js";

/**
 * Installs the command line from the tarballs into `scratch` as Windows would run it: one flat
 * `node_modules` of real files (pnpm's hoisted linker), optional packages chosen for win32/x64,
 * and no install script. Every Meltemi package comes from its tarball, never the registry.
 */
export function installForWindows(tarballs: readonly Tarball[], scratch: string): string {
  const overrides = Object.fromEntries(
    tarballs.map((t) => [t.name, `file:${t.file.replaceAll("\\", "/")}`]),
  );
  const cli = overrides["@meltemi/diagrams-cli"];
  if (!cli) throw new Error("No tarball of @meltemi/diagrams-cli.");
  writeFileSync(
    join(scratch, "package.json"),
    JSON.stringify(
      {
        name: "windows-runtime",
        private: true,
        dependencies: { "@meltemi/diagrams-cli": cli },
        pnpm: { overrides, supportedArchitectures: { os: ["win32"], cpu: ["x64"] } },
      },
      null,
      2,
    ),
  );
  const run = pnpm(
    ["install", "--prefer-offline", "--config.node-linker=hoisted", "--ignore-scripts"],
    scratch,
  );
  if (run.status !== 0) throw new Error(`pnpm install for Windows failed:\n${output(run)}`);
  return join(scratch, "node_modules");
}

/** Assembles `meltemi-diagrams-runtime-Windows.zip` into `out` and checks it against itself. */
export async function buildWindowsRuntime(options: {
  tarballs: readonly Tarball[];
  out: string;
  version?: string;
  epoch?: string | undefined;
}): Promise<{ zip: Buffer; lines: string[] }> {
  const version = options.version ?? TOOL_VERSION;
  const scratch = mkdtempSync(join(tmpdir(), "meltemi-windows-runtime-"));
  try {
    const modulesDir = installForWindows(options.tarballs, scratch);
    const archive = await nodeArchive({ cache: defaultCache(REPO_ROOT) });
    const { zip, runtime, entries } = assembleRuntime({
      modulesDir,
      archive,
      version,
      epoch: options.epoch ?? process.env.SOURCE_DATE_EPOCH,
    });
    checkRuntimeZip(zip, version);
    mkdirSync(options.out, { recursive: true });
    writeFileSync(join(options.out, RUNTIME_ASSET), zip);
    return {
      zip,
      lines: [
        `${RUNTIME_ASSET}: ${(zip.length / 1024 / 1024).toFixed(1)} MB, ${entries} files`,
        `Node ${runtime.nodeVersion}, command line ${runtime.cliVersion}, ${runtime.packages.length} packages`,
        runtime.source
          ? `source ${runtime.source.tag} (${runtime.source.sha})`
          : "no source: unstamped",
      ],
    };
  } finally {
    rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** Runs the runtime's `node.exe` through the main journey; on another system, says it did not. */
export async function runWindowsRuntime(zip: Buffer, version = TOOL_VERSION): Promise<string[]> {
  if (process.platform !== "win32") return ["not Windows: checked, not run"];
  const { entries, runtime } = checkRuntimeZip(zip, version);
  return runRuntime(entries, runtime);
}

/** Packs every public package into `folder`. */
function packAll(folder: string): Tarball[] {
  return workspacePackages()
    .filter(({ manifest }) => !manifest.private)
    .map(({ folder: source, manifest }) => {
      const run = pnpm(["pack", "--pack-destination", folder], source);
      if (run.status !== 0) throw new Error(`pnpm pack ${manifest.name} failed:\n${output(run)}`);
      const file = join(folder, tarballName(manifest));
      if (!existsSync(file)) throw new Error(`${manifest.name}: ${file} was not written`);
      return { name: manifest.name, file };
    });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { values } = parseArgs({ options: { out: { type: "string" } } });
  const scratch = mkdtempSync(join(tmpdir(), "meltemi-runtime-tarballs-"));
  const out = values.out ? resolve(values.out) : join(scratch, "out");
  let failed = "";
  const step = async (name: string, run: () => Promise<string[]> | string[]) => {
    if (failed) return;
    process.stdout.write(`${name}… `);
    try {
      const lines = await run();
      console.log("✓");
      for (const line of lines) console.log(`    ${line}`);
    } catch (error) {
      console.log("✗");
      for (const line of (error as Error).message.split("\n")) console.log(`    ${line}`);
      failed = name;
    }
  };
  let tarballs: Tarball[] = [];
  let zip: Buffer | undefined;
  try {
    await step("Pack every public package", () => {
      tarballs = packAll(join(scratch, "tarballs"));
      return [`${tarballs.length} tarballs`];
    });
    await step(`Assemble the portable Windows runtime with Node ${NODE.version}`, async () => {
      const built = await buildWindowsRuntime({ tarballs, out });
      zip = built.zip;
      return built.lines;
    });
    await step("Run the portable Windows runtime", () => runWindowsRuntime(zip!));
  } finally {
    rmSync(join(scratch, "tarballs"), { recursive: true, force: true });
    if (!values.out) rmSync(scratch, { recursive: true, force: true });
  }
  if (failed) {
    console.log(`\nThe Windows runtime failed: ${failed}.`);
    process.exitCode = 1;
  } else if (values.out) {
    console.log(`\n${join(out, RUNTIME_ASSET)} is ready (${readdirSync(out).length} files there).`);
  } else console.log("\nThe Windows runtime is ready; --out <folder> keeps it.");
}
