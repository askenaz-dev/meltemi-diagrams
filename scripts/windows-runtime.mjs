// The portable Windows runtime of the command line (change runtime-portatil-y-skills-al-dia):
// Node's node.exe, the command line installed from the checked tarballs and a runtime.json that
// names them, in one ZIP published with every release. This file's presence in a checked source
// tells delivery that its artifact holds the runtime. It needs nothing but Node: the release's
// Windows job runs it from the delivery checkout, which has no node_modules.
// Usage: node scripts/windows-runtime.mjs check <release folder>
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

/** The release asset. Without a version, so `releases/latest/download/<name>` names it. */
export const RUNTIME_ASSET = "meltemi-diagrams-runtime-Windows.zip";

/**
 * The Node the runtime carries: the newest 24 LTS when it was pinned, the major CI runs. The
 * digest is the one `SHASUMS256.txt` of that release gives, whose signature was verified with a
 * Node releaser's key (RELEASING.md says how to move the pin).
 */
export const NODE = Object.freeze({
  version: "24.23.0",
  archive: "node-v24.23.0-win-x64.zip",
  sha256: "7f8cb5585b380e593928948c25f94dedea987f5f5a8d51fbbf3b2a1511cc8772",
});

export const nodeUrl = (pin = NODE) => `https://nodejs.org/dist/v${pin.version}/${pin.archive}`;

/** Where `runtime.json` says the command line and its authoring guide are. */
export const CLI_PATH = "node_modules/@meltemi/diagrams-cli/dist/bin.js";
export const GUIDE_PATH = "node_modules/@meltemi/diagrams-cli/skills/meltemi-diagrams/SKILL.md";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

// ---------------------------------------------------------------------------------------------
// ZIP, with node:zlib only.

/** What a ZIP without ZIP64 holds at most. */
export const ZIP_LIMITS = Object.freeze({ entries: 0xffff, bytes: 0xffffffff });

