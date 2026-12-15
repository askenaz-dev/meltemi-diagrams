## MODIFIED Requirements

### Requirement: The skill ships with the command line
The CLI package SHALL ship the canonical `meltemi-diagrams` skill in `skills/meltemi-diagrams/` and the setup prompt in `agent-setup/prompt.md`. `pnpm skills:sync` SHALL update the CLI, Claude Code, Codex and public plugin copies. A test SHALL identify divergent copies. The release check SHALL identify a packaged CLI missing either entry.

#### Scenario: The CLI tarball carries both entries
- **WHEN** `pnpm release:check` inspects the packed CLI
- **THEN** it requires `skills/meltemi-diagrams/SKILL.md` and `agent-setup/prompt.md` and names either missing path

#### Scenario: The package's copy follows the canonical skill
- **WHEN** `skills/meltemi-diagrams/reference/c4.md` changes and `pnpm skills:sync` runs
- **THEN** `packages/cli/skills/meltemi-diagrams/reference/c4.md` holds the same text, and the package's `files` list `skills` and `agent-setup`

#### Scenario: A copy left behind is caught
- **WHEN** the canonical skill changes and `pnpm skills:sync` is not run
- **THEN** the skills test fails naming `packages/cli/skills/meltemi-diagrams` and the command to run

#### Scenario: The repository's agent folders
- **WHEN** `pnpm skills:sync` runs in the repository
- **THEN** `.claude/skills/meltemi-diagrams`, `.agents/skills/meltemi-diagrams`, `packages/cli/skills/meltemi-diagrams` and `plugins/meltemi-diagrams/skills/meltemi-diagrams` hold the skill, each folder's `.skills-sync.json` lists it, and no `.codex/skills/meltemi-diagrams` exists

#### Scenario: A tarball without the prompt
- **WHEN** `pnpm release:check` packs a CLI whose `files` omit `agent-setup`
- **THEN** the check fails naming `package/agent-setup/prompt.md` as missing

### Requirement: The installed skill names the installed command
The canonical skill SHALL use the installed `mdg` command in its instructions. Its commands SHALL run from the project's folder. The installed copy SHALL match the canonical skill byte for byte.

#### Scenario: Command wording in copies and examples
- **WHEN** the skill and its examples name commands
- **THEN** they use `mdg <command>`, name commands only in comments in examples, use `mdg preview` to serve the folder, keep `npx @meltemi/diagrams-cli@latest` where documented, and mention `pnpm` only in the repository-specific Before you start sentence

#### Scenario: Commands rewritten
- **WHEN** the canonical skill is read
- **THEN** its `SKILL.md` holds `mdg --version`, `mdg validate path/to/sheet.meltemi` and `mdg preview`, its `reference/cloud.md` holds `mdg login` and `mdg push`, and the only line of any file with `pnpm` is the sentence about the Meltemi Diagrams repository

#### Scenario: A repository command without a rule is caught
- **WHEN** the canonical skill gains a sentence with `pnpm gallery`
- **THEN** the skills test fails, naming the line that holds `pnpm`

#### Scenario: The installed copy is the canonical text
- **WHEN** `meltemi-diagrams skill install` writes the skill into a project
- **THEN** each file written equals the package's file byte for byte

### Requirement: The skill's front matter and size
The canonical skill SHALL declare its name, use-case description, MIT license and product version in front matter. The release script SHALL stamp the version. The skills test SHALL enforce the limits, version, required fields and description coverage. The initial instructions and validation and review steps SHALL describe the installed CLI behavior.

#### Scenario: Front matter describes the supported input
- **WHEN** the skills test validates the canonical front matter
- **THEN** it requires the name `meltemi-diagrams`, a description of at most 1,024 characters that starts with when to use the skill and names every language profile and import source, `license: MIT`, and `metadata.version` equal to `CLI_VERSION`

#### Scenario: The workflow describes the installed CLI
- **WHEN** someone opens `SKILL.md`
- **THEN** the Before you start paragraph is within 40 lines and explains `mdg --version`, the npm fallback, the repository-specific `pnpm mdg` command and the project diagram folder. It restricts cloud commands to a user's request and prohibits reading, printing, copying or committing tokens. The validation step cites `Checked 1 file: 0 errors, 0 warnings.` and the review step explains when to start `mdg preview` and how to stop it. The cloud commands appear in the linked cloud reference.

#### Scenario: The front matter
- **WHEN** the skills test reads `SKILL.md` with `CLI_VERSION` at `1.10.0`
- **THEN** it finds `name`, a `description` of at most 1,024 characters starting with "Use when", `license: MIT` and `metadata.version: 1.10.0`, the file has at most 500 lines and 32,000 bytes, and the token sentence is within its first 40 lines

#### Scenario: A description over the limit
- **WHEN** the description grows to 1,100 characters
- **THEN** the skills test fails naming the length and the limit

#### Scenario: A profile missing from the description
- **WHEN** the language gains a profile that the description does not name
- **THEN** the skills test fails naming the profile

#### Scenario: A file over the size
- **WHEN** `SKILL.md` grows to 32,400 bytes
- **THEN** the skills test fails naming the size and the limit, and a checkout with CRLF line ends measures the same size as one with LF

#### Scenario: The version left behind
- **WHEN** `pnpm release:version 1.11.0` runs
- **THEN** `SKILL.md` holds `version: 1.11.0` in its `metadata`; had it been edited by hand to another value, the skills test would fail naming `CLI_VERSION`

#### Scenario: The cloud reference
- **WHEN** the skill is read
- **THEN** `SKILL.md` names no cloud command but the sentence that they run only on request and that no token is printed, read, copied or committed, and `reference/cloud.md` holds `login`, `push`, `pull`, `review`, `publish` and `projects`

## ADDED Requirements

### Requirement: The ways to install in the agents guide
`docs/agents.md` and `docs/es/agents.md` SHALL give, in one table and one fenced block for each,
the four ways to install: the plugin for Claude Code and for Codex, the `skills` command with
`--skill meltemi-diagrams`, `mdg skill install` and the hosted prompt. For each it SHALL say what
it brings, how it updates and what it sends: the `skills` command is a third party's and sends
anonymous counts unless `DISABLE_TELEMETRY=1` is set; ours send nothing.

#### Scenario: The four ways
- **WHEN** the documentation test reads `docs/agents.md`
- **THEN** it finds `/plugin marketplace add askenaz-dev/meltemi-diagrams`, `/plugin install meltemi-diagrams@meltemi`, `codex plugin marketplace add askenaz-dev/meltemi-diagrams`, `npx skills add askenaz-dev/meltemi-diagrams --skill meltemi-diagrams` and `mdg skill install`, each in a fenced block

#### Scenario: What each brings
- **WHEN** a person reads the table
- **THEN** the Claude Code plugin's row says it brings the skill and the MCP tools for the project's folder, the Codex plugin's row the skill and the line that adds the MCP server, and the other rows the skill alone

#### Scenario: The Spanish page falls behind
- **WHEN** a command of the table changes in `docs/agents.md` and not in `docs/es/agents.md`
- **THEN** the documentation test fails naming the command and the Spanish file
