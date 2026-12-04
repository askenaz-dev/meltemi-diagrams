## ADDED Requirements

### Requirement: Preview content blocks for local agents

When started with `--preview-content-only`, the local MCP server SHALL advertise `preview` without an output schema and answer it with the drawing followed by the JSON preview report as content blocks. Other tools SHALL keep their standard result shapes.

#### Scenario: Read the drawing and rendered revision

- **WHEN** an MCP client lists tools and previews a local file against that server
- **THEN** the preview tool has no output schema, the response contains its PNG or SVG and the report identifies the rendered revision

#### Scenario: A preview cannot read its source

- **WHEN** a preview call addresses a file outside the local folder
- **THEN** the result is an error and the JSON text contains the stable `path.invalid` code
