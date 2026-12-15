# agent-skill Specification

## Purpose
The `meltemi-diagrams` skill for coding agents ships with the command line, `skill install` writes it into a project or the person's folders for Claude Code and Codex with the installed command's names, and the documentation tells people how to use it.

## Requirements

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

### Requirement: Documentation for agents
`docs/agents.md` and `docs/es/agents.md` SHALL hold the one-line prompt in a fenced block, the address `https://diagrams.meltemi.dev/agent-setup/prompt.md` and the page `https://diagrams.meltemi.dev/agent-setup/`, `skill prompt` for an agent without web access, what the skill teaches, how to install it with `skill install` (the agents table: name, agent, folder; the list; `--user`; `--force`; `npm install --global @meltemi/diagrams-cli`; and `npx @meltemi/diagrams-cli@latest skill install --agent <names>` where the command is not installed), by hand from the package's `skills/` folder, what the agent proves and must never do, and how to ask an agent to draw; `docs/cli.md` and its Spanish copy SHALL document `skill install` with the agents and `skill prompt`; `docs/web-app.md` and its Spanish copy SHALL list `agent-setup/` among what the build writes and the About dialog's link; the README's "For agents" section in both languages and the documentation index SHALL link the page and the hosted address; `docs/agents.md` SHALL be in the docs test's translated list; a test SHALL fail when the one-line prompt of the docs differs from the agent-setup page's.

#### Scenario: The page is reachable
- **WHEN** the documentation's link check runs
- **THEN** `docs/agents.md` is linked from `docs/README.md` and the README, and every link and anchor in it resolves

#### Scenario: A missing Spanish page
- **WHEN** `docs/agents.md` exists without `docs/es/agents.md`
- **THEN** the localized documentation test fails naming `docs/es/agents.md`

#### Scenario: The one-liner drifts
- **WHEN** a word of the one-line prompt changes in `docs/agents.md` and not in `packages/playground/agent-setup/en.html`
- **THEN** the agent-setup test fails naming the two files

### Requirement: The agent setup prompt
The `@meltemi/diagrams-cli` package SHALL hold `agent-setup/prompt.md` (listed in its `files`), an English text of 500 to 1,000 words addressed to a coding agent, with the sections `# Set up Meltemi Diagrams for a coding agent`, `## What Meltemi Diagrams is`, `## Before you start`, `## Install the skill`, `## Prove it`, `## Never` and `## Next`, in that order. It SHALL tell the agent to check terminal access (and to hand the person the commands and stop when it has none), Node 22.12 or later (when it is missing or older, to tell the person and stop), the command line's version with `npx @meltemi/diagrams-cli@latest --version` or `mdg --version` (1.10.0 or later; when it is older, to tell the person that the published command line is older than the prompt needs and stop) and select the current agent by default, with other agents only on explicit request and no preliminary question about which agents the person uses; to use the selected project or the containing repository root without installing in sibling repositories, asking for a project folder only when a container holds several repositories and none is selected; to install with `npx @meltemi/diagrams-cli@latest skill install --agent <names>` in the project's root, reusing a usable copy already there and using `--user` and `--force` only when asked; to prove it with a sequence diagram of one real flow under `diagrams/` (at most six participants and twelve messages), choosing the flow without asking, or `init --template sequence` in a temporary folder and only its `diagrams/sign-in.meltemi` copied to the project when there is no suitable flow, with unused source and SVG filenames and no generated project configuration copied, validated until the last line reads `Checked 1 file: 0 errors, 0 warnings.` and exported to SVG whose path it reports with that line, without pausing after version checks or installation to ask whether to continue, reporting concrete blockers instead of claiming success, with `mdg preview` only when asked; and never to print, read, copy or commit a token (`mdg_…`), run `login`, `push`, `pull`, `publish` or any cloud command unasked, commit, stage or change the project's configuration, CI or instruction files beyond the skill folders without asking, add `--force` or `--user` unasked, install or download Node or any other tool, draw a picture by hand, edit an exported SVG or retype a Mermaid or PlantUML source. The text SHALL name no `pnpm` command and no `.codex` folder. `meltemi-diagrams skill prompt` SHALL print the file to stdout byte for byte and exit 0; `skill prompt` with any argument SHALL be a usage error (exit 2). The playground build SHALL copy the file unchanged to `dist/agent-setup/prompt.md`.

