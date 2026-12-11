# 0083 — Mermaid up to 12.4: four more types, exact message heads, and nothing invented

## Context

The Mermaid importer was written against Mermaid 11. On 2026-12-10 the owner asked what else could
be brought over, since Mermaid keeps adding features. By 12.4 Mermaid had sixteen half-arrow
tokens and central connections `()` in sequence diagrams, inline participant aliases, decimal
`autonumber` starts, icon nodes, more `@{ shape: … }` names, `click` addresses, step animation,
`config.look` and `config.theme`, architecture `align`, and new diagram types: `kanban`,
`swimlane-beta`, `agentflow` and `usecase-beta`, besides keywords the language has no counterpart
for (`venn-beta`, `ishikawa-beta`, `wardley-beta`, `cynefin-beta`, `treeView-beta`,
`eventmodeling` and the railroad diagrams). The change is `mermaid-12-import`.

## Decision

- **Where the new types are read.** Swimlanes are flowcharts with another keyword, read by
  `FlowchartReader` with an option (one approximation for the lanes, `TB` by default). Agentflow
  extends `FlowchartReader` and overrides what differs: `flow … end` blocks as groups, nodes of a
  `global … end` block pinned to the top level, `connector` lines dropped. Kanban and use case
  diagrams share only the `@{ … }` fields with flowcharts and have readers of their own.
- **Half arrows are messages.** The language has no half head: a half arrow is a call or a reply,
  approximated; a reverse token is written from the right participant to the left.
- **Central connections are circles.** `()` is stripped before resolving participants and becomes
  `arrowhead circle` or `arrowtail circle` at the marked end, approximated, replacing the head
  there.
- **A message is named only when a style needs it.** `-x`, `--x`, `->`, `-->` and `()` need a
  style; such a message is written `as m<n>` through the sheet's id map, so `-x` keeps
  `arrowhead cross` and `->` keeps `arrowhead none`. These four entries move from approximated to
  mapped. Unstyled messages are written as before.
- **Decimal numbering keeps its whole part.** `autonumber 10.5` writes `autonumber 10`, with one
  approximation for a decimal start or an increment other than 1.
- **Icons only when they can be drawn.** `@{ icon, form, pos, h }` and a label's `fa:fa-name`
  token become the node's `icon` when `hasIcon` accepts it or the pack is `tabler`, the rule of
  architecture icons; an icon that cannot be drawn is named in a finding and the node is kept.
- **Shapes with a counterpart.** `cloud` and `person` are mapped; `datastore` is a `data` element,
  the notched pentagon a pentagon and the document family a document, approximated.
- **Kanban is a free board.** `preset board`, `layout auto`, one untitled `board` group with
  `layout row`, and for each column a list group of `sticky` cards, as free compositions write a
  kanban. A column or card without an id takes one from its text; an id written twice names the
  second card afresh, since Mermaid draws both.
- **Card details go to the description.** `ticket`, `assigned` and `priority`, joined by `·`, are
  the sticky's `description`, approximated; with an `http:` or `https:`
  `config.kanban.ticketBaseUrl` the ticket's address is its `url`. Any other base is dropped.
- **Steps play once.** `e@{ step: n }` becomes a `trace` of `config.flowchart.stepDuration` (one
  second by default) delayed by the steps before it, `repeat 1`, approximated because Mermaid loops
  them; a step that is not a positive whole number, or that would wait more than 60 s, is dropped.
- **Look and theme.** `look: handDrawn` gives `sketch.light`, `theme: dark` `technical.dark`, both
  `sketch.dark`, in flow, sequence and free sheets; every other configuration option is reported by
  name. A gantt chart keeps the options it already read.
- **Agentflow metadata.** The six shape aliases map to the flowchart's shapes (`refdoc`
  approximated as a document), `description` is kept, and the other keys (`model`, `instruction`,
  `view`, …) are reported once for each element.
- **Use case diagrams share PlantUML's table.** Actors, use cases and rectangles take their kind
  and shape from `usecase-elements.ts`, which the PlantUML description table also reads, so the same
  diagram written in both languages imports to the same sheet; a test compares them.
- **Known keywords are a list.** Every keyword Mermaid has is named as a type that is not imported,
  and a pasted source that starts with one is still detected as Mermaid.
- **A click keeps its address.** `click id "https://…"` and `click id href "…"` become `url`; a
  tooltip or a link target is dropped, approximated; callbacks and other addresses are dropped.

## Alternatives considered

- **One reader per type copying the flowchart's node and link reading**: four copies of the shape
  and link tables to keep in step.
- **`arrowhead open` for half arrows**: `open` already means an asynchronous message here.
- **Rounding a decimal `autonumber`**: `1.9` would start at 2, a number the source never shows.
- **A tooltip as the node's description**: a description is drawn in the node, a tooltip is not.
- **Card details as visible text on the sticky**: it rewrites the card's text, which a merge then
  treats as the source's.
- **Looping steps**: the steps would overlap after the first round, which Mermaid does not draw.

## Consequences

- Sheets imported before keep their output, except messages written `-x`, `--x`, `->` or `-->`,
  which gain a name and a style.
- A sticky's description is not drawn on the card: the details are in the source, the inspector and
  the finding, and the link is on the card.
- **Architecture alignment can overlap.** The examples drawn for this change show that the layout
  draws `column a, b, c` and `row a, b` with overlapping boxes in `layout auto`, with or without
  groups and routes: the constraints only align centres after ELK, and `order … vertical` added to
  a column does not keep the moved boxes clear of the others. A hand-written flow with
  `column db1, db2, db3` and `direction LR` (`web -> app`, `app -- db1`, `app -- cache`) reports
  `layout.overlap` for `web` and `app` against `db1`; the imported corpus case
  `architecture-align.mmd` reports `db1` and `app`. No `layout.constraint-conflict` appeared. The
  importer writes what the source says; the overlap is the layout's to fix, in its own change.
