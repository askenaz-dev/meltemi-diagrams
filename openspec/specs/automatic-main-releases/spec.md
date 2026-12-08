# automatic-main-releases Specification

## Purpose
Every push to `main` whose CI passes becomes a release: a version taken in source order, one checked build, independent publication to npm, the Visual Studio Marketplace, Open VSX and GitHub, and a hosted deployment that never goes back to an older source.

## Requirements

### Requirement: Only successful main push CI authorizes delivery

The system SHALL validate the CI run through GitHub's API and deliver its exact SHA from the same
repository's main history. Dispatch SHALL require a CI run id and main as its workflow ref.

#### Scenario: Recovery cannot bypass CI

- **WHEN** a run is failed, pending, from a pull request, another workflow, branch or repository
- **THEN** delivery fails before version reservation, deployment or publication

#### Scenario: A source predates automatic delivery

- **WHEN** a historic CI run predating automatic-release.mjs is requested
- **THEN** delivery refuses it explicitly and points to its original release execution and artifacts

#### Scenario: A supported historical source is recovered

- **WHEN** a valid CI run from the automatic-delivery era is recovered
- **THEN** trusted delivery code from the workflow revision operates on its separate exact source checkout

### Requirement: Versions follow source order and tags are immutable

The system SHALL assign versions using stable first-parent anchors and distance, preserve the version
of an already tagged SHA, and stamp only the disposable build checkout. It SHALL reject collisions.

#### Scenario: CI finishes out of order

- **WHEN** a newer commit publishes before an older successful CI run is processed
- **THEN** the older source receives a lower version and cannot replace latest in any channel

#### Scenario: Recover a partial publication

- **WHEN** publication is retried for the same SHA
- **THEN** its tag and version are reused, existing packages remain unchanged, and missing channels proceed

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

### Requirement: npm provenance retains authentic runner identity

Publication SHALL retain the runner's GitHub SHA/ref and OIDC coordinates with provenance enabled.
New source capabilities SHALL record the product repository/SHA/tag separately in package and
release metadata, which MUST match the checked plan before any npm publication.

#### Scenario: Product source differs from workflow revision

- **WHEN** a historical CI source is published by a newer workflow revision
- **THEN** the npm signing environment retains the workflow runner's authentic SHA/ref
- **AND** product source metadata identifies the checked source without replacing signing claims

#### Scenario: Package source disagrees with its checked plan

- **WHEN** a new-format tarball has missing or different product source metadata
- **THEN** publication fails before publishing any package

#### Scenario: Recover source predating package metadata

- **WHEN** the checked source does not contain the package-source capability marker
- **THEN** recovery adds neither new package metadata nor a new release-manifest field
- **AND** source/CI provenance remains unchanged; byte-preserving recovery reuses the original artifact

### Requirement: Hosted deployment follows validated current main

The system SHALL deploy only after successful push CI and SHALL skip a source superseded by main.
CI and delivery queues SHALL preserve pending runs up to GitHub's documented 100-run queue limit.
Both Worker deployment configurations SHALL preserve the observability and invocation logging
already declared by the family's Terraform, avoiding alternating infrastructure drift.

#### Scenario: Older CI completes after a newer push

- **WHEN** deploy reaches its mutation boundary and main no longer names its source SHA
- **THEN** no migration or Worker deployment runs for that source

#### Scenario: Deploying a Worker preserves infrastructure observability

- **WHEN** delivery fills the deployment configuration with Terraform's resource identifiers
- **THEN** both cloud and publish Workers retain enabled observability, logs and invocation logs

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
