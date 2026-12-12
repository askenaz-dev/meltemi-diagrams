# Tasks

## 1. Keywords and the coverage version

- [x] 1.1 Add `venn-beta`, `ishikawa-beta`, `wardley-beta`, `cynefin-beta`, `treeView-beta`, `eventmodeling`, `railroad-beta`, `railroad-ebnf-beta`, `railroad-abnf-beta` and `railroad-peg-beta` to `MERMAID_UNSUPPORTED` in `packages/import/src/detect.ts`, with tests in `packages/import/test/import.test.ts` that each fails with `import.unsupported-diagram` saying the type is not imported, and that `venn-beta` pasted without a file name is detected as `mermaid` (no `import.unknown-format`). Verified by `pnpm vitest run packages/import`.
- [x] 1.2 Set `COVERAGE_VERSIONS.mermaid` to `"Mermaid 12.4"` in `packages/import/src/coverage.ts` and run `pnpm import:docs`. Verified by the docs drift test in `packages/import/test/corpus.test.ts` passing and by `docs/import/mermaid.md` and `docs/es/import/mermaid.md` naming the version.
- [x] 1.3 Add `kanban`, `swimlane-beta`, `agentflow`, `agentflow-beta` and `usecase-beta` to `MERMAID_SUPPORTED` with reader stubs in `packages/import/src/mermaid/index.ts` that import an empty diagram of the right type, and move `kanban` out of `MERMAID_UNSUPPORTED`; update `supportedHint` in `messages/en.ts` and `messages/es.ts`. Verified by a test that the four sources of the spec scenario "The newer flow types are imported" do not fail and have types `free`, `flow`, `flow`, `flow`, and that the hint of a `classDiagram` names the four keywords, plus `packages/import/test/messages.test.ts`.

## 2. Sequence syntax of 11.13 to 12.4

- [x] 2.1 Read the inline `"alias"` of `participant x@{ … }` and `actor x@{ … }` in `packages/import/src/mermaid/sequence.ts`, the `as` alias winning; add the coverage entry `sequence.participant.alias` (mapped) with its Spanish note. Verified by tests for the scenarios "An inline alias" and "The external alias wins".
- [x] 2.2 Read `autonumber <start> <increment>` with whole or decimal values of up to two places: write the whole part of the start, report one `import.approximated` under `sequence.autonumber.step` for a decimal start or an increment other than 1, and `import.syntax` for anything else. Verified by tests for "Decimal numbering" and "Not a number Mermaid reads", and for `autonumber 0.5` writing `autonumber 0`.
- [x] 2.3 Add the sixteen half-arrow tokens to the arrow table, longest first, with the reverse tokens swapping the participants; report each under `sequence.message.half` with messages in English and Spanish, and add the coverage entry (approximated). Verified by tests for the three scenarios of "Sequence half arrows", by a table test that walks the sixteen tokens, and by a test that a participant id with a hyphen (`order-api->>b`) is still read as one id.
- [x] 2.4 Strip `()` beside the arrow before resolving participants, in the three forms, and record which ends carry it. Verified by tests that `Alice->>()John`, `Alice()->>John` and `John()->>()Alice` declare no participant named `()…` and report no `import.renamed-id`, and by the scenario "A connection without a participant".
- [x] 2.5 Import the sequence examples of Mermaid's page for half arrows, central connections and aliases as corpus cases under `packages/import/test/` with their expected sheets. Verified by `packages/import/test/corpus.test.ts` and by `pnpm mdg validate` on each expected sheet (0 errors).

## 3. Exact message heads

- [x] 3.1 Give `SeqEvent` messages an optional `id` in `packages/import/src/writer.ts`, written as `as <id>`, and name a message `m<n>` through the sheet's `IdMap` only when a style needs it. Verified by writer tests that an unstyled message is written as before (byte for byte on the existing corpus) and that a participant called `m1` moves the first named message to `m2`.
- [x] 3.2 Map `-x` and `--x` to `->` and `-->` with `arrowhead cross`, and `->` and `-->` to the same arrows with `arrowhead none`; change their four coverage entries to `mapped` with the new targets. Verified by a test for "A lost message keeps its cross" and by the coverage table having no `approximated` entry among `sequence.message.-x`, `--x`, `->` and `-->`.
- [x] 3.3 Write `arrowhead circle` for `()` at the target and `arrowtail circle` for `()` at the source, with one `import.approximated` under `sequence.message.central` and its coverage entry. Verified by tests for "A connection at the target" and "A connection at both ends", and by the expected sheets compiling in the self-check.
- [x] 3.4 Run `pnpm import:docs` and add the sequence entries of groups 2 and 3 to the `CHANGELOG.md` section under Unreleased. Verified by the docs drift test and the docs tests in `pnpm test`.

