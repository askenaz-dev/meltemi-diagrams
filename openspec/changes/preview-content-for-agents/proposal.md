## Why

Some agent clients consume only the structured result of an MCP call when a tool advertises an output schema. For a diagram preview, these clients can see the rendering report while the PNG or SVG goes missing.

## What Changes

- Add an opt-in local MCP server flag that presents the existing preview as the rendered content and its JSON report.
- Use the same renderer, revisions and diagnostics in both modes. The configured server mode controls what `tools/list` advertises and what `tools/call` returns.

## Non-goals

Hosted MCP transport and deployment belong to the hosted MCP server change.

## Capabilities

### Modified Capabilities

- `mcp-previews` defines the local content-block mode.

## Impact

This is a post-1.0 change outside the 1.0 roadmap. It touches the CLI option parser, the shared MCP registration wrapper and the local server tests.