#### Scenario: The command prints the prompt
- **WHEN** `meltemi-diagrams skill prompt` runs
- **THEN** stdout is exactly the text of `packages/cli/agent-setup/prompt.md` and the exit code is 0

#### Scenario: The prompt has its sections and rules
- **WHEN** the prompt test reads `packages/cli/agent-setup/prompt.md`
- **THEN** the seven headings are found in order, the text holds `Checked 1 file: 0 errors, 0 warnings.`, `npx @meltemi/diagrams-cli@latest skill install`, `1.10.0`, `Node 22.12`, `If it is missing or older`, `--template sequence` and each never-rule, holds no `pnpm` and no `.codex`, and has 500 to 1,000 words

#### Scenario: A rule removed is caught
- **WHEN** the sentence about tokens (`mdg_…`) is removed from the prompt
- **THEN** the prompt test fails naming the missing rule

#### Scenario: An argument to `skill prompt`
- **WHEN** `meltemi-diagrams skill prompt es` runs
- **THEN** the exit code is 2 and the message says `skill prompt` takes no argument

#### Scenario: The hosted copy
- **WHEN** `pnpm playground:build` runs
- **THEN** `dist/agent-setup/prompt.md` is byte for byte the package's `agent-setup/prompt.md`

#### Scenario: The current agent is enough
- **WHEN** the person pastes the setup prompt into Codex without naming other agents
- **THEN** the prompt directs Codex to use `--agent codex` in the selected project and continue through a chosen example, validation and SVG export without asking which agents or flow to use

#### Scenario: No project is selected among several repositories
- **WHEN** the working folder contains several repositories and the person has not selected one
- **THEN** the prompt directs the agent to ask which project folder to use and not install across sibling repositories

#### Scenario: An existing skill or no suitable flow
- **WHEN** a usable skill already exists, or no suitable project flow is available
- **THEN** the prompt directs the agent to reuse the skill, generate the sequence template in a temporary folder if needed, copy only its source to an unused project filename and validate and export without overwriting files or changing project configuration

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

### Requirement: The MCP in the skill and the agents guide
The skill SHALL carry a reference `mcp.md` that says how an agent connects to the endpoint
(`codex mcp add`, `codex mcp login`, or a `mdg_` token through `bearer_token_env_var`), lists
the tools and states the workflow: read, write with `ifRevision`, validate, preview, then
`open_url`; an `idempotencyKey` per change; never saying an email was sent; never printing a
token or a link that grants access. `docs/agents.md` SHALL say the same for people.

#### Scenario: The reference is synced
- **WHEN** `pnpm skills:sync` runs
- **THEN** `.claude/skills/meltemi-diagrams/reference/mcp.md` and `.agents/skills/meltemi-diagrams/reference/mcp.md` equal `skills/meltemi-diagrams/reference/mcp.md`

#### Scenario: The size rule still holds
- **WHEN** the skill's front matter and size test runs
- **THEN** `SKILL.md` stays under its limit and names the new reference

#### Scenario: A tool missing from the reference
- **WHEN** the endpoint's catalogue has a tool the reference does not name
- **THEN** the skill test fails naming the tool

### Requirement: Installable local diagramming plugins
The local distribution SHALL include genuine Claude Code and Codex plugin bundles containing supported client manifests, an MCP-first Meltemi skill with canonical references/examples and native Streamable HTTP configuration for the local endpoint without authentication. Installing only a skill or only an MCP URL SHALL NOT count as complete plugin setup.

#### Scenario: Complete package
- **WHEN** each client bundle is inspected and installed
- **THEN** it has the plugin identity, diagramming instructions/references and native local MCP entry, with no host Node, token or separate MCP process required