/** The MS-DOS time and date of `epoch` (seconds), in UTC; 1980-01-01 when earlier or unset. */
export function dosDateTime(epoch) {
  const seconds = Number(epoch);
  const date = new Date(Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0);
  if (date.getUTCFullYear() < 1980) return { time: 0, date: (1 << 5) | 1 };
  if (date.getUTCFullYear() > 2107) throw new Error("A ZIP time stamp ends in 2107.");
  return {
    time: (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1),
    date:
      ((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate(),
  };
}

/**
 * Refuses a path an archive must not name: empty, absolute, with a drive, a backslash, an empty
 * or `.`/`..` segment.
 */
export function checkEntryPath(path) {
  if (
    typeof path !== "string" ||
    path === "" ||
    path.startsWith("/") ||
    path.includes("\\") ||
    /^[a-zA-Z]:/.test(path) ||
    path.split("/").some((segment) => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error(`The archive entry ${JSON.stringify(path)} is not a safe relative path.`);
  }
}

const byPath = (a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path));

/**
 * A ZIP of the entries (`{ path, data }`), sorted by path, each deflated when that makes it
 * smaller, with UTF-8 names and every time stamp `epoch` (seconds; 1980-01-01 when unset).
 */
export function writeZip(entries, { epoch } = {}) {
  if (entries.length > ZIP_LIMITS.entries) {
    throw new Error(
      `The archive would hold ${entries.length} entries; a ZIP without ZIP64 holds ${ZIP_LIMITS.entries}.`,
    );
  }
  const { time, date } = dosDateTime(epoch);
  const sorted = [...entries].sort(byPath);
  const seen = new Set();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of sorted) {
    checkEntryPath(entry.path);
    if (seen.has(entry.path)) throw new Error(`The archive names ${entry.path} twice.`);
    seen.add(entry.path);
    const name = Buffer.from(entry.path, "utf8");
    const data = Buffer.from(entry.data.buffer, entry.data.byteOffset, entry.data.byteLength);
    if (data.length > ZIP_LIMITS.bytes) throw new Error(`${entry.path} is larger than 4 GiB.`);
    const deflated = data.length > 0 ? deflateRawSync(data, { level: 9 }) : data;
    const compress = deflated.length < data.length;
    const body = compress ? deflated : data;
    const crc = crc32(data);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(compress ? 8 : 0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);
    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(compress ? 8 : 0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    locals.push(local, body);
    centrals.push(central);
    offset += local.length + body.length;
    if (offset > ZIP_LIMITS.bytes) throw new Error("The archive would be larger than 4 GiB.");
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(sorted.length, 8);
  end.writeUInt16LE(sorted.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/**
 * The files of a ZIP (`{ path, data }`), stored or deflated, each checked against its size and
 * CRC-32. Folders are left out. An unsafe or repeated path, encryption, ZIP64 or a damaged entry
 * fails before anything is returned.
 */
export function readZip(bytes, label = "The archive") {
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = zip.length - 22;
  const stop = Math.max(0, zip.length - 22 - 0xffff);
  while (end >= stop && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < stop) throw new Error(`${label} is not a ZIP archive.`);
  const count = zip.readUInt16LE(end + 10);
  let offset = zip.readUInt32LE(end + 16);
  if (count === 0xffff || offset === 0xffffffff) throw new Error(`${label} needs ZIP64.`);
  const entries = [];
  const seen = new Set();
  for (let i = 0; i < count; i++) {
    if (offset + 46 > zip.length || zip.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error(`${label} has a damaged directory.`);
    }
    const flags = zip.readUInt16LE(offset + 8);
    const method = zip.readUInt16LE(offset + 10);
    const crc = zip.readUInt32LE(offset + 16);
    const compressed = zip.readUInt32LE(offset + 20);
    const size = zip.readUInt32LE(offset + 24);
    const nameLength = zip.readUInt16LE(offset + 28);
    const extraLength = zip.readUInt16LE(offset + 30);
    const commentLength = zip.readUInt16LE(offset + 32);
    const local = zip.readUInt32LE(offset + 42);
    const path = zip.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
    offset += 46 + nameLength + extraLength + commentLength;
    if (path.endsWith("/")) {
      checkEntryPath(path.slice(0, -1));
      continue;
    }
    checkEntryPath(path);
    if (seen.has(path)) throw new Error(`${label} names ${path} twice.`);
    seen.add(path);
    if (flags & 1) throw new Error(`${label}: ${path} is encrypted.`);
    if (compressed === 0xffffffff || size === 0xffffffff || local === 0xffffffff) {
      throw new Error(`${label}: ${path} needs ZIP64.`);
    }
    if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) {
      throw new Error(`${label}: ${path} is damaged.`);
    }
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (start + compressed > zip.length) throw new Error(`${label}: ${path} is damaged.`);
    const body = zip.subarray(start, start + compressed);
    let data;
    if (method === 0) data = Buffer.from(body);
    else if (method === 8) {
      try {
        data = inflateRawSync(body, { maxOutputLength: Math.max(1, size) });
      } catch {
        throw new Error(`${label}: ${path} is damaged.`);
      }
    } else throw new Error(`${label}: ${path} uses compression method ${method}.`);
    if (data.length !== size || crc32(data) !== crc) {
      throw new Error(`${label}: ${path} is damaged (its size or CRC-32 differs).`);
    }
    entries.push({ path, data });
  }
  return entries;
}

/** Writes the entries under `folder`, which must be empty or absent. */
export function extractEntries(entries, folder) {
  for (const entry of entries) checkEntryPath(entry.path);
  if (existsSync(folder) && readdirSync(folder).length > 0) {
    throw new Error(`${folder} must be empty to extract the runtime.`);
  }
  for (const entry of entries) {
    const target = join(folder, ...entry.path.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, entry.data);
  }
}

// ---------------------------------------------------------------------------------------------
// Node's archive.

/** The default cache of Node archives, under the repository's node_modules. */
export const defaultCache = (root = process.cwd()) =>
  join(root, "node_modules", ".cache", "meltemi-diagrams-runtime");

/** Refuses archive bytes whose digest is not the pin's. */
export function checkNodeArchive(bytes, pin = NODE, where = pin.archive) {
  const found = sha256(bytes);
  if (found !== pin.sha256) {
    throw new Error(
      `${where} is not Node ${pin.version}'s archive: its SHA-256 is ${found}, the pin is ${pin.sha256}.`,
    );
  }
  return bytes;
}

/**
 * The pinned Node archive: from the cache when it holds it, else downloaded, checked and then
 * cached. Bytes that differ from the pin are refused and never cached.
 */
export async function nodeArchive({ cache = defaultCache(), pin = NODE, fetchImpl = fetch } = {}) {
  const cached = join(cache, pin.archive);
  if (existsSync(cached)) return checkNodeArchive(readFileSync(cached), pin, cached);
  const url = nodeUrl(pin);
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}.`);
  const bytes = checkNodeArchive(Buffer.from(await response.arrayBuffer()), pin, url);
  mkdirSync(cache, { recursive: true });
  const partial = `${cached}.${process.pid}.partial`;
  writeFileSync(partial, bytes);
  renameSync(partial, cached);
  return bytes;
}

/** `node.exe` and `LICENSE` of the pinned Node archive. */
export function nodeFiles(archive, pin = NODE) {
  const top = pin.archive.replace(/\.zip$/, "");
  const entries = new Map(readZip(archive, pin.archive).map((e) => [e.path, e.data]));
  const pick = (name) => {
    const data = entries.get(`${top}/${name}`);
    if (!data) throw new Error(`${pin.archive} has no ${top}/${name}.`);
    return data;
  };
  return { node: pick("node.exe"), license: pick("LICENSE") };
}

// ---------------------------------------------------------------------------------------------
// Assembly.

/** The package a path under node_modules belongs to: `pako`, `@scope/name`, or nested ones. */
export function packageOf(path) {
  const parts = path.split("/");
  const at = parts.lastIndexOf("node_modules");
  if (at < 0) return path;
  const name = parts[at + 1] ?? "";
  return name.startsWith("@") ? `${name}/${parts[at + 2] ?? ""}` : name;
}

/** Whether a package.json's `os` or `cpu` list allows `wanted`. */
export function allows(list, wanted) {
  if (list === undefined) return true;
  const values = Array.isArray(list) ? list : [list];
  if (values.includes(wanted)) return true;
  return values.length > 0 && values.every((v) => v.startsWith("!") && v !== `!${wanted}`);
}

/** `license` of a package manifest, as a string, or null. */
function licenseOf(manifest) {
  const { license, licenses } = manifest;
  if (typeof license === "string") return license;
  if (license && typeof license.type === "string") return license.type;
  if (Array.isArray(licenses)) {
    const types = licenses.map((l) => (typeof l === "string" ? l : l?.type)).filter(Boolean);
    if (types.length > 0) return types.join(" OR ");
  }
  return null;
}

/**
 * The files of an installed `node_modules`, as archive entries under `node_modules/`, without
 * pnpm's own entries (every name starting with a dot directly in a node_modules folder), and the
 * packages they hold. Fails on a symbolic link, a native addon or a package for another system.
 */
export function modulesEntries(modulesDir) {
  const entries = [];
  const packages = [];
  const problems = [];
  const visit = (folder, relative) => {
    const inModules = relative.split("/").at(-1) === "node_modules";
    for (const name of readdirSync(folder).sort()) {
      if (inModules && name.startsWith(".")) continue;
      const path = `${relative}/${name}`;
      const full = join(folder, name);
      const stat = lstatSync(full);
      if (stat.isSymbolicLink()) {
        problems.push(`${packageOf(path)}: ${path} is a symbolic link; the runtime holds files.`);
      } else if (stat.isDirectory()) visit(full, path);
      else if (stat.isFile()) {
        const data = readFileSync(full);
        entries.push({ path, data });
        if (name.endsWith(".node")) {
          problems.push(`${packageOf(path)}: ${path} is a native addon, built for one system.`);
        }
        const parent = relative.split("/");
        const root =
          name === "package.json" &&
          (parent.at(-2) === "node_modules" ||
            (parent.at(-3) === "node_modules" && parent.at(-2).startsWith("@")));
        if (root) {
          const manifest = JSON.parse(data.toString("utf8"));
          if (!allows(manifest.os, "win32")) {
            problems.push(`${manifest.name}: its os is ${JSON.stringify(manifest.os)}.`);
          }
          if (!allows(manifest.cpu, "x64")) {
            problems.push(`${manifest.name}: its cpu is ${JSON.stringify(manifest.cpu)}.`);
          }
          packages.push({
            name: manifest.name,
            version: manifest.version,
            license: licenseOf(manifest),
          });
        }
      }
    }
  };
  visit(modulesDir, "node_modules");
  if (problems.length > 0) {
    throw new Error(
      `The runtime needs Windows builds that the release check does not make:\n${problems.join("\n")}`,
    );
  }
  packages.sort((a, b) =>
    a.name === b.name ? (a.version < b.version ? -1 : 1) : a.name < b.name ? -1 : 1,
  );
  return { entries, packages };
}

/** The `source` of a stamped command line, or undefined. */
function sourceOf(manifest) {
  const source = manifest.meltemiRelease;
  if (
    source &&
    /^[\w.-]+\/[\w.-]+$/.test(source.repository ?? "") &&
    /^[a-f0-9]{40}$/.test(source.sha ?? "") &&
    source.tag === `v${manifest.version}`
  ) {
    return { repository: source.repository, sha: source.sha, tag: source.tag };
  }
  return undefined;
}

/**
 * The runtime ZIP: `node.exe` and Node's licence from the pinned archive, the installed
 * `node_modules`, the command line's licence and `runtime.json`.
 */
export function assembleRuntime({ modulesDir, archive, version, epoch, pin = NODE }) {
  checkNodeArchive(archive, pin);
  const { entries, packages } = modulesEntries(modulesDir);
  const files = new Map(entries.map((e) => [e.path, e.data]));
  const cliManifest = files.get("node_modules/@meltemi/diagrams-cli/package.json");
  if (!cliManifest) throw new Error("The command line is not installed in node_modules.");
  const manifest = JSON.parse(cliManifest.toString("utf8"));
  if (manifest.version !== version) {
    throw new Error(`The installed command line is ${manifest.version}, not ${version}.`);
  }
  for (const path of [CLI_PATH, GUIDE_PATH, "node_modules/@meltemi/diagrams-cli/LICENSE"]) {
    if (!files.has(path)) throw new Error(`The installed command line has no ${path}.`);
  }
  const node = nodeFiles(archive, pin);
  const source = sourceOf(manifest);
  const runtime = {
    schema: 1,
    platform: "win32-x64",
    cliVersion: version,
    nodeVersion: pin.version,
    node: "node.exe",
    cli: CLI_PATH,
    authoringGuide: GUIDE_PATH,
    previewContentOnly: true,
    ...(source ? { source } : {}),
    sha256: {
      "node.exe": sha256(node.node),
      [CLI_PATH]: sha256(files.get(CLI_PATH)),
      [GUIDE_PATH]: sha256(files.get(GUIDE_PATH)),
    },
    packages,
  };
  const zip = writeZip(
    [
      ...entries,
      { path: "node.exe", data: node.node },
      { path: "LICENSE-Node.txt", data: node.license },
      {
        path: "LICENSE-Meltemi-Diagrams.txt",
        data: files.get("node_modules/@meltemi/diagrams-cli/LICENSE"),
      },
      { path: "runtime.json", data: Buffer.from(`${JSON.stringify(runtime, null, 2)}\n`) },
    ],
    { epoch },
  );
  return { zip, runtime, entries: entries.length + 4 };
}

// ---------------------------------------------------------------------------------------------
// Checking and running.

const isRelative = (path) => {
  try {
    checkEntryPath(path);
    return true;
  } catch {
    return false;
  }
};

/**
 * Checks a runtime ZIP against its own `runtime.json` for the product `version`; returns the
 * archive's entries and `runtime.json`.
 */
export function checkRuntimeZip(zip, version) {
  const entries = readZip(zip, RUNTIME_ASSET);
  const files = new Map(entries.map((e) => [e.path, e.data]));
  const json = files.get("runtime.json");
  if (!json) throw new Error(`${RUNTIME_ASSET} has no runtime.json.`);
  const runtime = JSON.parse(json.toString("utf8"));
  const expect = (field, ok) => {
    if (!ok) throw new Error(`runtime.json: ${field} is ${JSON.stringify(runtime[field])}.`);
  };
  expect("schema", runtime.schema === 1);
  expect("platform", runtime.platform === "win32-x64");
  expect("cliVersion", runtime.cliVersion === version);
  expect("nodeVersion", /^\d+\.\d+\.\d+$/.test(runtime.nodeVersion ?? ""));
  expect("previewContentOnly", runtime.previewContentOnly === true);
  expect("packages", Array.isArray(runtime.packages) && runtime.packages.length > 0);
  for (const field of ["node", "cli", "authoringGuide"]) {
    const path = runtime[field];
    expect(field, isRelative(path) && files.has(path));
    const digest = runtime.sha256?.[path];
    if (typeof digest !== "string" || sha256(files.get(path)) !== digest) {
      throw new Error(`${path} differs from its digest in runtime.json.`);
    }
  }
  return { entries, runtime };
}

/** Checks the runtime of a release folder against its `manifest.json`, then against itself. */
export function checkRuntime(folder) {
  const manifest = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8"));
  const listed = manifest.files?.find((file) => file.file === RUNTIME_ASSET);
  if (!listed) throw new Error(`manifest.json does not list ${RUNTIME_ASSET}.`);
  const zip = readFileSync(join(folder, RUNTIME_ASSET));
  if (zip.length !== listed.bytes || sha256(zip) !== listed.sha256) {
    throw new Error(`${RUNTIME_ASSET} differs from manifest.json.`);
  }
  return checkRuntimeZip(zip, manifest.version);
}

/** Runs a command, returning its output, or fails naming the step and the end of its output. */
function step(name, command, args, options) {
  const run = spawnSync(command, args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 180_000,
    ...options,
  });
  if (run.status !== 0) {
    const out = `${run.stdout ?? ""}${run.stderr ?? ""}${run.error ? String(run.error) : ""}`;
    throw new Error(
      `${name} exited ${run.status}: ${out.trim().split("\n").slice(-12).join("\n")}`,
    );
  }
  return run.stdout.trim();
}

/** The first answer of the runtime's MCP server to `initialize`, over Streamable HTTP. */
async function mcpInitialize(command, args, options) {
  const server = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  server.stderr.setEncoding("utf8");
  server.stderr.on("data", (chunk) => (stderr += chunk));
  try {
    const url = await new Promise((resolve, reject) => {
      let out = "";
      const timer = setTimeout(() => reject(new Error("mcp did not listen within 60 s")), 60_000);
      server.stdout.setEncoding("utf8");
      server.stdout.on("data", (chunk) => {
        out += chunk;
        if (!out.includes("\n")) return;
        clearTimeout(timer);
        resolve(out.split(/\r?\n/)[0].trim());
      });
      server.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`mcp exited ${code} before it listened: ${stderr.trim()}`));
      });
    });
    if (!/^http:\/\/127\.0\.0\.1:\d+\/mcp$/.test(url)) throw new Error(`mcp printed ${url}`);
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "windows-runtime-check", version: "1" },
        },
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const text = await response.text();
    const data = (response.headers.get("content-type") ?? "").includes("text/event-stream")
      ? text
          .split(/\r?\n/)
          .find((line) => line.startsWith("data:"))
          ?.slice(5)
      : text;
    if (!response.ok || !data) throw new Error(`initialize answered HTTP ${response.status}`);
    return { url, info: JSON.parse(data).result?.serverInfo };
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      const exited = new Promise((done) => server.once("exit", () => done()));
      server.kill();
      await Promise.race([exited, new Promise((done) => setTimeout(done, 10_000))]);
    }
  }
}

/**
 * Extracts the runtime into a scratch folder and runs its `node.exe` through the command line's
 * main journey. Windows only.
 */
export async function runRuntime(entries, runtime, { scratch } = {}) {
  if (process.platform !== "win32") throw new Error("The runtime runs on Windows only.");
  const root = scratch ?? mkdtempSync(join(tmpdir(), "meltemi-runtime-"));
  const dir = join(root, "runtime");
  const work = join(root, "work");
  try {
    extractEntries(entries, dir);
    mkdirSync(work, { recursive: true });
    const node = join(dir, runtime.node);
    const cli = join(dir, ...runtime.cli.split("/"));
    const options = {
      cwd: work,
      // Messages in English, and the runtime's Node first on the path, as a launcher sets it.
      env: { ...process.env, MELTEMI_LANG: "en", PATH: `${dir};${process.env.PATH ?? ""}` },
    };
    const mdg = (name, ...args) => step(name, node, [cli, ...args], options);
    const lines = [];
    const version = mdg("--version", "--version");
    if (version !== runtime.cliVersion) throw new Error(`--version prints ${version}`);
    lines.push(`node.exe ${step("node --version", node, ["--version"], options)}, mdg ${version}`);
    mdg("init", "init", "shop", "--template", "purchase");
    const validated = mdg("validate", "validate", "shop");
    if (!/0 errors/.test(validated)) throw new Error(`validate: ${validated}`);
    lines.push(`validate: ${validated}`);
    mdg("export", "export", "shop", "--out", "out/svg");
    const svgs = readdirSync(join(work, "out", "svg"), { recursive: true }).filter((f) =>
      String(f).endsWith(".svg"),
    );
    if (svgs.length === 0) throw new Error("export wrote no SVG");
    lines.push(`export: ${svgs.length} SVG files`);
    const slide = "shop/diagrams/executive.meltemi";
    mdg("export --format png", "export", slide, "--format", "png", "--out", "out/slide.png");
    const png = readFileSync(join(work, "out", "slide.png"));
    if (!png.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) {
      throw new Error("export --format png wrote no PNG");
    }
    lines.push(`export --format png: ${png.length} bytes`);
    mdg("skill install", "skill", "install", "shop", "--agent", "all");
    const report = JSON.parse(
      mdg("skill update --check", "skill", "update", "shop", "--check", "--json"),
    );
    const states = report.copies.map((copy) => copy.state);
    if (states.length !== 2 || states.some((state) => state !== "current")) {
      throw new Error(`skill update --check found ${states.join(", ") || "no copy"}`);
    }
    lines.push("skill install and skill update --check: 2 current copies");
    const { url, info } = await mcpInitialize(
      node,
      [cli, "mcp", "--folder", join(work, "shop"), "--port", "0", "--preview-content-only"],
      options,
    );
    if (info?.name !== "meltemi-diagrams" || info?.version !== runtime.cliVersion) {
      throw new Error(`mcp initialize named ${info?.name} ${info?.version}`);
    }
    lines.push(`mcp --preview-content-only: ${url} answered ${info.name} ${info.version}`);
    return lines;
  } finally {
    if (!scratch) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const [command, folder] = process.argv.slice(2);
    if (command !== "check" || !folder) {
      throw new Error("Usage: node scripts/windows-runtime.mjs check <release folder>");
    }
    const { entries, runtime } = checkRuntime(folder);
    console.log(
      `${RUNTIME_ASSET}: ${entries.length} files, command line ${runtime.cliVersion}, Node ${runtime.nodeVersion}, digests match.`,
    );
    if (process.platform === "win32") {
      for (const line of await runRuntime(entries, runtime)) console.log(`  ${line}`);
      console.log("The runtime ran on Windows.");
    } else console.log("Not Windows: the runtime was checked, not run.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
