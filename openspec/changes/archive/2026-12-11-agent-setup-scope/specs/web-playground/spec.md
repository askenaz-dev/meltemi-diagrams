## ADDED Requirements

### Requirement: Install scope on the agent setup page
Each agent setup page SHALL ask where the skill goes, with two radios: this project, checked by
default, and all my projects. Each choice SHALL show only its own prompt, with its own copy button;
the second SHALL also name the user folders, `mdg skill update --user` and the plugin's commands
for Claude Code and Codex. The choice SHALL work without JavaScript.

#### Scenario: The default
- **WHEN** a page opens
- **THEN** "This project" is checked, its prompt (`in this project only`) is shown and the every-project prompt is not

#### Scenario: Choosing every project
- **WHEN** the person chooses "All my projects"
- **THEN** the project prompt is hidden, the prompt with `skill install --user --agent <names>` is shown, and its button copies exactly that prompt

#### Scenario: The plugin's commands
- **WHEN** the every-project panel is read
- **THEN** it holds `/plugin marketplace add askenaz-dev/meltemi-diagrams` with `/plugin install meltemi-diagrams@meltemi`, and the two `codex plugin` commands, each a fenced block of `docs/agents.md`

#### Scenario: Without JavaScript
- **WHEN** the page is open with JavaScript off and the person checks "All my projects"
- **THEN** the every-project prompt is shown and the project prompt is hidden

#### Scenario: The keyboard
- **WHEN** focus is on "All my projects" and the person presses the left arrow key
- **THEN** "This project" is checked and its prompt is shown

#### Scenario: Reduced motion
- **WHEN** the system asks for reduced motion
- **THEN** the shown panel appears without its fade and the options change without their transition
