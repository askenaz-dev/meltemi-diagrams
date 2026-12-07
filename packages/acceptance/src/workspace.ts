// What the release check and the Windows runtime share: pnpm, the workspace's packages and their
// tarball names.
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { REPO_ROOT } from "./corpus.js";

export interface Manifest {
  name: string;
  version: string;
  private?: boolean;
  bin?: Record<string, string>;
  exports?: unknown;
  types?: string;
  dependencies?: Record<string, string>;
}

/** A packed public package: its name and its tarball. */
export interface Tarball {
  readonly name: string;
  readonly file: string;
}

/** Runs pnpm: the one running this script when there is one, else the one on the path. */
export function pnpm(args: readonly string[], cwd: string): SpawnSyncReturns<string> {
  const execPath = process.env.npm_execpath;
  const options = {
    cwd,
    encoding: "utf8" as const,
    maxBuffer: 256 * 1024 * 1024,
    // Messages in English, whatever the machine's language.
    env: { ...process.env, MELTEMI_LANG: "en" },
  };
  return execPath && /pnpm/i.test(execPath)
    ? spawnSync(process.execPath, [execPath, ...args], options)
    : spawnSync("pnpm", args, { ...options, shell: process.platform === "win32" });
}

/** The last lines of a command's output, for a failure message. */
export const output = (run: SpawnSyncReturns<string>) =>
  `${run.stdout ?? ""}${run.stderr ?? ""}`.trim().split("\n").slice(-12).join("\n");

const manifestOf = (folder: string) =>
  JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as Manifest;

/** The packages of the workspace, by folder name. */
export function workspacePackages(): { folder: string; manifest: Manifest }[] {
  return readdirSync(join(REPO_ROOT, "packages"), { withFileTypes: true })
    .filter(
      (e) => e.isDirectory() && existsSync(join(REPO_ROOT, "packages", e.name, "package.json")),
    )
    .map((e) => {
      const folder = join(REPO_ROOT, "packages", e.name);
      return { folder, manifest: manifestOf(folder) };
    });
}

/** The file `pnpm pack` writes for a package: `meltemi-diagrams-cli-1.11.0.tgz`. */
export const tarballName = (manifest: Manifest) =>
  `${manifest.name.replace(/^@/, "").replace("/", "-")}-${manifest.version}.tgz`;
