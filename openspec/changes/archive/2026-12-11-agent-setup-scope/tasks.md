# Tasks

## 1. The setup prompt

- [x] 1.1 Say what `--user` writes, where a `--user` install draws its proof outside a project, and that `mdg skill update` with `--user` updates a copy; stay under 1,000 words and keep `--user` in Never.
- [x] 1.2 Extend the prompt test with the new phrases.

## 2. The agent setup page

- [x] 2.1 Add the scope choice and the two panels to `en.html` and `es.html`: the project prompt as before, the every-project prompt with its copy button, the user folders, `mdg skill update --user` and the plugin's commands.
- [x] 2.2 Style the choice and hide the panel not chosen with `:has()`, with motion and reduced motion.
- [x] 2.3 Extend the page test: the radios and default, one prompt box per panel, both prompts, the plugin blocks and the stylesheet's rules.
- [x] 2.4 Scope the browser scenarios to the panels and add choosing every project, copying its prompt, arrow keys and the choice without JavaScript.

## 3. Guides

- [x] 3.1 Add the every-project prompt and the plugins to the prompt section of `docs/agents.md` and `docs/es/agents.md`; add the changelog entry.

## 4. Integration

- [x] 4.1 Run `pnpm typecheck`, `pnpm lint`, `pnpm test` and the setup page's browser scenarios; look at the page in both schemes and at 375 pixels.
- [x] 4.2 Validate this change strictly and read the final diff.

## Verification recorded (2026-12-11, Windows, Node 24)

- `pnpm typecheck` and `pnpm lint`: green.
- `pnpm test`: 11,936 passed, 2 skipped; the 4 archive tests of `local-operations.test.ts` fail
  only with Git Bash's `tar` and pass 8/8 from PowerShell, as before this change.
- Page, prompt and skill tests: 43/43. Browser scenarios of the setup page (`PLAYGROUND_TEST_FILTER`):
  2/2, with choosing every project, copying its prompt, arrow keys and the choice without
  JavaScript, in English and Spanish at 375 pixels.
- Looked at the built page in the browser at desktop width, light and dark, and in the scenario's
  375-pixel screenshots: one prompt at a time, no console error.
- `skill install --user --agent claude` and `skill update --user --check` against a scratch home
  wrote and found `~/.claude/skills/meltemi-diagrams` and changed nothing in the repository.
- `openspec validate agent-setup-scope --strict` passes. Archived in its branch before merging, so
  the change and its specs ship in one release.
