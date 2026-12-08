# Design: runtime-portatil-y-skills-al-dia

## Context

The Forge bundle (`askenaz-dev/meltemi-forge`) ships a folder `diagrams\` with `node.exe`, the
command line's production `node_modules`, the licences and a `runtime.json`:

```json
{ "node": "node.exe", "cli": "node_modules/@meltemi/diagrams-cli/dist/bin.js",
  "previewContentOnly": true, "cliVersion": "…", "nodeVersion": "24.15.0", "sha256": { … } }
```

Forge's build script refuses absolute or `..` paths in `node` and `cli`, and its launcher puts
`node.exe`'s folder on the path, sets `MELTEMI_DIAGRAMS_CLI` to `cli`, and turns on
`mdg mcp --preview-content-only` when `previewContentOnly` is true. The folder was assembled once
by hand with `pnpm deploy` from a local branch; there is no script.

The release check (`packages/acceptance/src/release-check.ts`) already builds every package from
clean, packs the twenty public packages into `release/`, installs the command line from those
tarballs into an empty folder and runs it, packages the VSIX and writes `release/manifest.json`.
`release.yml` runs it on Linux, adds `provenance.json`, checks the artifact
(`scripts/preflight-release.mjs`: exactly twenty tarballs and the VSIX) and feeds npm, Marketplace,
Open VSX and GitHub from it; GitHub receives `manifest.json`, `provenance.json` and the VSIX
(`scripts/publish-github.mjs`). Recovery reuses an earlier run's artifact without rebuilding and
validates it with the same preflight.

The command line's production dependencies are JavaScript and WebAssembly only: no native addon
and no package restricted to an operating system or processor.

`skill install` copies the shipped skill folder unchanged (decision 0080) and refuses a destination
that exists unless `--force`. `doctor` compares each copy's `metadata.version` with the command
line's.

## Goals / Non-Goals

**Goals:** a runtime that anyone can rebuild from a release's source and check against that
release; the same manifest and source provenance as the other assets; run on Windows before it is
published; installed skills that update when unchanged and stay when changed.

**Non-Goals:** see the proposal. The IDE's updater and Forge's bundle consume these pieces.

## Decisions

The choices below are recorded as
[decision 0081](../../../../docs/decisions/0081-portable-runtime-and-marked-skills.md).

### 1. The runtime is assembled from the checked tarballs, by the release check

The release check gains a step after packing: install `@meltemi/diagrams-cli` from the tarballs
into a scratch folder with pnpm's hoisted linker, then assemble the ZIP from that folder's
`node_modules` and the pinned Node archive. The Meltemi packages are therefore byte for byte what
npm receives, and the runtime is part of the one checked artifact that every channel uses.

Third-party packages resolve as the release check's existing install resolves them (pnpm's store,
else the registry, at release time): the same versions a person gets from
`npm install --global @meltemi/diagrams-cli` that day. `runtime.json` lists each package with its
version and licence, so the contents are known.

Alternatives: `pnpm deploy` from the workspace, as the hand-made folder did (the workspace's
lockfile versions, but files copied from the package folders instead of the published tarballs,
and a second packing logic to keep equal); building on a Windows runner in the release workflow
(a second artifact, against "one checked build"). **Recommended:** the tarballs.

### 2. Node: a pinned version and archive digest in the source

`scripts/windows-runtime.mjs` names Node **24.23.0** (the newest 24 LTS on 2026-12-07; CI runs
Node 24) and the SHA-256 of `node-v24.23.0-win-x64.zip`
(`7f8cb558…8772`). The build downloads the archive from `nodejs.org/dist`, or reads it from
`node_modules/.cache/meltemi-diagrams-runtime/`, and refuses it when the digest differs. It takes
`node.exe` and `LICENSE` from the archive. The digest was taken from the release's
`SHASUMS256.txt`, whose signature verified with the key of a Node releaser listed in the Node
README (Antoine du Hamel, `5BE8A3F6C8A5C01D106C0AD820B1A390B168D356`); `RELEASING.md` says how to
repeat that when the pin moves.

Alternatives: read `SHASUMS256.txt` at build time (an unreviewed moving target); verify the
signature at every build (a keyring to maintain in CI for no extra guarantee over a reviewed pin);
keep `node.exe` in Git (90 MB). **Recommended:** the pin.

### 3. The archive's layout and `runtime.json`

No top folder: extracting the ZIP into `diagrams\` gives the layout Forge's bundle already uses.

```text
runtime.json
node.exe
LICENSE-Node.txt
LICENSE-Meltemi-Diagrams.txt
node_modules/@meltemi/diagrams-cli/dist/bin.js
node_modules/…
```

`runtime.json`:

| Field | Value |
| --- | --- |
| `schema` | `1` |
| `platform` | `"win32-x64"` |
| `cliVersion` | the product version |
| `nodeVersion` | `"24.23.0"` |
| `node` | `"node.exe"` |
| `cli` | `"node_modules/@meltemi/diagrams-cli/dist/bin.js"` |
| `authoringGuide` | `"node_modules/@meltemi/diagrams-cli/skills/meltemi-diagrams/SKILL.md"` |
| `previewContentOnly` | `true`: this command line accepts `mcp --preview-content-only` |
| `source` | `{ repository, sha, tag }` from the CLI tarball's `meltemiRelease`; absent in a local build |
| `sha256` | the SHA-256 of `node.exe`, `cli` and `authoringGuide` |
| `packages` | every package of `node_modules`: `name`, `version`, `license`, sorted |

The first seven names and `sha256` are those of the hand-made file, so Forge's build script and
launcher read the new runtime unchanged. The release manifest gives the ZIP's own SHA-256; the
per-file digests are for the three files a launcher touches, not every file.

Alternatives: a top folder named after the version (an extra level for every consumer); a digest
per file of `node_modules` (thousands of lines that duplicate the archive's digest).
**Recommended:** as above.

### 4. Installing the dependencies for Windows on any machine

The scratch install runs `pnpm install --config.node-linker=hoisted --ignore-scripts` with
`pnpm.supportedArchitectures` set to `win32`/`x64` and the tarballs as overrides, so real files sit
in one flat `node_modules` and no install script runs. The assembly takes every entry of
`node_modules` except pnpm's own (`.bin`, `.modules.yaml`, `.pnpm` and any other top-level name
starting with a dot, and every nested `.bin`), and fails, naming the package, when a file ends in
`.node` or a `package.json` declares `os` or `cpu` without `win32` or `x64`: such a package would
need a Windows build, which the release check does not make.

### 5. A deterministic ZIP without a dependency

`node:zlib` (`deflateRawSync`, `inflateRawSync`, `crc32`) writes and reads the archive: entries
sorted by path, deflated when smaller, UTF-8 names, every time stamp `SOURCE_DATE_EPOCH` (the
release sets it to the source commit's time, as for the VSIX) or 1980-01-01 locally. The reader
accepts stored and deflated entries, checks each CRC and size, and refuses absolute paths, `..`
segments and duplicate names before writing a file. The archive is under 4 GiB, so ZIP64 is not
needed; an entry or archive past the limit fails the build.

Alternatives: `yazl`/`jszip` (only transitive development dependencies today; a new production
dependency of the delivery scripts, which run with no `node_modules`); the system's `zip`/`tar`
(differs between Windows and Linux runners). **Recommended:** `node:zlib`.

### 6. The release: one more asset, run on Windows before GitHub publishes it

- **Name:** `meltemi-diagrams-runtime-Windows.zip`, without a version, like the IDE's
  `meltemi-Windows.zip`, so `releases/latest/download/…` names it; the manifest and
  `runtime.json` give the version.
- **Manifest and provenance:** the release check lists it in `release/manifest.json` (name, size,
  SHA-256); `provenance.json` and the manifest's `source` cover it like the other files; its
  `runtime.json` repeats the source.
- **Capability of a source:** `planRelease`'s caller records `windowsRuntime: 1` when the source
  holds `scripts/windows-runtime.mjs`, as `packageSourceMetadata` does for `package-source.mjs`.
  The preflight then expects twenty-two files (the ZIP named) and `githubAssets` four; a source
  without it keeps twenty-one and three, so recovery of an earlier artifact is unchanged.
- **A Windows job:** `windows-runtime` (`runs-on: windows-latest`, `needs: check`, only with the
  capability) downloads the checked artifact, checks the ZIP against the manifest and
  `runtime.json`, extracts it and runs `node.exe` through `--version`, `init --template purchase`,
  `validate`, SVG and PNG exports, `skill install` and `skill update --check`, and `mcp --folder
  --preview-content-only` up to its first answer. The `github` job waits for it; npm, Marketplace
  and Open VSX do not. The summary lists it. A runtime that does not start is never published.

Alternatives: a fifth channel of its own (a GitHub asset is the only place it goes); checking only
in pull-request CI (the published bytes would never have run on Windows). **Recommended:** as above.

### 7. Every pull request runs a runtime on Windows

`pnpm runtime:windows` packs the public packages into a scratch folder, assembles the runtime
there, checks it and, on Windows, runs it as the release job does. CI's `Node 24 on
windows-latest` leg runs it after `pnpm build`, so a change that breaks the runtime on Windows
fails before merge rather than in the release. Linux and the other legs do not repeat it.

### 8. The mark of an installed skill

`skill install` writes `.meltemi-skill.json` inside each copy:

```json
{ "skill": "meltemi-diagrams", "version": "1.11.52", "fingerprint": "sha256:…" }
```

The fingerprint is the SHA-256 (hexadecimal, prefixed `sha256:`) of one line per file of the copy
other than the mark, `<SHA-256 of the file> <two spaces><path relative to the copy, with />`, each
ending in a line feed, sorted by path. A file's bytes count with every CRLF read as LF, so a Git
checkout that converts line ends does not make a copy look changed. An entry that is neither file
nor folder adds `other  <path>`. The format is in `docs/agents.md`, so the IDE can read a mark
without Node; it can also run `skill update --check --json`.

Alternatives: the mark beside the copy (one more file in the agents' skills folder, and it would
not move with the copy); only the version (cannot tell a changed copy from an old one); only
`SKILL.md` (misses a changed reference). **Recommended:** a mark inside, over every file.

### 9. `skill update`

`skill update [folder] [--agent <names>] [--user] [--check] [--json]` looks at the same folders
`skill install` writes, and for each copy found:

| State | When | Action |
| --- | --- | --- |
| `current` | its files match its mark and the shipped skill | none |
| `outdated` | its files match its mark, its mark is not newer than the command line, the shipped skill differs | `update`: the copy is replaced and marked |
| `changed` | its files differ from its mark | `leave`, named |
| `newer` | its files match its mark, which names a later version than the command line | `leave`, with the command that updates the command line |
| `unmarked` | no readable mark for this skill | `mark` when its files are the shipped skill's, else `leave` with `skill install --force` |

A replacement is written beside the copy and swapped in, so a failure leaves the old copy (exit 1,
naming it). `--check` writes nothing. Each copy prints one line; with no copy, one line says
`skill install` writes one. `--json` prints `{ version, applied, copies: [{ path, folder, state,
installed, action }] }`. The exit code is 0 when it ran, whatever it left, 1 when a write failed,
and 2 for a usage error (as `skill install`'s). Running the command is the person's consent for
that project; nothing runs it on its own.

Alternatives: asking before each copy (the IDE asks before it runs the command, and agents run
commands without a terminal); `--force` for every copy (overwrites what the person changed, which
the owner ruled out). **Recommended:** as above.

### 10. `doctor`

Its fix for an older copy becomes "skill update, the plugin's update, or npx skills update". Its
checks do not change.

## Risks / Trade-offs

- **Third-party versions move between releases.** Two releases of the same source can carry
  different third-party patches. Recovery never rebuilds (it reuses the checked artifact), and the
  release job runs the exact bytes on Windows.
- **Node's security releases** need a reviewed change of the pin; the twice-monthly maintenance
  can carry it.
- **Copies installed before this change have no mark.** They are left with a line that says how to
  replace them, unless they already equal the command line's skill, which gets marked. After one
  `skill install --force` they update.
- **A Windows runner per release.** About two minutes; only the GitHub channel waits for it.
