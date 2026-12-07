## MODIFIED Requirements

### Requirement: Installing the skill into a project
`meltemi-diagrams skill install [folder] [--agent <names>] [--user] [--force]` SHALL write the skill into the folder each agent reads: `<folder>/.claude/skills/meltemi-diagrams/` for `claude`, and `<folder>/.agents/skills/meltemi-diagrams/` for `codex`, `cursor`, `copilot`, `gemini`, `windsurf`, `devin` and the generic `agents`; `--agent` SHALL take one name, `all` (every distinct folder, the default) or a comma-separated list, and may be repeated; a folder shared by several names SHALL be written once and printed once; the folder is the working one when none is given; with `--user` it SHALL write the same paths under the home folder (`~/.claude/skills`, `~/.agents/skills`) and refuse a folder argument. Each copy SHALL hold the shipped skill's files and the mark `.meltemi-skill.json` of the copy it wrote. It SHALL print `Wrote <path>` per folder written and exit 0, and SHALL write skill folders only, never an instruction file of the project. A destination folder that exists SHALL be a usage error (exit 2) naming it and writing nothing, unless `--force`, which replaces that folder only. An unknown or empty agent name SHALL be a usage error listing the eight names and `all`.

#### Scenario: Install for every agent
- **WHEN** `meltemi-diagrams skill install` runs in an empty project folder
- **THEN** `.claude/skills/meltemi-diagrams/SKILL.md` and `.agents/skills/meltemi-diagrams/SKILL.md` exist with the skill's references and examples and each folder's `.meltemi-skill.json`, exactly two `Wrote` lines are printed, nothing else is written, and the exit code is 0

#### Scenario: Install for both agents
- **WHEN** `meltemi-diagrams skill install --agent codex --agent claude` runs in an empty project folder
- **THEN** `.claude/skills/meltemi-diagrams/` and then `.agents/skills/meltemi-diagrams/` are written, in the table's order, two `Wrote` lines are printed in that order and the exit code is 0

#### Scenario: A list of agents sharing a folder
- **WHEN** `meltemi-diagrams skill install --agent codex,cursor,copilot` runs
- **THEN** `.agents/skills/meltemi-diagrams/` is written once, one `Wrote` line is printed and no `.claude` folder exists

#### Scenario: One agent, for the person
- **WHEN** `meltemi-diagrams skill install --agent gemini --user` runs
- **THEN** the skill is written under `~/.agents/skills/meltemi-diagrams/` and nothing under `~/.claude`

#### Scenario: An existing copy
- **WHEN** the skill was installed before and `skill install` runs again without `--force`
- **THEN** the exit code is 2, the message names `.claude/skills/meltemi-diagrams`, and the files are unchanged; with `--force` they are written again with a new mark and a file of the person's beside the skill stays

#### Scenario: An unknown agent
- **WHEN** `meltemi-diagrams skill install --agent cline` runs
- **THEN** the exit code is 2 and the message lists `claude`, `codex`, `cursor`, `copilot`, `gemini`, `windsurf`, `devin`, `agents` and `all`

#### Scenario: An empty name in the list
- **WHEN** `meltemi-diagrams skill install --agent claude,` runs
- **THEN** the exit code is 2, the message lists the agents and nothing is written


## ADDED Requirements

### Requirement: The mark of an installed copy
Every copy `skill install` writes SHALL hold `.meltemi-skill.json`, a JSON object with `skill` (`"meltemi-diagrams"`), `version` (the command line's version) and `fingerprint` (the copy's fingerprint when written). The repository's `.claude/skills`, `.agents/skills`, plugin and package copies SHALL hold no mark. `docs/agents.md` and its Spanish version SHALL describe the mark and the fingerprint.

#### Scenario: A fresh copy
- **WHEN** `skill install --agent claude` runs
- **THEN** the mark's `version` is the command line's and its `fingerprint` equals the fingerprint of the shipped `skills/meltemi-diagrams/` folder

#### Scenario: A mark that cannot be read
- **WHEN** a copy's `.meltemi-skill.json` is not JSON, names another skill, or has no `sha256:` fingerprint
- **THEN** the copy counts as having no mark

