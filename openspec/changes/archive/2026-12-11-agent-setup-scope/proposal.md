# Proposal

## Why

The owner pasted the agent setup page's prompt and got the skill in one project, when they wanted
it in every project. That is what the prompt says: "in this project only", with `--user` allowed
only when the person asks. The command line already installs for every project (`skill install
--user`, `skill update --user`) and the plugins for Claude Code and Codex do too, but the page that
hands out the prompt offers one scope and does not name either way.

This is a post-1.0 improvement outside `docs/roadmap-1.0.md`.

## What Changes

- The agent setup page, in English and Spanish, asks where the skill goes: **This project** (the
  default, as today) or **All my projects**. Each choice shows its own prompt with its own copy
  button. The second explains the user folders and `mdg skill update --user`, and gives the
  plugin's commands for Claude Code and Codex. The choice is two radios and the stylesheet's
  `:has()`: no new script, and it works with JavaScript off.
- A second one-line prompt asks for every project with `skill install --user --agent <names>`,
  and proves it in the open project or, outside any project, in a new temporary folder.
- The setup prompt says what `--user` writes, where a `--user` install draws its proof outside a
  project, and that `mdg skill update` (with `--user`) updates a copy. It stays under 1,000 words.
- `docs/agents.md` and `docs/es/agents.md` hold the second prompt in a fenced block and point to
  the plugins.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-playground`: the agent setup page offers the install scope.
- `agent-skill`: a one-line prompt and setup instructions for every project.

## Impact

`packages/playground/agent-setup/` (both pages and the stylesheet), `packages/cli/agent-setup/
prompt.md`, the agents guides in both languages, and their tests (the page test, the prompt test
and the playground's browser scenarios). No new dependency, command, flag or script; the project
prompt, the default and the copy module are unchanged.

## Non-goals

- Changing the default to every project: the project scope changes nothing outside the project.
- New installation commands, or the plugins' own behaviour.
- The local Docker workspace's **Set up my agent** prompt, which connects to one project.
