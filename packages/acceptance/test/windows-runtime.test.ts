// The portable Windows runtime's archive, Node pin, assembly and checks (scripts/windows-runtime.mjs).
// Running the runtime itself needs Windows and a real Node archive: `pnpm runtime:windows`.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  CLI_PATH,
  GUIDE_PATH,
  NODE,
  RUNTIME_ASSET,
  allows,
  assembleRuntime,
  checkEntryPath,
  checkNodeArchive,
  checkRuntime,
  checkRuntimeZip,
  dosDateTime,
  extractEntries,
  nodeArchive,
  nodeFiles,
  packageOf,
  readZip,
  runRuntime,
  writeZip,
  type NodePin,
  type ZipEntry,
} from "../../../scripts/windows-runtime.mjs";

const scratch = mkdtempSync(join(tmpdir(), "meltemi-runtime-test-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
let counter = 0;
const fresh = (name: string) => {
  const folder = join(scratch, `${name}-${counter++}`);
  mkdirSync(folder, { recursive: true });
  return folder;
};

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const text = (value: string) => Buffer.from(value, "utf8");

/** A stand-in for Node's Windows archive, and the pin that names it. */
function fakeNode(): { archive: Buffer; pin: NodePin } {
  const archive = writeZip([
    { path: "node-v1.2.3-win-x64/node.exe", data: text("MZ pretend node") },
    { path: "node-v1.2.3-win-x64/LICENSE", data: text("Node's licence") },
    { path: "node-v1.2.3-win-x64/npm", data: text("npm") },
  ]);
  return {
    archive,
    pin: { version: "1.2.3", archive: "node-v1.2.3-win-x64.zip", sha256: sha256(archive) },
  };
}

/** Writes `files` (path → text) under `root`. */
function tree(root: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, ...path.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

const SOURCE = {
  repository: "askenaz-dev/meltemi-diagrams",
  sha: "a".repeat(40),
  tag: "v1.11.52",
};

/** An installed node_modules as pnpm's hoisted linker leaves it. */
function modules(extra: Record<string, string> = {}, cli: Record<string, unknown> = {}) {
  const root = fresh("install");
  tree(root, {
    "node_modules/@meltemi/diagrams-cli/package.json": JSON.stringify({
      name: "@meltemi/diagrams-cli",
      version: "1.11.52",
      license: "MIT",
      ...cli,
    }),
    "node_modules/@meltemi/diagrams-cli/LICENSE": "MIT licence",
    "node_modules/@meltemi/diagrams-cli/dist/bin.js": "#!/usr/bin/env node\n",
    "node_modules/@meltemi/diagrams-cli/skills/meltemi-diagrams/SKILL.md": "# Skill\n",
    "node_modules/pako/package.json": JSON.stringify({
      name: "pako",
      version: "1.0.11",
      license: { type: "MIT" },
    }),
    "node_modules/pako/index.js": "module.exports = {};\n",
    "node_modules/fontkit/package.json": JSON.stringify({ name: "fontkit", version: "2.0.4" }),
    "node_modules/fontkit/node_modules/pako/package.json": JSON.stringify({
      name: "pako",
      version: "0.2.9",
      licenses: [{ type: "MIT" }],
    }),
    "node_modules/fontkit/node_modules/.bin/x": "shim",
    "node_modules/zod/package.json": JSON.stringify({ name: "zod", version: "4.1.0" }),
    "node_modules/zod/v4/package.json": JSON.stringify({ type: "module" }),
    "node_modules/.bin/mdg": "shim",
    "node_modules/.bin/mdg.cmd": "shim",
    "node_modules/.modules.yaml": "hoistedLocations: {}\n",
    "node_modules/.pnpm/lock.yaml": "lockfileVersion: 9\n",
    "package.json": "{}",
    ...extra,
  });
  return join(root, "node_modules");
}

describe("the runtime's ZIP", () => {
  it("writes and reads stored and deflated entries with UTF-8 names, sorted by path", () => {
    const entries: ZipEntry[] = [
      { path: "z/last.txt", data: text("z") },
      { path: "a/ünïcode.md", data: text("x".repeat(4000)) },
      { path: "empty", data: new Uint8Array() },
    ];
    const zip = writeZip(entries, { epoch: 1796000000 });
    const back = readZip(zip);
    expect(back.map((e) => e.path)).toEqual(["a/ünïcode.md", "empty", "z/last.txt"]);
    expect(back[0]!.data.toString()).toBe("x".repeat(4000));
    expect(back[1]!.data.length).toBe(0);
    // The repeated text was deflated; the one-byte file was stored.
    expect(zip.length).toBeLessThan(4000);
  });

  it("gives the same bytes for the same entries and epoch, whatever their order", () => {
    const a = writeZip([
      { path: "b", data: text("2") },
      { path: "a", data: text("1") },
    ]);
    const b = writeZip([
      { path: "a", data: text("1") },
      { path: "b", data: text("2") },
    ]);
    expect(a.equals(b)).toBe(true);
    const later = writeZip([{ path: "a", data: text("1") }], { epoch: 1796000000 });
    expect(later.equals(writeZip([{ path: "a", data: text("1") }]))).toBe(false);
  });

  it("takes time stamps in UTC, and 1980-01-01 when there is no epoch", () => {
    expect(dosDateTime(undefined)).toEqual({ time: 0, date: (1 << 5) | 1 });
    // 2026-12-01T12:34:56Z
    const { time, date } = dosDateTime(Date.UTC(2026, 11, 1, 12, 34, 56) / 1000);
    expect(date).toBe(((2026 - 1980) << 9) | (12 << 5) | 1);
    expect(time).toBe((12 << 11) | (34 << 5) | 28);
  });

  it.each(["../evil.txt", "/abs", "a\\b", "C:/x", "a//b", "./a", ""])(
    "refuses the entry path %j",
    (path) => {
      expect(() => checkEntryPath(path)).toThrow(/not a safe relative path/);
      expect(() => writeZip([{ path, data: text("x") }])).toThrow(/not a safe relative path/);
    },
  );

  it("refuses an escaping entry before writing any file", () => {
    const zip = writeZip([
      { path: "aa/fine.txt", data: text("fine") },
      { path: "ab/evil.txt", data: text("evil") },
    ]);
    // The same length, so only the name changes, in the local and the central header.
    const evil = Buffer.from(
      zip.toString("latin1").replaceAll("ab/evil.txt", "../evil.txt"),
      "latin1",
    );
    expect(() => readZip(evil)).toThrow(/"\.\.\/evil\.txt" is not a safe relative path/);
    const target = fresh("extract");
    expect(() =>
      extractEntries(
        [
          { path: "fine.txt", data: text("fine") },
          { path: "../evil.txt", data: text("evil") },
        ],
        join(target, "out"),
      ),
    ).toThrow(/evil\.txt/);
    expect(existsSync(join(target, "out"))).toBe(false);
    expect(existsSync(join(target, "evil.txt"))).toBe(false);
  });

  it("refuses a damaged entry and a repeated name", () => {
    const zip = writeZip([{ path: "a.txt", data: text("abc") }]);
    const damaged = Buffer.from(zip);
    damaged[30 + "a.txt".length] = "x".charCodeAt(0);
    expect(() => readZip(damaged, "test.zip")).toThrow(/test\.zip: a\.txt is damaged/);
    expect(() =>
      writeZip([
        { path: "a", data: text("1") },
        { path: "a", data: text("2") },
      ]),
    ).toThrow(/names a twice/);
    expect(() => readZip(text("not a zip"))).toThrow(/is not a ZIP archive/);
  });

  it("fails past the entries a ZIP without ZIP64 holds", () => {
    const many = Array.from({ length: 65_536 }, (_, i) => ({
      path: `f${i}`,
      data: new Uint8Array(),
    }));
    expect(() => writeZip(many)).toThrow(/65536 entries; a ZIP without ZIP64 holds 65535/);
  });
});

describe("the pinned Node", () => {
  it("pins Node 24's Windows archive by its digest", () => {
    expect(NODE.version).toMatch(/^24\.\d+\.\d+$/);
    expect(NODE.archive).toBe(`node-v${NODE.version}-win-x64.zip`);
    expect(NODE.sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("refuses an archive whose digest is not the pin's, naming both", () => {
    const { archive, pin } = fakeNode();
    expect(checkNodeArchive(archive, pin)).toBe(archive);
    const other = Buffer.concat([archive, text(" ")]);
    expect(() => checkNodeArchive(other, pin)).toThrow(
      new RegExp(`its SHA-256 is ${sha256(other)}, the pin is ${pin.sha256}`),
    );
  });

  it("downloads the archive once, checks it, caches it, and never caches other bytes", async () => {
    const { archive, pin } = fakeNode();
    const cache = fresh("cache");
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(url);
      return new Response(new Uint8Array(archive));
    }) as unknown as typeof fetch;
    expect((await nodeArchive({ cache, pin, fetchImpl })).equals(archive)).toBe(true);
    expect((await nodeArchive({ cache, pin, fetchImpl })).equals(archive)).toBe(true);
    expect(urls).toEqual(["https://nodejs.org/dist/v1.2.3/node-v1.2.3-win-x64.zip"]);
    expect(readdirSync(cache)).toEqual(["node-v1.2.3-win-x64.zip"]);

    const tampered = fresh("tampered");
    const bad = (async () => new Response(text("not node"))) as unknown as typeof fetch;
    await expect(nodeArchive({ cache: tampered, pin, fetchImpl: bad })).rejects.toThrow(
      /is not Node 1\.2\.3's archive/,
    );
    expect(readdirSync(tampered)).toEqual([]);
    writeFileSync(join(tampered, pin.archive), "changed in the cache");
    await expect(nodeArchive({ cache: tampered, pin, fetchImpl })).rejects.toThrow(
      /node-v1\.2\.3-win-x64\.zip is not Node 1\.2\.3's archive/,
    );
  });

  it("takes node.exe and LICENSE from the archive's top folder", () => {
    const { archive, pin } = fakeNode();
    const files = nodeFiles(archive, pin);
    expect(files.node.toString()).toBe("MZ pretend node");
    expect(files.license.toString()).toBe("Node's licence");
  });
});

describe("assembling the runtime", () => {
  it("holds node.exe, the licences, runtime.json and node_modules without pnpm's entries", () => {
    const { archive, pin } = fakeNode();
    const { zip, runtime } = assembleRuntime({
      modulesDir: modules({}, { meltemiRelease: SOURCE }),
      archive,
      version: "1.11.52",
      pin,
    });
    const paths = readZip(zip).map((e) => e.path);
    expect(paths).toEqual([
      "LICENSE-Meltemi-Diagrams.txt",
      "LICENSE-Node.txt",
      "node.exe",
      "node_modules/@meltemi/diagrams-cli/LICENSE",
      "node_modules/@meltemi/diagrams-cli/dist/bin.js",
      "node_modules/@meltemi/diagrams-cli/package.json",
      "node_modules/@meltemi/diagrams-cli/skills/meltemi-diagrams/SKILL.md",
      "node_modules/fontkit/node_modules/pako/package.json",
      "node_modules/fontkit/package.json",
      "node_modules/pako/index.js",
      "node_modules/pako/package.json",
      "node_modules/zod/package.json",
      "node_modules/zod/v4/package.json",
      "runtime.json",
    ]);
    expect(runtime).toEqual({
      schema: 1,
      platform: "win32-x64",
      cliVersion: "1.11.52",
      nodeVersion: "1.2.3",
      node: "node.exe",
      cli: CLI_PATH,
      authoringGuide: GUIDE_PATH,
      previewContentOnly: true,
      source: SOURCE,
      sha256: {
        "node.exe": sha256(text("MZ pretend node")),
        [CLI_PATH]: sha256(text("#!/usr/bin/env node\n")),
        [GUIDE_PATH]: sha256(text("# Skill\n")),
      },
      packages: [
        { name: "@meltemi/diagrams-cli", version: "1.11.52", license: "MIT" },
        { name: "fontkit", version: "2.0.4", license: null },
        { name: "pako", version: "0.2.9", license: "MIT" },
        { name: "pako", version: "1.0.11", license: "MIT" },
        { name: "zod", version: "4.1.0", license: null },
      ],
    });
    const json = readZip(zip).find((e) => e.path === "runtime.json")!;
    expect(JSON.parse(json.data.toString())).toEqual(runtime);
    // Forge's launcher reads these three names; its build script refuses absolute or `..` paths.
    expect(CLI_PATH).toBe("node_modules/@meltemi/diagrams-cli/dist/bin.js");
  });

  it("has no source when the command line's tarball was not stamped by a release", () => {
    const { archive, pin } = fakeNode();
    const { runtime } = assembleRuntime({
      modulesDir: modules(),
      archive,
      version: "1.11.52",
      pin,
    });
    expect(runtime.source).toBeUndefined();
  });

  it("gives the same bytes twice for the same inputs and epoch", () => {
    const { archive, pin } = fakeNode();
    const dir = modules();
    const once = assembleRuntime({ modulesDir: dir, archive, version: "1.11.52", pin, epoch: 1 });
    const twice = assembleRuntime({ modulesDir: dir, archive, version: "1.11.52", pin, epoch: 1 });
    expect(once.zip.equals(twice.zip)).toBe(true);
  });

  it("fails on a native addon, naming the package and the file", () => {
    const { archive, pin } = fakeNode();
    const dir = modules({
      "node_modules/sharp/package.json": JSON.stringify({ name: "sharp", version: "1.0.0" }),
      "node_modules/sharp/build/Release/addon.node": "binary",
    });
    expect(() => assembleRuntime({ modulesDir: dir, archive, version: "1.11.52", pin })).toThrow(
      /sharp: node_modules\/sharp\/build\/Release\/addon\.node is a native addon/,
    );
  });

  it("fails on a package for another system, naming it and its os", () => {
    const { archive, pin } = fakeNode();
    const dir = modules({
      "node_modules/@esbuild/linux-x64/package.json": JSON.stringify({
        name: "@esbuild/linux-x64",
        version: "0.25.0",
        os: ["linux"],
        cpu: ["x64"],
      }),
    });
    expect(() => assembleRuntime({ modulesDir: dir, archive, version: "1.11.52", pin })).toThrow(
      /@esbuild\/linux-x64: its os is \["linux"\]/,
    );
  });

  it("fails on another command line version, a Node archive that is not the pin's, or no command line", () => {
    const { archive, pin } = fakeNode();
    expect(() =>
      assembleRuntime({ modulesDir: modules(), archive, version: "1.11.53", pin }),
    ).toThrow(/is 1\.11\.52, not 1\.11\.53/);
    expect(() =>
      assembleRuntime({ modulesDir: modules(), archive: text("x"), version: "1.11.52", pin }),
    ).toThrow(/is not Node 1\.2\.3's archive/);
    const empty = join(fresh("empty"), "node_modules");
    mkdirSync(empty);
    expect(() => assembleRuntime({ modulesDir: empty, archive, version: "1.11.52", pin })).toThrow(
      /command line is not installed/,
    );
  });

  it("reads os and cpu lists as npm does, and names the package of a path", () => {
    expect(allows(undefined, "win32")).toBe(true);
    expect(allows(["win32", "linux"], "win32")).toBe(true);
    expect(allows(["!linux", "!darwin"], "win32")).toBe(true);
    expect(allows(["!win32"], "win32")).toBe(false);
    expect(allows(["darwin"], "win32")).toBe(false);
    expect(allows("x64", "x64")).toBe(true);
    expect(packageOf("node_modules/@meltemi/diagrams-cli/dist/bin.js")).toBe(
      "@meltemi/diagrams-cli",
    );
    expect(packageOf("node_modules/fontkit/node_modules/pako/index.js")).toBe("pako");
  });
});

describe("checking the runtime", () => {
  /** A release folder with the runtime and a manifest that lists it. */
  function release(zip: Buffer, listed = true) {
    const folder = fresh("release");
    writeFileSync(join(folder, RUNTIME_ASSET), zip);
    writeFileSync(
      join(folder, "manifest.json"),
      JSON.stringify({
        version: "1.11.52",
        files: listed ? [{ file: RUNTIME_ASSET, bytes: zip.length, sha256: sha256(zip) }] : [],
      }),
    );
    return folder;
  }

  const built = () => {
    const { archive, pin } = fakeNode();
    return assembleRuntime({ modulesDir: modules(), archive, version: "1.11.52", pin });
  };

  it("accepts the runtime its manifest lists", () => {
    const { zip, runtime } = built();
    const checked = checkRuntime(release(zip));
    expect(checked.runtime).toEqual(runtime);
    expect(checked.entries.some((e) => e.path === "node.exe")).toBe(true);
  });

  it("fails when the manifest does not list the runtime, or lists other bytes", () => {
    const { zip } = built();
    expect(() => checkRuntime(release(zip, false))).toThrow(
      /manifest\.json does not list meltemi-diagrams-runtime-Windows\.zip/,
    );
    const folder = release(zip);
    writeFileSync(join(folder, RUNTIME_ASSET), Buffer.concat([zip, text("x")]));
    expect(() => checkRuntime(folder)).toThrow(/differs from manifest\.json/);
  });

  it("fails naming the command line when its bytes differ from runtime.json", () => {
    const { zip } = built();
    const entries = readZip(zip).map((e) =>
      e.path === CLI_PATH ? { path: e.path, data: text("changed") } : e,
    );
    expect(() => checkRuntimeZip(writeZip(entries), "1.11.52")).toThrow(
      `${CLI_PATH} differs from its digest in runtime.json.`,
    );
  });

  it("fails naming a field that escapes, or another version", () => {
    const { zip, runtime } = built();
    const entries = readZip(zip).map((e) =>
      e.path === "runtime.json"
        ? { path: e.path, data: text(JSON.stringify({ ...runtime, cli: "../bin.js" })) }
        : e,
    );
    expect(() => checkRuntimeZip(writeZip(entries), "1.11.52")).toThrow(/runtime\.json: cli is/);
    expect(() => checkRuntimeZip(zip, "1.11.53")).toThrow(
      /runtime\.json: cliVersion is "1\.11\.52"/,
    );
  });

  it.skipIf(process.platform === "win32")("runs only on Windows", async () => {
    const { zip } = built();
    const { entries, runtime } = checkRuntimeZip(zip, "1.11.52");
    await expect(runRuntime(entries, runtime)).rejects.toThrow(/Windows only/);
  });
});
