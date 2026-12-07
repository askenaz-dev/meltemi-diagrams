# 0081 — A portable Windows runtime in every release, and marked copies of the skill

## Context

The Meltemi family is making every installed piece say when a newer release exists and update
with one gesture (the IDE's umbrella change `actualizacion-de-la-familia`, designs D5 and D6).
Meltemi Forge ships a folder with Node's `node.exe`, the command line's production `node_modules`
and a `runtime.json`, assembled once by hand from a local branch: nobody could rebuild it or check
it against a release. Forge's next change builds its bundle in CI from published releases, so this
runtime has to be a release asset. Separately, `skill install` copied the skill into a project with
no record of what it wrote, so a newer skill could only arrive through `--force`, which also
overwrote what the person had changed. The owner decided that skills are adopted per project,
asking, and that a changed copy is named and left.

## Decision

- **The release check assembles `meltemi-diagrams-runtime-Windows.zip`** from the checked tarballs:
  the command line installed with pnpm's hoisted linker for `win32`/`x64` and no install scripts,
  Node's `node.exe` and licence from an archive whose version (24.23.0) and SHA-256 are pinned in
  `scripts/windows-runtime.mjs`, and a `runtime.json` that keeps the fields Forge's launcher reads
  (`node`, `cli`, `previewContentOnly`) and adds the source, three digests and every package with
  its licence. No top folder; entries sorted and stamped with `SOURCE_DATE_EPOCH`; written and read
  with `node:zlib`. A native addon or a package for another system fails the build.
- **It is the fourth GitHub asset** of a source that holds `scripts/windows-runtime.mjs`, listed in
  the manifest. A `windows-runtime` job runs those exact bytes on Windows (version, purchase
  project, SVG and PNG, skill, MCP `initialize`) before the GitHub job publishes; npm and the
  galleries do not wait. Every pull request runs `pnpm runtime:windows` on Windows with Node 24.
- **Every copy `skill install` writes holds `.meltemi-skill.json`**: the skill, the command line's
  version and the copy's fingerprint, a SHA-256 over one `<digest>  <path>` line per file, sorted,
  with CRLF read as LF. **`skill update`** replaces a copy whose files match its mark and that is
  older than the command line, through a copy written beside it and swapped in; it names and leaves a
  changed copy, leaves a newer one, marks an unmarked copy equal to this version's skill, and with
  `--check` and `--json` reports to a program without writing.

## Alternatives considered

- **`pnpm deploy` from the workspace**, as the hand-made folder did: the lockfile's versions, but
  files copied from package folders rather than the published tarballs, and a second packing logic.
- **Building the runtime on a Windows runner** in the release: a second artifact beside the one
  checked build every channel uses.
- **Reading Node's `SHASUMS256.txt` at build time**, or verifying its signature in CI: an unreviewed
  moving target, or a keyring to maintain, for no guarantee over a pin reviewed with its signature.
- **`yazl` or the system's `zip`**: a dependency of delivery scripts that run with no `node_modules`,
  or archives that differ between Windows and Linux runners.
- **A mark beside the copy, or only a version**: another file in the agents' skills folder that does
  not move with the copy, or no way to tell a changed copy from an old one.
- **`skill update` asking before each copy**: the IDE asks before it runs the command, and agents run
  commands without a terminal; running it is the consent.

## Consequences

- Forge can build its bundle from releases only, and its launcher reads the new `runtime.json`
  unchanged. The IDE can read a mark without Node, or run `skill update --check --json`.
- Two releases of one source can carry different third-party patches, as npm users get them; the
  runtime lists them and recovery never rebuilds.
- Node's security releases need a reviewed change of the pin.
- Copies installed before marks existed are left with a line that says how to replace them, unless
  they equal the command line's skill; after one `skill install --force` they update.
- A release spends a Windows runner for about two minutes, and every pull request a few minutes of
  its Windows Node 24 leg.
