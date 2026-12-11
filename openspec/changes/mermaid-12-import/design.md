# Design

## Context

See proposal.md for the motivation. What shapes the approach:

- `@meltemi/diagrams-import` is pure: `importText(text, options)` uses no Node API and no network,
  never throws, and self-checks the sheet it writes by compiling it. Everything here stays inside
  that contract. The hosts (command line, VS Code, web application, the MCP servers) only call
  `importText`.
- A Mermaid source is dispatched by its first keyword (`MERMAID_SUPPORTED` and
  `MERMAID_UNSUPPORTED` in `detect.ts`), which is also how a source without a file name is
  recognised as Mermaid. A keyword in neither list is "not a Mermaid diagram type" and, pasted, is
  `import.unknown-format`.
- Each front-end writes a `Sheet` (`writer.ts`): `FlowSheet` for flow and free, `SequenceSheet`,
  `C4Sheet`, `GanttSheet`. A sequence message has no id and no style today; a flow sheet has no
  constraints, no `theme`, no list groups and no stickies.
- The language already has every counterpart this change writes. Checked by validating
  hand-written sheets with the built command line (0 errors, 0 warnings): `arrowhead cross`,
  `none` and `circle` and `arrowtail circle` on sequence messages; `theme "sketch.dark"` in
  sequence, flow and free diagrams; a free diagram with `preset board`, `layout auto`, a row of
  column lists and stickies with `description` and `url`, without any `place`; `column a, b` in
  the `placement` block of a flow diagram under `layout auto`; `shape cloud`, `shape icon`,
  `iconPosition center` with `labelPosition top` and `iconSize`; `url` in a node's block; and
  `animate … { effect trace; duration; delay; repeat 1 }`.
- Packages and interfaces touched: only `packages/import`. Its public interface keeps its shape:
  `importText(text, options)` and `detectFormat(text, fileName?)` are unchanged in signature,
  `MERMAID_SUPPORTED`, `MERMAID_UNSUPPORTED` and `MERMAID_COVERAGE` gain entries,
  `COVERAGE_VERSIONS.mermaid` changes value, and `ImportedDiagram.source.kind` takes the new
  keywords with the existing `ImportedType` values (`free` for kanban, `flow` for the other
  three). Inside the package: `detect.ts`, `mermaid/index.ts`, `mermaid/sequence.ts`,
  `mermaid/flowchart.ts`, `mermaid/shapes.ts`, `mermaid/architecture.ts`, the new
  `mermaid/kanban.ts`, `mermaid/agentflow.ts` and `mermaid/usecase.ts`, a use case element table
  shared with `plantuml/description.ts`, `writer.ts` (`SeqEvent` messages gain `id`, `FlowSheet`
  gains `preset`, `theme` and `constraints`, `SequenceSheet` gains `theme`, `SheetElement` gains
  the `sticky` kind, list statements and `url`), `coverage.ts`, `coverage-es.ts` and
  `messages/en.ts` and `messages/es.ts`.
- Mermaid's syntax was read from its repository's `master` branch on 2026-12-10: the raw syntax
  pages for sequence diagrams, flowcharts, architecture, kanban, swimlanes, use case and
  agentflow diagrams, the sequence lexer (`sequenceDiagram.jison`) and the shape table
  (`shapes.ts`). The half-arrow table of the sequence page prints `\\-` twice; the lexer gives the
  sixteen tokens the spec lists, with `\|-` for the reverse bottom half arrow.

## Goals / Non-Goals

**Goals:**

- A source in Mermaid 11.13 to 12.4 syntax is never misread: what has no equal is approximated
  or dropped with a finding, and nothing is invented.
- What the language can already draw is imported exactly, with no new language feature.
- One mapping for use case diagrams, whichever language they were written in.

**Non-Goals:**

- No change to `packages/language`, `packages/model`, `packages/layout` or `packages/render`.
- No new finding code, no new option of `importText`, no new `ImportedType`.
- No icon translation table and no fetch of remote images or icon packs.

## Decisions

### D1. Where the new types are read

Swimlanes are flowcharts with another keyword, so `FlowchartReader` reads them, told by an option
that the source is a swimlane (one approximation for the lanes, `TB` as the default direction).
Agentflow is close to a flowchart but has its own blocks (`flow … end`, `global … end`,
`connector`), shape aliases and metadata keys: a reader that extends `FlowchartReader` and
overrides the statements that differ. Kanban and use case diagrams share nothing with flowcharts
beyond `@{ … }` fields (`readFields`): each gets a reader of its own, `mermaid/kanban.ts` and
`mermaid/usecase.ts`.

- Alternative: one reader per type, copying the flowchart node and link reading. Rejected: four
  copies of the shape and link tables to keep in step.
- Alternative: teach `FlowchartReader` every dialect through flags. Rejected for agentflow and use
  cases, whose statements are different enough that the flags would outnumber the shared code.
- **Recommendation:** as described: option for swimlanes, subclass for agentflow, own readers for
  kanban and use cases.

### D2. Half arrows