#### Scenario: Incomplete or drifting package
- **WHEN** a bundle lacks a manifest, MCP entry, skill/reference or differs from its canonical generated content
- **THEN** package validation fails before distribution

### Requirement: Local setup material matches the instance
The local app SHALL serve its install prompt, metadata and complete client plugin bundles under `/agent-setup/local/`. Metadata SHALL identify product version/revision, configured origin/MCP URL, default project/open URL, bundle URLs and hashes. Setup downloads SHALL require no external registry after image build.

#### Scenario: Read and install offline
- **WHEN** the agent fetches local setup metadata and its matching bundle with external egress blocked
- **THEN** the files are complete, match the running version/hash and point to this instance's host-visible endpoint

#### Scenario: Invalid bundle
- **WHEN** a bundle hash mismatches or an archive path escapes the installation destination
- **THEN** installation refuses it without altering existing client configuration

### Requirement: Setup prompt installs plugin and MCP
The local setup prompt SHALL detect the client, retrieve its bundle, use the supported local installation/registration mechanism and preserve unrelated configuration/approvals. It SHALL install both plugin and MCP rather than asking the person to assemble config. Repeating identical setup SHALL reuse it without duplicates; conflicting registrations SHALL be reported without silent replacement.

#### Scenario: Clean client setup
- **WHEN** the person gives the local prompt to an installed Claude Code or Codex client without Meltemi configured
- **THEN** the agent performs the supported plugin/MCP setup from local material without login, credential creation or manual token/config copying

#### Scenario: Repeat or conflict
- **WHEN** setup finds an identical plugin/endpoint or a conflicting Meltemi registration
- **THEN** it reuses the identical setup without duplicates or reports the conflict while preserving it and unrelated configuration

### Requirement: Verify activation before diagramming
Setup SHALL verify installed/enabled plugin state and actual native MCP tool availability before declaring success. If the client requires native trust, reload or a new session, instructions SHALL preserve the selected project and provide the exact continuation. Ad-hoc HTTP calls SHALL NOT be reported as plugin activation.

#### Scenario: Tools active
- **WHEN** the installed plugin's MCP is loaded in the supported client
- **THEN** setup verifies native initialization/tool discovery without credentials and starts the shared-project workflow

#### Scenario: Activation still pending
- **WHEN** installation succeeds but tools are unavailable until a client interaction/reload
- **THEN** it reports the required action and continuation accurately, without claiming active diagramming or repeating installation

### Requirement: Agentic diagramming in the local editor
The local plugin SHALL use the indicated project through MCP: read source/revision, write with revision/idempotency protection, validate, inspect a preview and return the editor URL. It SHALL treat subsequent canvas changes as source to read and preserve. It SHALL NOT substitute host-only diagram files or another preview/MCP server for joint editing.

#### Scenario: First joint diagram
- **WHEN** the plugin is active after the install prompt
- **THEN** it creates or edits a valid diagram in the indicated project, previews it and returns its local URL; a human canvas edit is visible in its next read

#### Scenario: Invalid source or moved revision
- **WHEN** validation fails or another participant changed the source revision
- **THEN** the plugin follows the shared diagnostic/conflict workflow before another write and preserves newer human changes

### Requirement: Agentic story authoring workflow
The skill SHALL teach creating, editing, reordering and deleting stories and scenes through source while preserving unrelated blocks, ids and comments. It SHALL require revision-safe writes, conflict re-read/merge, whole-project validation, compiled timeline inspection and previews at multiple meaningful instants before claiming a story is verified.

#### Scenario: A complete authoring recipe
- **WHEN** an agent follows the skill to add a story to an existing project
- **THEN** it reads current source, writes with revision and idempotency protection, validates the project, inspects compiled timing and reviews scene boundaries and an action midpoint

#### Scenario: A concurrent change
- **WHEN** the write is refused because a person changed the project
- **THEN** the skill directs the agent to read again and merge rather than restore the old complete file