### Requirement: The fingerprint of a copy
A copy's fingerprint SHALL be `sha256:` and the hexadecimal SHA-256 of one line per file other than the mark, `<SHA-256 of the file's bytes with every CRLF read as LF><two spaces><path relative to the copy, with />` and a line feed, sorted by the path's UTF-8 bytes; an entry that is neither file nor folder SHALL add the line `other  <path>`.

#### Scenario: Line ends do not count
- **WHEN** a Git checkout rewrites every file of an installed copy with CRLF line ends
- **THEN** the copy's fingerprint still equals its mark's

#### Scenario: A file added to the copy
- **WHEN** the person adds `notes.md` to an installed copy
- **THEN** the copy's fingerprint differs from its mark's

### Requirement: Deciding what to do with each copy
`meltemi-diagrams skill update [folder] [--agent <names>] [--user] [--check] [--json]` SHALL look at the folders `skill install` writes for the same options and decide per copy: `current` (matches its mark and the shipped skill): none; `outdated` (matches its mark, not newer): update; `changed` (differs from its mark): leave; `newer` (matches a later mark): leave; `unmarked`: mark when it equals the shipped skill, else leave.

#### Scenario: An unchanged older copy is updated
- **WHEN** a copy was installed by 1.11.40, its files are unchanged, and `skill update` of 1.11.52 runs
- **THEN** the copy holds the shipped skill and a mark of 1.11.52, and the exit code is 0

#### Scenario: A changed copy is left
- **WHEN** the person edited `SKILL.md` of a copy installed by 1.11.40 and `skill update` runs
- **THEN** the copy is unchanged while another, unchanged copy in the same run is updated, and the exit code is 0

#### Scenario: A newer copy is not downgraded
- **WHEN** a copy's mark says 1.12.0 and the command line is 1.11.52
- **THEN** the copy is unchanged

#### Scenario: A copy without a mark
- **WHEN** a copy has no mark and its files equal the shipped skill
- **THEN** `skill update` writes the mark; had its files differed, the copy would have been left unchanged

### Requirement: Updating a copy safely
An update SHALL write the shipped skill and its mark beside the copy and then swap it in, so a failed write leaves the copy and its mark as they were. `--check` SHALL write nothing. The command SHALL exit 0 when it ran, whatever it left; 1 naming the copy when a write failed; and 2, writing nothing, for `--force`, a folder with `--user`, or an agent name `skill install` refuses.

#### Scenario: A failed swap
- **WHEN** the replacement of an outdated copy cannot be written
- **THEN** the old copy and its mark are unchanged, the message names the copy, and the exit code is 1

#### Scenario: A wrong option
- **WHEN** `skill update --force` or `skill update --agent cline` runs
- **THEN** the exit code is 2 and nothing is written

### Requirement: Reporting the copies
`skill update` SHALL print one line per copy with its path, its state and its version, naming `skill install --force` for a copy left as changed or unmarked and `npm install --global @meltemi/diagrams-cli@latest` for a newer one, or one line saying no copy is there and `skill install` writes one. `--json` SHALL print `version`, `applied` (false with `--check`) and `copies`, each with `path`, `folder`, `state`, `installed` and `action` (`none`, `update`, `mark` or `leave`).

#### Scenario: Checking first
- **WHEN** `skill update --check --json` runs where one copy is outdated
- **THEN** nothing is written, and the object has `applied: false` and that copy with `state: "outdated"` and `action: "update"`

#### Scenario: A changed copy is named
- **WHEN** `skill update` leaves a changed copy
- **THEN** its line names the copy's path and `skill install --force`

#### Scenario: No copy here
- **WHEN** `skill update` runs in a folder with no copy of the skill
- **THEN** one line says that no copy is there and that `skill install` writes one, and the exit code is 0

### Requirement: The doctor points to the update
`doctor`'s advice for a copy older than the command line SHALL name `skill update` before the plugin's update and `npx skills update`.

#### Scenario: An older copy
- **WHEN** `doctor` finds a copy of 1.10.0 and the command line is 1.11.52
- **THEN** the `skill` check warns and its fix names `skill update`