The language has no half head. A half arrow is a message: solid tokens become `->`, dotted ones
`-->`, each reported with `import.approximated` and counted under `sequence.message.half`.
Reverse tokens carry their head at the left participant, so the message is written from the right
participant to the left one, as the PlantUML front-end already reverses left-pointing arrows.

- Alternative: `arrowhead open` to look different from a full head. Rejected: `open` already
  means an asynchronous message in this language, so it would say something the source did not.
- Alternative: drop the message. Rejected: a message is essential, and the import would be
  `partial` for a drawing nuance.
- **Recommendation:** a plain call or reply, approximated; reverse tokens swap the participants.

### D3. Central connections

`()` beside the arrow is a token of the message, never part of a name, so the reader strips it
before resolving participants. The connection is drawn as a circle at that end of the message:
`arrowhead circle` when `()` precedes the target, `arrowtail circle` when it follows the source.
The raw page does not say how Mermaid draws the connection, only that the message meets "a central
point", so the mapping is an approximation and is reported as one. A `()` at the target replaces
the message's own head by the circle, since an end has one head.

- Alternative: keep the message's own heads and only report the connection. It loses the mark
  altogether.
- Alternative: `circleOutline`. Nothing in the source says filled or hollow; `circle` is the head
  flowchart `--o` already maps to.
- **Recommendation:** the circle at the marked end, approximated.

### D4. Naming and styling messages

`-x`, `->`, `()` and their dotted forms need a `style`, and a style needs a name. `SeqEvent`
messages gain an optional `id`; the reader names a message `m<n>`, `n` counting the named messages
in source order, only when a style needs it, as flowcharts name `e<n>`. Names go through the
sheet's `IdMap`, so a participant already called `m1` moves the message to the next free name.

- Alternative: name every message. Rejected: it adds `as m<n>` to every line of every imported
  sequence diagram, and a re-import with `--merge` would see every message change.
- **Recommendation:** names only where a style is written.

### D5. Decimal numbering

Native `autonumber` takes a start and counts by one. `autonumber <start> <increment>` is read with
Mermaid's own number form (digits, optionally a point and one or two digits); the sheet gets the
whole part of the start (`10.5` gives `autonumber 10`, `0.5` gives `autonumber 0`), with one
`import.approximated` when the start has decimals or the increment is not 1. The existing
`sequence.autonumber.step` entry covers both.

- Alternative: round to nearest. Rejected: `1.9` would start at 2, a number the source never
  shows before `1.9`.
- Alternative: refuse decimals with `import.syntax`. Rejected: numbering is not worth a `partial`
  import.
- **Recommendation:** the whole part, approximated.

### D6. Icons only when they can be drawn

`@{ icon: "pack:name" }` and the `pack:fa-name` tokens of labels become the node's `icon` when
`hasIcon` accepts the name or the pack is `tabler`, the rule architecture icons already follow. An
icon that cannot be drawn is dropped with a finding that names it, and the node is kept.

- Alternative: a built-in table from common Font Awesome names to Tabler icons, so `fa:user`
  draws without the project registering a pack. It gives a better first import, at the price of a
  table to maintain and of icons that differ from the source's without the reader asking.
- **Recommendation:** no table. The finding says which pack to add; the hosts already pass
  `hasIcon` from the project's packs.

### D7. Shapes with a counterpart

`cloud` and `person` are exact. `datastore` (Mermaid's bar above and below) becomes the `data`
kind, drawn as a cylinder: the same meaning with another drawing, approximated. The notched
pentagon becomes `pentagon` and the document family `document`, approximated. The table lives in
`NAMED_SHAPES` beside the existing names; every other name keeps today's behaviour (a node, with
`import.approximated`).

- Alternative: `datastore` as a plain node. Rejected: it loses the one thing the shape says.
- **Recommendation:** as described.

### D8. Kanban boards

A board is the list structure free diagrams document for kanban: `preset board`, `layout auto`,
one group `board` with `layout row`, `spacing 24` and `align stretch`, a column list for each
column and a sticky for each task. `layout auto` places the single top-level list, so the sheet
needs no `place` and no size guessed at import time. `FlowSheet` gains `preset`, and
`SheetElement` gains the `sticky` kind, group statements (`layout`, `spacing`, `align`) and `url`.
Indentation decides nesting, as in Mermaid: the least indented items are columns, and an item
indented deeper than a column is a task of that column.

- Alternative: place every card by hand on a grid, as block diagrams are. Rejected: the cards
  would not reflow when one is added, which is what a list is for.
- **Recommendation:** lists under `layout auto`.

### D9. Kanban card details

`ticket`, `assigned` and `priority` go to the sticky's `description`, joined by ` · ` in that
order, and the ticket's address (`ticketBaseUrl` with `#TICKET#` replaced) to its `url`. The card
keeps the task's text alone, so its words stay readable at sticky size. A base that is not `http:`
or `https:` is dropped, since `url` takes web addresses only.

- Alternative: append the details to the sticky's text. Rejected: a sticky shrinks its text to
  fit, so three more facts make every card smaller.
- Alternative: one sticky colour per priority. Rejected: the source gives no colours, and the
  priority is still in the description.
