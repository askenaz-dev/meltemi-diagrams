## MODIFIED Requirements

### Requirement: Channels publish independently from one checked build

The system SHALL publish npm, Marketplace, Open VSX and GitHub independently after release:check,
using one artifact with source/CI provenance. When the artifact holds the Windows runtime, the
GitHub channel SHALL publish only after a Windows job has checked and run that runtime from the
artifact; npm, Marketplace and Open VSX SHALL NOT wait for it. The summary SHALL fail if any
channel or the Windows job fails.

#### Scenario: Open VSX has no token

- **WHEN** OVSX_PAT is absent
- **THEN** Open VSX explicitly fails while the other publishing jobs may complete

#### Scenario: Marketplace trusted publishing

- **WHEN** Marketplace runs
- **THEN** VSCE uses OIDC without a PAT or GitHub environment and the job can request an identity token

#### Scenario: The runtime does not start on Windows

- **WHEN** the `windows-runtime` job fails for a checked artifact
- **THEN** no GitHub release is created or completed for that version, npm, Marketplace and Open VSX
  still publish, and the summary fails naming `windows-runtime`

## ADDED Requirements

### Requirement: A source with the runtime delivers it

For a source that holds `scripts/windows-runtime.mjs`, the release plan SHALL record
`windowsRuntime: 1`, the artifact preflight SHALL require exactly twenty-two listed files (the
twenty tarballs, the versioned VSIX and `meltemi-diagrams-runtime-Windows.zip`) with their manifest
digests, and the GitHub channel SHALL upload and verify the runtime ZIP as a fourth asset.

#### Scenario: A release with the runtime

- **WHEN** a source with `scripts/windows-runtime.mjs` is delivered
- **THEN** its GitHub release has `manifest.json`, `provenance.json`, the VSIX and the runtime ZIP,
  each with the manifest's digest, and `releases/latest/download/meltemi-diagrams-runtime-Windows.zip`
  serves the runtime of the latest version

#### Scenario: An artifact missing the runtime

- **WHEN** a plan records `windowsRuntime: 1` and its artifact lists only twenty-one files
- **THEN** the preflight fails before any channel publishes

### Requirement: Earlier sources keep their assets

For a source without `scripts/windows-runtime.mjs`, the plan SHALL have no `windowsRuntime`, the
preflight SHALL keep requiring twenty-one files, the `windows-runtime` job SHALL be skipped and the
GitHub channel SHALL publish its three assets.

#### Scenario: Recovering an earlier artifact

- **WHEN** an artifact built before this change is recovered
- **THEN** its twenty-one files pass the preflight and its GitHub release gets three assets

#### Scenario: A runtime in an earlier artifact

- **WHEN** a plan without `windowsRuntime` meets an artifact that also holds a runtime ZIP
- **THEN** the preflight fails because the artifact's files differ from its checked manifest