## 4. Flowchart counterparts

- [x] 4.1 Add `cloud`, `person`, `datastore`, `data-store`, the notched pentagon names and the document family to `NAMED_SHAPES` and `MERMAID_SHAPES` in `packages/import/src/mermaid/shapes.ts` (`datastore` as the `data` kind), with their coverage entries. Verified by tests for the three scenarios of "Flowchart shapes with a counterpart".
- [x] 4.2 Keep `@{ icon, form, pos, h }` in `nodeMeta` of `packages/import/src/mermaid/flowchart.ts` when `hasIcon` accepts the icon or the pack is `tabler` (`shape icon` without `form`; `shape square|circle|rounded` with `iconPosition center` with it; `labelPosition top` for `pos: "t"`; `iconSize` clamped to 8 to 128), and drop an icon that cannot be drawn with a finding that names it. Verified by tests for the three scenarios of "Flowchart icon nodes" and by `img`, `w` and `constraint` still reporting `flowchart.meta`.
- [x] 4.3 Take the first `<pack>:fa-<name>` token of a node's label as its icon `<pack>:<name>` when it can be drawn, in `cleanLabel` of `packages/import/src/mermaid/common.ts` and its flowchart caller; tokens in link labels and subgraph titles stay dropped. Verified by tests for "An icon token in a label" and "An icon token that cannot be drawn".
- [x] 4.4 Map `click <id> "<url>"` and `click <id> href "<url>"` with an `http:` or `https:` address to `url` in the node's block (`SheetElement.url` in the writer), reporting a tooltip or target once with `import.approximated`; keep callbacks and other addresses dropped. Verified by tests for "A click with an address" and "A click that calls", and by a click on an id that no node has being reported with `import.unsupported-construct`.
- [x] 4.5 Map `e@{ step: n }` to `animate e { effect trace; duration d; delay (n − 1) × d; repeat 1 }`, reading `config.flowchart.stepDuration` from the front matter in `packages/import/src/mermaid/index.ts`. Verified by tests for the three scenarios of "Flowchart step animation", for a step whose delay would pass 60 s being dropped, and for `step` together with `animate: true` writing both effects without `animate.conflict` in the self-check.
- [x] 4.6 Read `config.look` and `config.theme` in the front matter and write `theme` in flow, sequence and free sheets (an optional `theme` in `FlowSheet` and `SequenceSheet`). Verified by tests for the three scenarios of "Mermaid look and theme" and by a gantt chart with `look: handDrawn` reporting the setting as it does today.
- [x] 4.7 Run `pnpm import:docs` and add the flowchart, look and theme entries to `CHANGELOG.md`. Verified by the docs drift test and the docs tests in `pnpm test`.

## 5. Architecture alignment

- [x] 5.1 Add `constraints` to `FlowSheet` in `packages/import/src/writer.ts`, written as `row a, b` and `column a, b` in the `placement` block. Verified by a writer test and by `pnpm mdg validate` on the written sheet.
- [x] 5.2 Read `align row|column` in `packages/import/src/mermaid/architecture.ts`, resolving members at the end of the diagram; drop a directive with fewer than two members or an unknown member with `import.unsupported-construct`, and add the coverage entry `architecture.align` (mapped). Verified by tests for the two scenarios of "Architecture alignment".
- [x] 5.3 Import the three `align` examples of Mermaid's architecture page (column, row and grid) and draw them with `pnpm mdg export`. Verified by each export finishing without `layout.constraint-conflict`; a conflict is recorded in the decision note with the example that causes it, not hidden.

## 6. Kanban

