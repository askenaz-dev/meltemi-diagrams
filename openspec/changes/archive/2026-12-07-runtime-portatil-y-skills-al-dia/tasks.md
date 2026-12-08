# Tasks: runtime-portatil-y-skills-al-dia

One commit per task, referencing `(runtime-portatil-y-skills-al-dia <task>)`, without co-author
trailers.

## 1. Change

- [x] 1.1 Proposal, design, the `windows-runtime` spec and the deltas of `agent-skill`,
  `release-packaging` and `automatic-main-releases`; `openspec validate
  runtime-portatil-y-skills-al-dia --strict`.

## 2. The runtime

- [x] 2.1 `scripts/windows-runtime.mjs` and its declarations: the Node pin and the cached, checked
  archive; the ZIP writer and reader on `node:zlib` (sorted, epoch, CRC and size checks, path
  refusals, limits); the assembly from an installed `node_modules` (pnpm's entries left out, the
  native-addon and `os`/`cpu` guards, `runtime.json` with `source` and `packages`); `check` against
  `manifest.json` and `runtime.json`; the run on Windows (`--version`, purchase project, SVG and
  PNG, skill, MCP `initialize`). Tests in `windows-runtime.test.ts`: round trip, determinism, a
  tampered archive, an escaping entry, the guards, a changed `bin.js`, a manifest without the runtime.
- [x] 2.2 `pnpm runtime:windows`: pack into a scratch folder, install hoisted for `win32`/`x64`
  without scripts, assemble, check and run; the release check's pnpm helpers move to
  `workspace.ts`. Run it on this Windows machine.

## 3. The release

- [x] 3.1 The release check assembles the runtime from its tarballs, runs it on Windows and lists
  it in the manifest.
- [x] 3.2 `windowsRuntime` in the plan for a source with `scripts/windows-runtime.mjs`; the preflight's
  twenty-two files and the fourth GitHub asset; twenty-one and three without it. Tests in
  `automatic-release`, `publication` and `recovery`.
- [x] 3.3 `release.yml`: the `windows-runtime` job between `check` and `github`, in the summary;
  `ci.yml`: `pnpm runtime:windows` on the Node 24 Windows leg. Guards in `workflows.test.ts`.

## 4. The skill

- [x] 4.1 The fingerprint and the mark, which `skill install` writes; `skill update` with
  `--check` and `--json`, the staged swap (with a short retry of Windows' transient EPERM), messages
  in English and Spanish, and `doctor`'s advice. Tests: a fresh copy, CRLF, an added file, an
  unreadable mark, the repository's copies without one; every state, a failed swap, `--user` and
  the usage errors.
- [x] 4.2 The release check's journey and the runtime's run check `skill update --check --json`
  after `skill install`.

## 5. Documentation

- [x] 5.1 `docs/cli.md`, `docs/agents.md` and their Spanish versions; `RELEASING.md` (the asset,
  the Windows job, moving the Node pin); `CONTRIBUTING.md` (CI); `getting-started.md` and its
  Spanish version (the runtime); `CHANGELOG.md`; decision 0081.

## 6. Verification

- [x] 6.1 `pnpm typecheck`, `pnpm lint`, `pnpm licenses:inventory --check`, `pnpm test`.
- [x] 6.2 `pnpm release:check` on this Windows machine: every step, the runtime run included.
  Every step passed, the runtime 102.3 MB, 19,176 files and 59 packages, and the manifest listed
  22 files.
- [x] 6.3 The pull request, with every CI check green. #45, run 47858863027, seven of seven at
  head 5f5a917.

## 7. After merge (with the owner's yes)

- [x] 7.1 The first automatic release publishes the runtime: four GitHub assets with the
  manifest's digests, and `windows-runtime` green. #45 merged as 5a1636f. On main, CI run
  47867905185 failed only in a Windows Node 22 test this change does not touch, which passed when
  that one job was re-run. Release 47884223599 then published v1.11.51 with every job green,
  `windows-runtime` included. The GitHub ZIP's 107,225,387 bytes and SHA-256 match the manifest,
  and the public download also ran on Windows.
- [x] 7.2 Archive the change.