- **Recommendation:** description and `url`.

### D10. Step animation

`step` plays edges in order, one second each by default, and loops. The nearest native effect is a
`trace` on each edge with `duration d`, `delay (n − 1) × d` and `repeat 1`: the steps play once, in
order. With `repeat forever` each trace would loop on its own period and the order would be lost
after the first round, so `repeat 1` is the honest half. `d` is `config.flowchart.stepDuration`
when it is a number from 0.1 to 60, else one second; durations are written in `ms` below a second
and when they are not whole seconds. A step whose delay would pass the 60 s the language allows is
dropped. `flowchart.stepNumbers` stays dropped with the rest of `config`.

- Alternative: `flow` (a particle), closer to Mermaid's travelling dot. `trace` also highlights
  the edge, as Mermaid 12.3 does while the dot travels, and it is the effect the approved scope
  names.
- Alternative: write a `story` with one scene per step, which would loop. Rejected here: a story
  is a second artefact in the sheet that the source never had.
- **Recommendation:** delayed traces that play once.

### D11. Look and theme

`look: handDrawn` gives `sketch.light`, `theme: dark` gives `technical.dark`, both give
`sketch.dark`. The three sheet types gain an optional `theme`, written as the diagram's `theme`
statement. Every other value of `look`, `theme` and `layout` is dropped with the finding `config`
already has. Gantt charts keep their own reading of `config`.

- Alternative: map Mermaid's `forest` and `neutral` to the editorial themes. Rejected: they share
  nothing but being different from the default.
- **Recommendation:** the two values that have a counterpart.

### D12. Agentflow metadata and connectors

`description` becomes the element's `description`. The other keys (`model`, `instruction`,
`params`, `returns`, `value`, `example`, `connectorRef`, `algorithm`, `view`) are dropped with one
`import.unsupported-construct` for each element that names its keys, not one for each key.
`connector` lines are dropped the same way: the raw page says a connector describes an external
system and is configured with metadata, and does not say that it is drawn.

- Alternative: fold `model` and `instruction` into the description. Rejected: an instruction is a
  paragraph, and a description is drawn in the node.
- Alternative: a `connector` as a node. Not chosen without knowing that Mermaid draws one.
- **Recommendation:** `description` only; the rest reported once for each element.

### D13. Use case diagrams share the PlantUML table

`plantuml/description.ts` already maps actors to `shape person` and use cases to `shape ellipse`.
The element table moves to a module both front-ends import, so the two languages give the same
sheet for the same diagram. Relationship heads follow Mermaid's own names for them: `--o` is a
circle and `--x` a cross, as in flowcharts, and `--|>` is `triangleOutline`, as PlantUML's `--|>`.
A mark at the left end with no head at the right (`o--`, `x--`) writes the line `--` with
`arrowtail`, as the PlantUML front-end does.

- Alternative: a table of its own in `mermaid/usecase.ts`. Rejected: two tables for one notation.
- **Recommendation:** the shared table.

### D14. Known keywords are a list

`MERMAID_UNSUPPORTED` gains `venn-beta`, `ishikawa-beta`, `wardley-beta`, `cynefin-beta`,
`treeView-beta`, `eventmodeling`, `railroad-beta`, `railroad-ebnf-beta`, `railroad-abnf-beta` and
`railroad-peg-beta`, each read on its raw page. `COVERAGE_VERSIONS.mermaid` becomes
`"Mermaid 12.4"`.

- Alternative: treat any first word ending in `-beta` as a Mermaid type. Rejected: it would call
  arbitrary text Mermaid.
- **Recommendation:** the list, reviewed when the coverage version moves.

### D15. Tooltips and link targets of `click`

The address becomes `url`; the tooltip and the target (`_blank`) have no counterpart and are
dropped, with one `import.approximated` on the line.

- Alternative: the tooltip as the node's `description`. Rejected: a description is drawn in the
  node, and a tooltip is not.
- **Recommendation:** drop both, reported.

## Risks / Trade-offs

- [A constraint from `align` conflicts with the automatic layout] → `row` and `column` hold in
  every mode, and a conflict shows as `layout.constraint-conflict` when the sheet is drawn, not at
  import. The task that adds alignment draws the two examples of Mermaid's page and the grid
  example, and the finding is not hidden if it appears.
- [The beta syntaxes change] → `swimlane-beta` and `usecase-beta` say they may. The coverage table
  records the version read, and an unreadable line is `import.syntax`, never a guess.
- [Named messages change sheets that were imported before] → only messages written `-x`, `--x`,
  `->` or `-->` change, from an approximation to a name and a style. `--merge` keeps the names it
  finds.
- [A sticky's description is not drawn on the card] → the details are in the source and in the
  inspector, and the link is on the card. The finding says where they went.
- [A long kanban column] → a list grows with its cards, so the board is as tall as its longest
  column.

## Open Questions

- Whether Mermaid draws an agentflow `connector`. It decides nothing here (D12 drops it with a
  finding); it is worth knowing before a change that would map it.
- The JSON tables of use case diagrams were not read beyond their heading; they are dropped as a
  whole with a finding.