- [x] 6.1 Add `preset`, the `sticky` kind and the list statements of a group (`layout`, `spacing`, `align`) to the free sheet of `packages/import/src/writer.ts`. Verified by a writer test whose output is the board of `docs/language/free.md` and by `pnpm mdg validate` on it.
- [x] 6.2 Write `packages/import/src/mermaid/kanban.ts`: columns and tasks by indentation, the three forms `id[Text]`, `[Text]` and a bare word, ids from the text when none is written, duplicates through the `IdMap`. Verified by tests for the three scenarios of "Mermaid kanban boards" and by the full example of Mermaid's page importing `complete` with its six columns in order.
- [x] 6.3 Keep `ticket`, `assigned` and `priority` in the sticky's `description`, read `config.kanban.ticketBaseUrl` and write `url`; drop other keys and a base that is not a web address. Verified by tests for the two scenarios of "Kanban card details" and for a task with `assigned` alone writing `description "knsv"`.
- [x] 6.4 Add the `kanban` section to the coverage table with Spanish notes, run `pnpm import:docs`, and draw the imported full example with `pnpm mdg export` under `technical.light` and `sketch.dark`. Verified by the docs drift test and by looking at both pictures: columns side by side at one height, every card readable.

## 7. Swimlanes and agentflow

- [x] 7.1 Let `FlowchartReader` read a swimlane: the `swimlane-beta` header with its optional direction, `TB` by default, and one `import.approximated` under `swimlane.lanes`. Verified by tests for the two scenarios of "Mermaid swimlane diagrams" and by the examples of Mermaid's swimlanes page importing `complete`.
- [x] 7.2 Write `packages/import/src/mermaid/agentflow.ts` over `FlowchartReader`: the header and its alias, `flow … end` as groups, `global … end`, and the three edge operators. Verified by tests for the four scenarios of "Mermaid agentflow diagrams".
- [x] 7.3 Map the six shape aliases, the `description` key, and drop `view`, `connector` lines and the other keys once for each element. Verified by tests for the three scenarios of "Agentflow shapes and metadata" and for a multi-line `@{ … }` block.
- [x] 7.4 Add the `swimlane` and `agentflow` sections to the coverage table with Spanish notes, run `pnpm import:docs`, and import the worked example of Mermaid's agentflow page as a corpus case. Verified by the docs drift test and by the corpus case compiling in the self-check.

## 8. Use case diagrams

- [x] 8.1 Move the use case element table (actor, use case, rectangle, boundary) out of `packages/import/src/plantuml/description.ts` into a module both front-ends import, changing no PlantUML output. Verified by the PlantUML tests and corpus passing unchanged.
- [x] 8.2 Write `packages/import/src/mermaid/usecase.ts`: `direction`, actors, the three use case forms, undeclared ends, `systemBoundary … end`, stereotypes and `note for`. Verified by tests for the four scenarios of "Mermaid use case diagrams".
- [x] 8.3 Read the relationships (associations with their marks, labels, `..> : include|extend`, `--|>`, edge ids, classes, styles and animation) and drop JSON tables and actor metadata with findings. Verified by tests for the four scenarios of "Use case relationships".
- [x] 8.4 Add the `usecase` section to the coverage table with Spanish notes, run `pnpm import:docs`, and import the complete example of Mermaid's page beside the same diagram written in PlantUML. Verified by the docs drift test and by a test that the two sheets declare the same elements and relations.

## 9. Integration

- [x] 9.1 Name the new types in `docs/features.md` and `docs/es/features.md`, and in `skills/meltemi-diagrams/reference/converting.md`, then run `pnpm skills:sync`. Verified by `pnpm skills:sync` leaving no difference afterwards and by the docs tests in `pnpm test`.
- [x] 9.2 Write the decision note in `docs/decisions/` with the next free number, from design.md, with what task 5.3 found. Verified by the note recording each decision of design.md and the outcome of 5.3, and by the docs tests in `pnpm test`.
- [x] 9.3 Import one source of each new type through the command line (`pnpm mdg import <file> --check --json`) and through the web application's import dialog, and compare the status and the findings. Verified by both giving the same status and the same finding codes for each source.
- [x] 9.4 Run `pnpm typecheck`, `pnpm lint`, `pnpm test` and `openspec validate mermaid-12-import --strict`. Verified by the four finishing without errors.

## Workflow follow-up

- Update the Purpose of `openspec/specs/mermaid-import/spec.md` to name kanban, swimlane, agentflow and use case diagrams when the change is archived.
- Archive the change with `/opsx:archive` after review.
