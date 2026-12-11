## ADDED Requirements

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
