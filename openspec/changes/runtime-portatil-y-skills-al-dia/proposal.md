# runtime-portatil-y-skills-al-dia

## Why

The Meltemi family is making every installed piece say when a newer release exists and update
with one gesture (the IDE's umbrella change `actualizacion-de-la-familia`, its tasks 3.1 and 3.2,
designs D5 and D6). Two pieces of that plan live here:

- **The Forge bundle carries a Diagrams runtime assembled by hand.** It is a folder with Node's
  `node.exe`, the command line's production `node_modules` and a `runtime.json` that names them,
  built once from a local branch with no script. Nobody can rebuild it, check it against a release,
  or update it. Forge's next change builds its bundle in CI from published releases, so the
  runtime has to be a published, checked asset of every Diagrams release.
- **An installed copy of the skill cannot tell it is old, nor whether someone changed it.**
  `skill install` copies the skill into a project; the only way to bring a newer one is `--force`,
  which also overwrites what the person edited. The owner decided that skills are adopted per
  project, asking, and that a copy the person changed is named and left alone.

## What Changes

- **A portable Windows runtime in every release.** The release check assembles
  `meltemi-diagrams-runtime-Windows.zip` from the same checked tarballs npm receives: Node's
  `node.exe` (a pinned version whose archive digest is in the source), the command line installed
  with its production dependencies in a flat `node_modules`, the licences, and a generated
  `runtime.json` that keeps the fields Forge's launcher reads (`node`, `cli`, `previewContentOnly`).
  It is listed in `release/manifest.json` with its size and SHA-256, carries the release's source
  in `runtime.json`, and is published as a GitHub release asset after a Windows job runs those very
  bytes. `pnpm runtime:windows` builds and runs it on its own, and CI's Windows leg runs it on every
  pull request.
- **A mark on every installed skill, and `skill update`.** `skill install` writes
  `.meltemi-skill.json` into each copy, with the skill's version and a fingerprint of the files it
  wrote. `skill update [folder]` replaces only the copies whose files still match their mark and
  that are older than the command line, names the copies that were changed and leaves them, never
  replaces a newer copy, and with `--check` reports without writing; `--json` gives the same report
  to a program (the IDE's updater).
- `doctor`'s advice for an older copy names `skill update`.

## Capabilities

### New Capabilities

- `windows-runtime`: the portable Windows runtime asset, its contents and `runtime.json`, how it
  is built, checked and published with every release.

### Modified Capabilities

- `agent-skill`: `skill install` writes the mark; `skill update` keeps unchanged copies current.
- `release-packaging`: the release check assembles the runtime and lists it in the manifest.
- `automatic-main-releases`: the GitHub channel publishes the runtime after a Windows job has run
  it; recovery of a source that predates the runtime expects none.

## Non-goals

- Building and publishing the Forge bundle, its `bundle.json` and its update in place: Forge's
  change `paquete-que-se-actualiza`.
- Telling the person a newer skill or runtime exists and running the update for them: the IDE's
  change `actualizar-desde-el-cliente` (and its block 5 for Forge bundles).
- Runtimes for macOS or Linux: Forge is a Windows bundle; the umbrella asks for Windows only.
- Updating plugin copies of the skill (the Claude Code and Codex marketplaces, the `skills`
  command): their stores update them.

## Impact

This is a post-1.0 change outside `docs/roadmap-1.0.md`, part of the family's
`actualizacion-de-la-familia`.

- `scripts/windows-runtime.mjs` (new): the pinned Node archive, the ZIP reader and writer, the
  assembly, the checks and the run on Windows.
- `packages/acceptance/src/release-check.ts`: a step that assembles the runtime, and on Windows a
  step that runs it; the manifest lists it; the installed journey checks `skill update`.
- `scripts/automatic-release.mjs`, `scripts/preflight-release.mjs`, `scripts/publish-github.mjs`:
  the runtime capability of a source, the artifact's 22 files and the fourth GitHub asset.
- `.github/workflows/release.yml`: a `windows-runtime` job between the check and GitHub.
- `.github/workflows/ci.yml`: the Windows Node 24 leg runs `pnpm runtime:windows`.
- `packages/cli/src/skill-command.ts`, its messages and `doctor-command.ts`.
- Documentation: `docs/cli.md`, `docs/agents.md` and their Spanish versions, `RELEASING.md`,
  `CONTRIBUTING.md`, `CHANGELOG.md`, decision 0081.
- No new dependency: the ZIP is written and read with `node:zlib`.
