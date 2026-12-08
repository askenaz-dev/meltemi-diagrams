# windows-runtime Specification

## Purpose
The portable Windows runtime of the command line that every release publishes: what its archive holds and what its `runtime.json` tells a launcher, how it is built from the checked tarballs and a pinned Node, and how it is checked and run on Windows before GitHub publishes it.

## Requirements

### Requirement: The runtime's files

`meltemi-diagrams-runtime-Windows.zip` SHALL hold, with no top folder, `runtime.json`; `node.exe`
and `LICENSE-Node.txt` from the pinned Node archive; `LICENSE-Meltemi-Diagrams.txt`; and
`node_modules/` with `@meltemi/diagrams-cli` installed from the checked tarballs with its production
dependencies in one flat folder. pnpm's own entries (top-level names starting with a dot, and every
`.bin`) SHALL stay out.

#### Scenario: pnpm's own files stay out

- **WHEN** the scratch install has `node_modules/.bin`, `.modules.yaml`, `.pnpm` and a nested `.bin`
- **THEN** the archive holds none of them, and holds `node.exe` and `runtime.json` at its root

### Requirement: What a launcher reads

`runtime.json` SHALL hold `schema` 1, `platform` `"win32-x64"`, `cliVersion` (the product
version), `nodeVersion`, `node` `"node.exe"`, `cli` `"node_modules/@meltemi/diagrams-cli/dist/bin.js"`,
`authoringGuide` (the command line's `skills/meltemi-diagrams/SKILL.md` under `node_modules`) and
`previewContentOnly` `true`. Every path in it SHALL be relative, `/`-separated and without `..`.

#### Scenario: Forge's launcher

- **WHEN** the runtime of version 1.11.52 is extracted into a folder `diagrams`
- **THEN** `runtime.json` names `node.exe` and the command line's `dist/bin.js`, both exist under
  `diagrams`, `previewContentOnly` is `true` and `cliVersion` is `1.11.52`

#### Scenario: A path that escapes

- **WHEN** the check reads a `runtime.json` whose `cli` is `../bin.js`
- **THEN** it fails naming the field

### Requirement: What the runtime records

`runtime.json` SHALL hold `sha256` with the digests of `node.exe`, `cli` and `authoringGuide`;
`packages`, each installed package's `name`, `version` and `license`, sorted by name then version;
and, when the command line's tarball carries `meltemiRelease`, `source` with its `repository`, `sha`
and `tag`.

#### Scenario: The source of a release

- **WHEN** the release assembles the runtime from tarballs stamped with the source `v1.11.52`
- **THEN** `source` holds that repository, SHA and tag; a local build from unstamped tarballs has
  no `source`

### Requirement: A pinned and checked Node

The runtime SHALL take `node.exe` and `LICENSE` from `node-v<version>-win-x64.zip` of the Node
version pinned in `scripts/windows-runtime.mjs` with its SHA-256. The archive SHALL come from
`https://nodejs.org/dist/v<version>/` or the cache `node_modules/.cache/meltemi-diagrams-runtime/`,
and SHALL be refused, writing nothing, when its digest differs from the pin.

#### Scenario: A tampered archive

- **WHEN** the cached Node archive's bytes differ from the pinned digest
- **THEN** the assembly fails naming the archive, the pinned digest and the digest found, and no
  runtime ZIP is written

### Requirement: Only portable dependencies

The assembly SHALL fail, naming the package, when a file of `node_modules` ends in `.node`, or a
package's `package.json` declares `os` without `win32` or `cpu` without `x64`. The scratch install
SHALL run no install script and SHALL resolve platform-specific optional packages for `win32`/`x64`.

#### Scenario: A native addon

- **WHEN** a dependency of the command line ships `build/Release/addon.node`
- **THEN** the assembly fails naming that package and the file, and writes no ZIP

#### Scenario: A package for another system

- **WHEN** an installed package declares `"os": ["linux"]`
- **THEN** the assembly fails naming the package and its `os`

### Requirement: A deterministic archive

The ZIP SHALL list its entries sorted by path with UTF-8 names, each deflated when that makes it
smaller, with every time stamp from `SOURCE_DATE_EPOCH` (1980-01-01 when it is unset), written with
`node:zlib` and no other library. The same inputs and epoch SHALL give the same bytes. More than
65,535 entries or 4 GiB SHALL fail the assembly.

#### Scenario: Twice the same

- **WHEN** the runtime is assembled twice from the same tarballs, Node archive and epoch
- **THEN** the two ZIPs are byte for byte equal

#### Scenario: Too many entries

- **WHEN** an archive would hold 65,536 entries
- **THEN** the assembly fails naming the limit

### Requirement: A safe archive reader

Reading a ZIP SHALL accept stored and deflated entries, check each entry's CRC-32 and size, and
refuse an absolute path, a `..` segment, a backslash or a duplicate name before writing any file.

#### Scenario: An escaping entry

- **WHEN** an archive holds `../evil.txt`
- **THEN** extraction fails naming the entry and writes no file

#### Scenario: A damaged entry

- **WHEN** an entry's bytes do not match its CRC-32
- **THEN** reading fails naming the entry

### Requirement: Checking the runtime

`node scripts/windows-runtime.mjs check <folder>` SHALL check that the folder's `manifest.json`
lists `meltemi-diagrams-runtime-Windows.zip` with the ZIP's size and SHA-256, that `runtime.json`
has every field above with the manifest's version, and that the files `sha256` names have those
digests. It SHALL exit 1 naming the first problem.

#### Scenario: A changed command line

- **WHEN** a byte of `node_modules/@meltemi/diagrams-cli/dist/bin.js` differs from `runtime.json`'s digest
- **THEN** the check fails naming that path

#### Scenario: A manifest without the runtime

- **WHEN** `manifest.json` does not list the runtime ZIP
- **THEN** the check fails naming the ZIP

### Requirement: Running the runtime on Windows

On Windows the check SHALL extract the ZIP to an empty scratch folder and run its `node.exe` with
`cli` through `--version`, `init --template purchase`, `validate`, `export` to SVG and PNG,
`skill install`, `skill update --check --json` (every copy `current`) and `mcp --folder --port 0
--preview-content-only` until it answers `initialize`. Elsewhere it SHALL check without running and
say so.

#### Scenario: The runtime starts on Windows

- **WHEN** the check runs on a Windows machine with Edge
- **THEN** the runtime's `node.exe` prints the version, validates and exports the purchase project
  to SVG and PNG, installs the skill, and its MCP server answers `initialize` with `meltemi-diagrams`
  and the version

#### Scenario: A step fails

- **WHEN** the runtime's `validate` reports an error
- **THEN** the check exits 1 naming `validate` and its output

### Requirement: Built on its own and in every pull request

`pnpm runtime:windows [--out <folder>]` SHALL pack the public packages into a scratch folder,
assemble the runtime from them into the folder (a scratch one by default), check it and, on
Windows, run it, exiting 1 naming the failed step. CI's `Node 24 on windows-latest` leg SHALL run
it after `pnpm build`.

#### Scenario: A pull request that breaks the runtime

- **WHEN** a change makes the runtime's `node.exe` fail `validate`
- **THEN** the `Node 24 on windows-latest` check of the pull request fails at `pnpm runtime:windows`
