## MODIFIED Requirements

### Requirement: Release check
`pnpm release:check` SHALL build every package from clean, pack every public package into
`release/`, check every tarball (version, ranges, README, licence, every exported, `bin` and
`types` path present, no sources or tests), install the CLI from the tarballs into an empty folder
(internal packages mapped to their tarballs, never the registry's; third-party packages from the
local store when it has them, else from the registry, so that a fresh machine, a CI runner
included, can run it), run the installed command through `--version`, `init --template purchase`, `validate`,
`export` to SVG, PNG, PDF and (with FFmpeg) MP4, `build catalog`, `import` of a Mermaid file,
`skill install` and `skill update --check`, assemble the portable Windows runtime
`release/meltemi-diagrams-runtime-Windows.zip` from the same tarballs and check it (and, on Windows,
run it), package the VS Code extension, and write `release/manifest.json` with each file's name,
version, size and SHA-256, the runtime included. It SHALL exit 1 naming each failed step.

#### Scenario: Installed from tarballs
- **WHEN** `pnpm release:check` runs on the reference machine
- **THEN** the CLI installed from the tarballs validates and exports the purchase project, and the
  manifest lists the twenty npm tarballs, the `.vsix` and `meltemi-diagrams-runtime-Windows.zip`

#### Scenario: The installed skill is current
- **WHEN** the installed command line runs `skill update --check --json` right after `skill install --agent all`
- **THEN** both copies are `current` with action `none`; any other state fails the journey naming it

#### Scenario: The runtime cannot be assembled
- **WHEN** the Node archive's digest differs from the pin
- **THEN** the step "Assemble the portable Windows runtime" fails naming the digests, no runtime
  ZIP is written, and the release check exits 1
