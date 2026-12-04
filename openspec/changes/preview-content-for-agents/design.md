## Context

A preview contains a PNG image or SVG source and a separate report describing the rendered revision. Some MCP hosts select structured content in place of the content blocks.

## Goals / Non-Goals

Serve both the drawing and the revision report to these hosts using the existing preview tool. Hosted deployment stays within its own delivery change.

## Decisions

A local server started with `--preview-content-only` omits the preview output schema and returns both drawing and report as MCP content blocks. An argument on an individual call would leave the advertised output schema in place, with a structured result still required. A second tool would require callers to adopt another name for the same operation.

`packages/cli/src/mcp-command.ts` parses the flag and passes the selected result encoding to `packages/mcp/src/serve.ts`. The registration wrapper still validates the rendered report before formatting a response. The standard local and hosted profiles return the existing shape.

## Risks / Trade-offs

A client that uses the option reads the report from the final JSON text block. All other tools preserve their declared schemas and responses.