### Requirement: Story timing and snapshot semantics
The skill SHALL explain transition plus sequential timing, parallel maxima and final holds, with an imported-view example and explicit transitions. It SHALL distinguish whole-project versions from revision-pinned story undo, and static preview samples from continuous playback verification.

#### Scenario: A scene duration
- **WHEN** a scene has a 500 ms transition, parallel actions of 1 s and 2 s, and a 1 s ending hold
- **THEN** the guide explains a 3500 ms total and uses inspection to obtain the engine's timing

### Requirement: Effects on a diagram or a story
The skill SHALL tell the two forms of motion apart by what the person asks for, in the workflow of
`SKILL.md` with a short example of each: animating an arrow or the diagram is `animate` on the
existing diagram's relations and adds no `story`; showing a flow step by step is a `story` of
scenes, times and actions. It SHALL say how each is checked, and the language, stories and MCP
references SHALL state the same rule.

#### Scenario: Animate the arrows of a diagram
- **WHEN** an agent following the skill is asked to "animate the arrows of this diagram"
- **THEN** it writes `animate` statements for the relations of the existing diagram, adds no story, and checks the effects on the diagram itself

#### Scenario: Show the flow step by step
- **WHEN** an agent following the skill is asked to "show me the flow step by step"
- **THEN** it writes a `story` with scenes, times and actions for the diagram and checks its timeline and scene frames

#### Scenario: An anonymous relation
- **WHEN** the arrow to animate has no id
- **THEN** the skill directs the agent to name it with `as <id>` and target that id, changing nothing else of the relation

#### Scenario: How each is checked
- **WHEN** the skill is read for the check of each form
- **THEN** effects are checked in the diagram's ordinary view with frames at two instants (`preview` with `at` and no `story`, or `export --at`), and a story with its compiled timeline and frames of its scenes

#### Scenario: The rule is where each form is read
- **WHEN** the skills test reads `SKILL.md` and the `language.md`, `stories.md` and `mcp.md` references
- **THEN** each states which request asks for effects and which for a story, and `SKILL.md` keeps its size rule

### Requirement: Code notes in the skill
The skill's references for flow diagrams, free compositions, sequence diagrams and C4 views SHALL teach that `style <note> { textFormat code }` draws a note as a code block, that the label holds the fragment with `\n`, `\t`, `\"` and `\\` and its spaces as they are, and that Markdown fences, no-break spaces and a hand-set monospace `font` are not how code is written. Its language reference SHALL list `textFormat`, and its themes reference `code` and `codeText`.

#### Scenario: An agent draws a snippet
- **WHEN** an agent with the skill is asked to add the body of a function beside a component of a flow sheet
- **THEN** it writes a `note` whose label is the body with `\n` and its indentation and a `style` with `textFormat code`, and writes no Markdown fence, no no-break space and no `font` for it

#### Scenario: A reference that misses the property
- **WHEN** `textFormat` is a style property of the language and the skill's language reference does not name it
- **THEN** the skill test fails naming the property

#### Scenario: The size rule still holds
- **WHEN** the skill's front matter and size test runs
- **THEN** `SKILL.md` stays under its limit

### Requirement: Checking a code note as an agent
The skill SHALL say that a code block is as wide as its longest line, so long lines are shortened or the note is given a `fontSize`, and that the block is checked in the export or, through the MCP, in the `preview` image. `docs/agents.md` and `docs/es/agents.md` SHALL say the same for people, and the copies under `.claude/skills/` and `.agents/skills/` SHALL equal `skills/` after `pnpm skills:sync`.

#### Scenario: Checked in the preview
- **WHEN** an agent connected to the MCP writes a code note and calls `preview`
- **THEN** the image shows the block with its indentation, and the skill told the agent to look for it there

#### Scenario: The references are synced
- **WHEN** `pnpm skills:sync` runs after the references change
- **THEN** the copies under `.claude/skills/meltemi-diagrams/` and `.agents/skills/meltemi-diagrams/` equal `skills/meltemi-diagrams/`

