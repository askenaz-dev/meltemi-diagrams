# Design

## Context

The setup page (`packages/playground/agent-setup/en.html`, `es.html`) has one prompt in a
`.prompt-box`, a copy module that enhances every `[data-copy-prompt]` button inside its own box,
and a strict policy: no inline script or style, nothing from another origin, readable without
JavaScript, every `pre > code` block a fenced block of `docs/agents.md`, and the same code blocks in
both languages. The setup prompt (`packages/cli/agent-setup/prompt.md`) is held to 500–1,000 words;
it had 931.

## Decisions

### Two radios, two panels, the stylesheet decides

A `fieldset.scope` with a legend and two radios (`project`, checked; `user`) sits above two
`.scope-panel` blocks. `main:has(.scope input[value="user"]:checked)` hides the project panel and the
reverse hides the user panel. Native radios keep focus, arrow keys and the accessible group; a
hidden panel is `display: none`, so its button and status leave the accessibility tree. The copy
module needs no change: each panel has its own `.prompt-box`. A browser without `:has()` shows both
panels, each still copyable.

Alternative rejected: tabs driven by the copy module. They need script for something the
stylesheet does, and the page must stay usable with JavaScript off.

### The every-project panel

It says where the skill goes (`~/.claude/skills`, `~/.agents/skills`), that the proof is drawn in
the open project, and that `mdg skill update --user` updates the copy after the command line is
updated. Then its prompt, then the plugin's commands for Claude Code and Codex, copied from the
guide's fenced blocks, since the plugin also brings the MCP tools and updates through its
marketplace.

### The second prompt

Same structure as the project prompt, so the setup prompt applies unchanged: "for every project",
`skill install --user --agent <names>`, and "prove it in the project you are in, or in a new
temporary folder if you are in none". The project-only clauses go (several repositories, the
project's configuration beyond the skill folders); "don't commit or change any project's
configuration without asking me first" stays.

### The setup prompt

Three short additions, 41 words (972 in all): what `--user` writes, "after a `--user` install outside
any project, draw in a new temporary folder and report its path", and `mdg skill update` with
`--user` under Next. `--user` stays in Never: it is used only when asked, and the second prompt asks.

### Motion

The newly shown panel fades in and rises 4 px over 180 ms; the chosen option's chip takes the
page's background with a soft shadow, colour and shadow eased over 150 ms. Both stop under
`prefers-reduced-motion: reduce`.

## Risks and verification

- Two `pre.prompt` blocks break browser-test locators that assumed one: the scenarios scope to the
  panel and add switching, copying the second prompt, arrow keys and the choice without JavaScript.
- The guide and the page drifting: the page test already requires every page block to be fenced in
  `docs/agents.md`, and now checks both prompts, the plugin blocks and the default.
- The prompt's word limit: the prompt test keeps 500–1,000 words and requires the new phrases.
