## ADDED Requirements

### Requirement: Creating a diagram with no source open

With no `.meltemi` file open (no file, `project.json` or another file), the canvas SHALL offer every kind of diagram under its message. New diagram, from those buttons or the toolbar, SHALL write a source of that kind at the project's root, named by the kind apart from existing paths, open it and keep it. Any other canvas edit SHALL be refused with its reason. View mode SHALL offer and write nothing.

#### Scenario: An empty project

- **WHEN** the project has no files and the person presses Sequence diagram on the canvas
- **THEN** `sequence.meltemi` opens with a sequence diagram, the sea leaves, and the file is still there after a reload

#### Scenario: From project.json

- **WHEN** `project.json` is open, `sequence.meltemi` exists and the person chooses Sequence diagram in the toolbar's New diagram
- **THEN** `sequence-2.meltemi` is written and opened

#### Scenario: Another edit

- **WHEN** the canvas asks for any other edit while `project.json` is open
- **THEN** the canvas receives a rejection with its reason, and no file changes

### Requirement: Documentation from the header

The header SHALL have a Docs menu of links that open in a new tab: the documentation, getting started, installing in VS Code, drawing with coding agents and the command line at docs.meltemi.dev in the page's language (under `/es/` in Spanish), and the agent setup page. About SHALL link the documentation.

#### Scenario: The guides in English

- **WHEN** Docs is pressed
- **THEN** its links are `https://docs.meltemi.dev/diagrams/`, then `getting-started/`, `editor/#installing`, `agents/` and `cli/` under it, and `agent-setup/`, each with `target="_blank"` and `rel="noopener"`

#### Scenario: The guides in Spanish

- **WHEN** Docs is pressed in the Spanish interface
- **THEN** its links are under `https://docs.meltemi.dev/es/diagrams/`, the VS Code guide opens at `#instalación`, and the agent setup page is `es/agent-setup/`

## MODIFIED Requirements

### Requirement: Compact header on a narrow screen
Below 768 pixels wide the header SHALL be one row from 360 pixels wide: the logo and the buttons'
pictures, their words kept for assistive technology, and a **More** menu holding the theme switch,
About, the documentation's links and the language choices, which the row SHALL not show otherwise.
More SHALL not show on a wider screen, and its menu SHALL stay inside the screen. The canvas's
toolbar SHALL be one row there that scrolls sideways, its menus opening in view.

#### Scenario: One row on a phone
- **WHEN** the page is 360, 375 or 412 pixels wide
- **THEN** the header and the canvas's toolbar are one row each, and the page does not scroll
  sideways

#### Scenario: More
- **WHEN** More is pressed on a narrow screen
- **THEN** its menu lists the theme switch, About, the Docs menu's links, Automatic, English and
  Español, inside the screen, and choosing the theme switch changes the theme

#### Scenario: A wide screen
- **WHEN** the page is 1024 pixels wide
- **THEN** Docs, the theme switch, About and the language are buttons of the header, and More is
  not shown