#### Scenario: A missing Spanish paragraph
- **WHEN** `docs/agents.md` describes code notes and `docs/es/agents.md` does not
- **THEN** the localized documentation test fails naming the Spanish page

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

### Requirement: A setup for every project
`docs/agents.md` and its Spanish copy SHALL hold a second one-line prompt that installs the skill
with `skill install --user --agent <names>`. The setup prompt SHALL say what `--user` writes, that
a `--user` install outside any project draws its proof in a new temporary folder, and that
`mdg skill update`, with `--user`, updates a copy.

#### Scenario: The prompt for every project
- **WHEN** the person pastes the every-project prompt into Claude Code in a repository
- **THEN** the setup directs `skill install --user --agent claude`, writing `~/.claude/skills/meltemi-diagrams/` and no skill folder in the repository, and draws the proof in that repository

#### Scenario: Outside any project
- **WHEN** the every-project prompt is pasted in a folder that is no project
- **THEN** the setup directs the proof to a new temporary folder and its path to be reported

#### Scenario: The prompt's rules
- **WHEN** the prompt test reads `packages/cli/agent-setup/prompt.md`
- **THEN** it finds the user folders, the temporary folder rule and `mdg skill update` with `--user`, `--user` still in the Never section, and 500 to 1,000 words

#### Scenario: The guides agree with the page
- **WHEN** the agent-setup test reads both pages and `docs/agents.md`
- **THEN** the every-project prompt is a fenced block of the guide and the same in both pages

### Requirement: Choosing the profile from the request
`SKILL.md` SHALL hold, in its workflow, a table from what the person wants to show to the profile
that draws it, with its reference and an example, and one row or more for each profile of the
language. It SHALL say when not to draw, because a table or a sentence says the same, and that the
agent states its plan in one line (profile, layout mode, theme and what it leaves out) and
continues without waiting for an answer.

#### Scenario: Messages over time
- **WHEN** an agent following the skill is asked for "the calls between the app, the API and the bank when a payment is declined"
- **THEN** it chooses `sequence`, says so in one line with what it leaves out, and writes the sheet without asking which profile to use

#### Scenario: Every profile has a row
- **WHEN** the skills test reads the table of `SKILL.md`
- **THEN** each of `flow`, `sequence`, `c4`, `free` and `gantt` is the profile of a row whose reference or example path exists in the skill

#### Scenario: A profile without a row is caught
- **WHEN** the language gains a profile that no row of the table names
- **THEN** the skills test fails naming the profile

#### Scenario: A list is not a diagram
- **WHEN** an agent following the skill is asked to "diagram" five services with their owner and their language, and no relation between them
- **THEN** the skill directs it to answer with a table and to offer a diagram of how the services relate

### Requirement: The design reference
The skill SHALL carry `reference/design.md`, listed under Reference in `SKILL.md`, with the
sections `## Focus`, `## Density`, `## Colour`, `## Text`, `## Arrangement`, `## What to avoid` and
`## Before you deliver`, in that order. Each rule SHALL name the statement of the language that
applies it, and every fenced `.meltemi` example in it SHALL validate without diagnostics.

#### Scenario: The sections
- **WHEN** the skills test reads `reference/design.md`
- **THEN** the seven headings are found in order and `SKILL.md` links the file under Reference

#### Scenario: The copies
- **WHEN** `pnpm skills:sync` runs
- **THEN** every copy of the skill holds `reference/design.md` with the canonical text

#### Scenario: An example that stops validating is caught
- **WHEN** a fenced example of `reference/design.md` gains a diagnostic
- **THEN** the skills test fails naming the example and the diagnostic's code

### Requirement: Focus and colour in the design reference
`reference/design.md` SHALL state that the accent marks the one or two elements a reader should
see first and that every other element keeps the theme's default style; that colours standing for
categories need a legend of `tag` elements, and that a colour without a meaning is removed; and
that dashed lines keep one meaning in a sheet.

