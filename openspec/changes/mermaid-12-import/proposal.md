# Mermaid 12 import

## Why

The importer was written against Mermaid 11, and Mermaid is now at 12.4. Sources written with the
syntax of 11.13 to 12.4 are misread rather than refused, which is worse than a clear refusal. As
the built command line behaves today:

- `Alice->>()John: Hello` (a central connection) invents a participant `John_2` and sends the
  message to it.
- `Alice-|\John: Ping` (a half arrow) cannot be read, so the message is lost and the import is
  `partial`.
- `participant API@{ "type": "boundary", "alias": "Public API" }` loses its visible name.
- `autonumber 1.1 0.1` is refused, and `align column db1 db2` makes an architecture diagram
  `partial`.
- `swimlane-beta`, `agentflow`, `usecase-beta` and `venn-beta` are told they are "not a Mermaid
  diagram type", and pasted without a file name they are not recognised as Mermaid at all.

Mermaid also grew things the language already has an equal for, which the importer still
approximates or drops: a message that ends in a cross or has no head, a `cloud` or `person` shape,
an icon in a node, a link on a node, a hand-drawn or dark look, and a kanban board, which is the
list of stickies of a whiteboard.

This is a post-1.0 change outside `docs/roadmap-1.0.md`.

## What Changes

- **Sequence diagrams read 11.13 to 12.4.** Half arrows become the call or reply they stand for
  and are reported as approximations. Central connections `()` become a circle at the marked end
  and never a participant. An inline `"alias"` names the participant. A decimal `autonumber`
  keeps the whole part of its start.
- **Exact message heads.** `-x` and `--x` keep their cross and `->` and `-->` their missing head,
  through the `arrowhead` style messages already take; a message that needs a style gets a name.
- **Flowcharts keep what has an equal.** `@{ icon: … }` and the `fa:` tokens of labels become the
  node's icon when the project can draw it. `cloud` and `person` become those shapes, and
  `datastore`, the notched pentagon and the document family their nearest ones. `click` with a
  web address becomes the node's `url`. `step` on an edge becomes a trace that waits its turn.
- **Look and theme.** `look: handDrawn` and `theme: dark` choose the sketch and dark built-in
  themes.
- **Architecture `align`.** `align row` and `align column` become `row` and `column` constraints.
- **Kanban.** `kanban` becomes a whiteboard board: a row of column lists holding stickies, with
  the ticket, assignee and priority in each sticky's description and the ticket's link as its
  `url`.
- **Swimlanes, agentflow and use cases.** `swimlane-beta` and `agentflow` are read by the
  flowchart rules, lanes and flows as groups. `usecase-beta` is read with the mapping PlantUML use
  case diagrams already have.
- **Newer types are known.** `venn-beta`, `ishikawa-beta`, `wardley-beta`, `cynefin-beta`,
  `treeView-beta`, `eventmodeling` and the `railroad` family are refused as Mermaid types that are
  not imported, with or without a file name.
- **Coverage and documentation.** The coverage table is written against Mermaid 12.4, the import
  pages are regenerated in both languages, and the feature list and the skill's converting
  reference name the new types.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mermaid-import`: the diagram types read and refused, sequence arrows, heads, aliases and
  numbering, flowchart icons, shapes, links to addresses and step animation, look and theme,
  architecture alignment, and the new kanban, swimlane, agentflow and use case mappings.

## Non-goals

- Half arrowheads drawn as half heads belong to a change of its own, `sequence-half-arrowheads`
  (language, layout and render). Here a half arrow is drawn with the message's own head.
- Lanes drawn as bands across the sheet belong to a change of its own, `swimlane-bands`.
- Collapsible groups (`@{ view: collapsed }`) belong to a change of its own,
  `collapsible-groups`.
- Line hops where connectors cross belong to a change of its own, `connector-line-hops`.
- Bold and italic inside labels belong to a change of its own, `rich-text-labels`.
- Image nodes (`@{ img: … }`) belong to a change of its own, `flow-image-elements`.
- The shapes Mermaid has and the language does not (folder, bucket, console, browser, the BPMN
  set) belong to a change of its own, `more-shapes`.
- The import dialog of the web application (its check before importing and the name it proposes)
  belongs to `import-export-polish`.
- Universal import: class, state, entity-relationship and the chart types stay refused.
- Publication, deployment and production verification belong to `delivery`.

## Impact

- `packages/import`: `detect.ts` (the keyword lists), `mermaid/index.ts` (front matter settings,
  dispatch), `mermaid/sequence.ts`, `mermaid/flowchart.ts`, `mermaid/shapes.ts`,
  `mermaid/architecture.ts`, new front-ends for kanban, agentflow and use case diagrams,
  `plantuml/description.ts` (the use case element table, shared), `writer.ts` (named and styled
  messages, `theme`, `preset`, list groups, stickies, constraints, `url` in element blocks),
  `coverage.ts` and `coverage-es.ts`, and the messages in English and Spanish.
- The public interface of `@meltemi/diagrams-import` keeps its shape: `importText`,
  `detectFormat`, `MERMAID_SUPPORTED`, `MERMAID_UNSUPPORTED`, `MERMAID_COVERAGE` and
  `COVERAGE_VERSIONS` gain entries, and `ImportedDiagram.source.kind` takes the new keywords. No
  finding code is added.
- `packages/cli`, `packages/vscode`, `packages/playground`, `packages/cloud` and `packages/mcp`
  call `importText` and need no change; their import tests gain cases for the new types.
- Documentation: `docs/import/mermaid.md` and its Spanish copy (generated by `pnpm import:docs`),
  `docs/features.md` and its Spanish copy, `skills/meltemi-diagrams/reference/converting.md`
  (synced with `pnpm skills:sync`), `CHANGELOG.md`, and a decision note written at apply.
- Sheets imported from sources that use `-x`, `--x`, `->` or `-->` messages gain a named message
  and a style where they had an approximation. No dependency is added and no network is used.
