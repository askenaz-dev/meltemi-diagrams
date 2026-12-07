## Why

With no `.meltemi` file open (an empty project, `project.json`, an image), the canvas's New diagram sent its edit to a session that had nothing to edit. The page dropped it, the canvas still said "Created a flow diagram." and nothing changed, so the page looked frozen. The page also had no visible way to its documentation: only About linked the agent setup page.

## What Changes

- The empty canvas offers every kind of diagram under its message, as it does for a source without diagrams.
- New diagram, from those buttons or the toolbar, writes a new source of that kind at the project's root (`flow.meltemi`, then `flow-2.meltemi`), opens it and keeps it. Any other edit is refused with its reason.
- A **Docs** menu in the header links the guides of docs.meltemi.dev in the page's language (the overview, getting started, installing in VS Code, coding agents, the command line) and the agent setup page. More holds it on a narrow screen, and About links the documentation.
- A menu longer than the screen scrolls inside it.

## Capabilities

### Modified Capabilities

- `web-playground`: The canvas creates a diagram with no source open, and a Docs menu leads to the documentation.