#### Scenario: Five boxes to highlight
- **WHEN** an agent following the reference wants to highlight five boxes of a sheet as important
- **THEN** the reference directs it to choose the one or two that carry the message and to leave the others in the default style

#### Scenario: Colours by team
- **WHEN** the boxes of a sheet are coloured by the team that owns them
- **THEN** the reference directs the agent to add a row of `tag` elements with each colour and its team

### Requirement: Density in the design reference
`reference/design.md` SHALL state that a sheet reads at a glance with up to twelve boxes, that one
with more is organised in groups, and that one with more than thirty is split into an overview of
its groups and a detail sheet for each, joined by links, or into C4 views of one model. It SHALL
give a removal test to run before delivery: each box, arrow and label is removed unless a reader
would miss it.

#### Scenario: Thirty-four components
- **WHEN** an agent following the reference is asked to draw a platform of thirty-four components
- **THEN** it writes an overview of the groups and a detail sheet for each group, joined by links, or the views of a C4 model, and no single sheet of thirty-four boxes

#### Scenario: Two boxes that always go together
- **WHEN** two boxes of a sheet have the same neighbours and the same arrows
- **THEN** the removal test directs the agent to draw them as one box

#### Scenario: A system of twenty components
- **WHEN** an agent following the reference is asked to draw a system of twenty components
- **THEN** it keeps them in one sheet, inside groups, and splits nothing

### Requirement: Looking at the drawing before delivering
The skill's review step SHALL have the agent look at a picture and never at the text of an SVG: a
PNG exported to a temporary folder, or `preview` through MCP. It SHALL list the defects to look
for, have the agent name the ones it found and fixed or say why each does not apply, restructure
before moving coordinates, and stop after two rounds. With no browser and no MCP, the agent SHALL
say that the sheet was validated and not looked at.

#### Scenario: With the command line
- **WHEN** an agent following the skill has a sheet without diagnostics and a browser is installed
- **THEN** it exports a PNG to a temporary folder, reads the picture, names what it found and fixed, and leaves in the project only the export the person asked for

#### Scenario: Through MCP
- **WHEN** the agent works through the MCP tools
- **THEN** it looks at the picture that `preview` returns and reports in the same way

#### Scenario: Nothing to look with
- **WHEN** no browser is installed and no MCP tool is available
- **THEN** the agent reports that the sheet was validated and not looked at, and does not say that it reviewed the drawing

#### Scenario: The defects are named
- **WHEN** the skills test reads the review step of `SKILL.md`
- **THEN** it finds cut or overlapping text, a label away from its arrow, an arrow through a box it does not join, uneven gaps between peers, a crowded part beside an empty one and text too small to read

### Requirement: A theme from a brand
`reference/themes.md` SHALL hold a section on making a theme from a brand: the sources it takes (a
website the agent reads with its own tools, a tokens file, colours the person gives), the token
each value becomes, the bundled family nearest to each font, a `theme` block that extends a
built-in theme in a file of the project, and a report of each value used and each approximated.
The agent SHALL NOT make it the project's default theme unless asked.

#### Scenario: From a website
- **WHEN** an agent following the reference is asked to draw a sheet "in the colours of" a website
- **THEN** it writes a `theme` block that extends a built-in theme, uses it in the sheet it was asked for, and reports which colour became which token and which font was replaced by which bundled family

#### Scenario: A brand colour that cannot be read
- **WHEN** the brand's colour as the fill of tags gives `layout.low-contrast` with the text over it
- **THEN** the reference directs the agent to keep the brand's colour for the fill and to choose a text colour that passes, and to say so in its report

#### Scenario: A font that is not bundled
- **WHEN** the brand's font is not one of the bundled families
- **THEN** the theme names the nearest bundled family, never a system family, and the report says which one replaced it

#### Scenario: The project's default
- **WHEN** the person asked for one sheet in the brand's colours
- **THEN** `project.json` is unchanged and the other sheets keep their theme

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
