# mermaid-import Specification

## Purpose
Imports Mermaid flowcharts, sequence, C4, architecture, block, Gantt, kanban, swimlane, agentflow and use case diagrams. Import reports identify mapped, approximated and dropped constructs.

## Requirements

### Requirement: Mermaid diagram types
The Mermaid front-end SHALL read optional YAML front matter (`title`, and `config` which is
dropped, except `config.gantt.displayMode` and `config.gantt.topAxis` of a gantt, `config.look`,
`config.theme`, `config.flowchart.stepDuration` and `config.kanban.ticketBaseUrl`), `%%{init}%%`
directives (dropped) and `%%` comments, then the diagram keyword:
`flowchart` and `graph` (flow), `sequenceDiagram` (sequence), `C4Context`, `C4Container`,
`C4Component` and `C4Dynamic` (model and view, see c4-import), `architecture-beta` and
`architecture` (flow), `block-beta` and `block` (free), `gantt` (gantt), `kanban` (free),
`swimlane-beta`, `agentflow`, `agentflow-beta` and `usecase-beta` (flow). Every other keyword
(`classDiagram`, `stateDiagram`, `erDiagram`, `pie`, `C4Deployment`, `venn-beta`, `ishikawa-beta`,
`wardley-beta`, `cynefin-beta`, `treeView-beta`, `eventmodeling`, `railroad-beta`,
`railroad-ebnf-beta`, `railroad-abnf-beta`, `railroad-peg-beta`, …) SHALL fail with
`import.unsupported-diagram`; a keyword Mermaid has SHALL be reported as a type that is not
imported, and SHALL be recognised as Mermaid when the source has no file name. `accTitle` and
`accDescr` SHALL become `title` and `description` in every type.

#### Scenario: Front matter title
- **WHEN** a flowchart has front matter `title: Checkout`
- **THEN** the diagram is `checkout` with `title "Checkout"`

#### Scenario: A gantt is imported
- **WHEN** a source starts with `gantt`
- **THEN** the import's status is not `failed`, its diagram has type `gantt`, and no
  `import.unsupported-diagram` is reported

#### Scenario: Still unsupported
- **WHEN** a source starts with `pie`
- **THEN** the import fails with `import.unsupported-diagram`, whose hint names `gantt` among the
  imported types

#### Scenario: A newer type is known
- **WHEN** text without a file name starts with `venn-beta`
- **THEN** the format is `mermaid` and the import fails with `import.unsupported-diagram` saying
  that Mermaid `venn-beta` diagrams are not imported, with no `import.unknown-format`

#### Scenario: The newer flow types are imported
- **WHEN** four sources start with `kanban`, `swimlane-beta LR`, `agentflow TB` and
  `usecase-beta`
- **THEN** none fails with `import.unsupported-diagram`, the first has a diagram of type `free`
  and the others of type `flow`

#### Scenario: The hint names the newer types
- **WHEN** a source starts with `classDiagram`
- **THEN** the hint of `import.unsupported-diagram` names `kanban`, `swimlane-beta`,
  `agentflow` and `usecase-beta` among the imported types

### Requirement: Flowchart nodes and subgraphs
A flowchart SHALL become a flow diagram with `layout auto` and the direction (`TD` and `TB` as
`TB`, `BT`, `LR`, `RL`). Nodes SHALL map by shape: `[t]` and `(t)` to `node`, `{t}` to `decision`,
`[(t)]` to `data`; `([t])` to `node` with `shape pill`, `[[t]]` with `shape framed`, `((t))` with
`shape circle`, `>t]` with `shape flag`, `{{t}}` with `shape hexagon`, `[/t/]` with
`shape parallelogram`, `[/t\]` with `shape trapezoid`, each written as `style <id> { shape … }`
after the declaration; `(((t)))` to `shape circle`, `[\t\]` to `shape parallelogram` and `[\t/]`
to `shape trapezoid` with `import.approximated` (the double ring and the mirrored forms are not
drawn); the `@{ shape: …, label: … }` syntax by the same table of shape names. Labels SHALL drop
quotes, turn `<br>` into line breaks, decode `#quot;` style entities and Markdown strings
(approximated), and take the first `<pack>:fa-<name>` token of a node's label as the node's icon
`<pack>:<name>` when it can be drawn (see "Flowchart icon nodes"), dropping the tokens otherwise
(approximated). Nodes SHALL be declared once, in the innermost subgraph that mentions them; when sibling subgraphs mention the same node, the first to
close keeps it, as Mermaid does. `subgraph id [title]`, `subgraph title` and nested subgraphs
SHALL become groups; a subgraph's `direction` SHALL be dropped.

#### Scenario: Shapes
- **WHEN** a flowchart declares `a[Start]`, `b{Paid?}`, `c[(Orders)]` and `d{{Retry}}`
- **THEN** the sheet declares `node a "Start"`, `decision b "Paid?"`, `data c "Orders"` and
  `node d "Retry"` followed by `style d { shape hexagon }`, with no `import.approximated`

#### Scenario: Mirrored shape
- **WHEN** a flowchart declares `e[\Input\]`
- **THEN** the sheet declares `node e "Input"` with `style e { shape parallelogram }` and one
  `import.approximated` for `e`

#### Scenario: Node moved into a subgraph
- **WHEN** `a --> b` comes before `subgraph backend` that mentions `b`
- **THEN** `b` is declared inside `group backend` and the relation is kept

#### Scenario: An icon token in a label
- **WHEN** a flowchart declares `B["fa:fa-ban forbidden"]` and `hasIcon` accepts `fa:ban`
- **THEN** the sheet declares `node B "forbidden"` with `style B { icon "fa:ban" }`, and the
  token is not reported

#### Scenario: An icon token that cannot be drawn
- **WHEN** the same flowchart is imported and `hasIcon` accepts nothing
- **THEN** the sheet declares `node B "forbidden"` with no `icon`, and one
  `import.approximated`

### Requirement: Flowchart links
Links SHALL become relations, one per source and target pair of chains and `&` lists: `-->` as
`->`, `-.->` as `-->`, `==>` as `->` with `width 3`, `---` as `--` (a solid line), `-.-` as `---`
(a dashed line), `===` as `--` with `width 3`,
and longer links like `--->` the same as their short form. `<-->`, `<-.->` and `<==>` SHALL become
`<->`, `<-->` and `<->` with `width 3`; `--o` and `--x` SHALL set `arrowhead circle` and
`arrowhead cross`; `o--o` and `x--x` SHALL become `<->` with that head at both ends; link curves
(`linkStyle … interpolate <curve>` and `e1@{ curve: <curve> }`) SHALL become `routing polyline`
for `linear`, `routing orthogonal` for `step`, `stepBefore` and `stepAfter`, and `routing bezier`
for the other curves. Labels in `|t|` and `-- t -->` forms
SHALL become relation labels. Link ids (`e1@-->`) SHALL be kept as relation ids, and
`e1@{ animate: true }` or `animation: fast|slow` SHALL become `animate e1 { effect flow }`.
Relations that need a style SHALL be named `e<n>` in source order when the source gives no id; a
line without a head needs none.

#### Scenario: Chains and lists
- **WHEN** a flowchart has `a & b --> c -->|done| d`
- **THEN** the sheet has `a -> c`, `b -> c` and `c -> d: "done"`

#### Scenario: Open link
- **WHEN** a flowchart has `a --- b` and `c -.- d`
- **THEN** the sheet has `a -- b` and `c --- d`, neither named nor styled

#### Scenario: Thick open link
- **WHEN** a flowchart has `a === b`
- **THEN** the sheet has `a -- b as e1` with `style e1 { width 3 }`

#### Scenario: Two-way and circle ends
- **WHEN** a flowchart has `a <--> b` and `c --o d`
- **THEN** the sheet has `a <-> b`, and `c -> d` named and styled with `arrowhead circle`

### Requirement: Flowchart styles
`classDef` SHALL become `class` definitions and `classDef default` a `rule` for `node`,
`decision` and `data`; `class a,b name` and `a:::name` SHALL apply classes; `style id …` SHALL
become `style` statements; `linkStyle n,m …` and `linkStyle default …` SHALL style the relations
by their source index or with `rule relation`. `fill`, `stroke` and `color` SHALL map to the same
properties with quoted CSS values, `stroke-width` to `width`, and `stroke-dasharray` to
`line dashed`. Other CSS properties SHALL be dropped with `import.unsupported-construct`, as SHALL
`callback` and `call` lines and a `click` that calls a callback. `click <id> "<url>"` and
`click <id> href "<url>"` with an `http:` or `https:` address SHALL become `url "<url>"` in the
node's block; a tooltip or a link target SHALL be dropped with `import.approximated`, and any
other address with `import.unsupported-construct`.

#### Scenario: Class definition
- **WHEN** a flowchart has `classDef hot fill:#f96,stroke:#333,stroke-width:4px` and `a:::hot`
- **THEN** the sheet has `class hot { fill "#f96"; stroke "#333"; width 4 }` and `a` applies `hot`

#### Scenario: A click with an address
- **WHEN** a flowchart has `click B "https://www.github.com" "This is a tooltip for a link"` and
  `click C href "https://www.github.com" _blank`
- **THEN** the blocks of `B` and `C` have `url "https://www.github.com"`, each line is reported
  once with `import.approximated`, and neither with `import.unsupported-construct`

#### Scenario: A click that calls
- **WHEN** a flowchart has `click A callback "Tooltip for a callback"` and
  `click D "javascript:alert(1)"`
- **THEN** neither node has a `url`, and each line is reported with
  `import.unsupported-construct`

### Requirement: Mermaid sequence diagrams
`sequenceDiagram` SHALL become a sequence diagram: `participant` and `actor` with `as` aliases;
`participant x@{ "type": "boundary" }` and the other participant types to the same kinds, an
inline `"alias"` giving the label unless `as` gives one; `box [colour] title … end` to groups;
`create` before a message to `create`; `destroy` to `destroy`.
Messages SHALL map `->>` to `->`, `-->>` to `-->`, `-)` to `-> … { kind async }`, `--)` to
`--> … { kind async }`, `<<->>` to `<->`, `<<-->>` to `<-->`, `->` and `-->` to `->` and
`-->` with `arrowhead none`, and `-x` and `--x` to `->` and `-->` with `arrowhead cross`; a
message that needs a style SHALL be named `m<n>` in source order. `+` and `-` suffixes SHALL add
`activate` of the target and `deactivate` of the source after the message; `activate` and `deactivate` SHALL be kept. Notes `left of`,
`right of` and `over a,b` SHALL become notes. `loop`, `alt`/`else`, `opt`, `par`/`and`,
`critical`/`option` and `break` SHALL become fragments with ids `<operator><n>`, and `rect` a
`region` whose colour becomes a `fill` style. `autonumber` SHALL be kept, its values as
"Sequence numbering values" says; `autonumber off`, `link` and `links` SHALL be dropped.

#### Scenario: Activation shorthand
- **WHEN** a sequence has `Alice->>+John: Hello` and `John-->>-Alice: Hi`
- **THEN** the sheet has `Alice -> John: "Hello"`, `activate John`, `John --> Alice: "Hi"` and
  `deactivate John`

#### Scenario: Alternatives
- **WHEN** a sequence has `alt ok … else declined … end`
- **THEN** the sheet has `alt alt1 "ok" { … } else "declined" { … }`

#### Scenario: A lost message keeps its cross
- **WHEN** a sequence has `Alice-xJohn: Lost` and `Alice->John: Open`
- **THEN** the sheet has `Alice -> John: "Lost" as m1` with `style m1 { arrowhead cross }` and
  `Alice -> John: "Open" as m2` with `style m2 { arrowhead none }`, neither
  `import.approximated`

#### Scenario: An inline alias
- **WHEN** a sequence declares `participant API@{ "type": "boundary", "alias": "Public API" }`
- **THEN** the sheet declares `boundary API "Public API"`

#### Scenario: The external alias wins
- **WHEN** a sequence declares
  `participant API@{ "type": "boundary", "alias": "Internal Name" } as External Name`
- **THEN** the sheet declares `boundary API "External Name"`

### Requirement: Mermaid architecture diagrams
`architecture-beta` SHALL become a flow diagram with `layout auto`: `group id(icon)[t] [in p]` to
nested groups, `service id(icon)[t] [in g]` to nodes, `junction id [in g]` to a node with an empty
label (approximated). Built-in icons SHALL map to Tabler icons (`cloud` to `tabler:cloud`,
`database` to `tabler:database`, `disk` to `tabler:device-floppy`, `internet` to `tabler:world`,
`server` to `tabler:server`) as `icon` styles; `pack:name` icons SHALL be kept when `hasIcon`
accepts them or the pack is `tabler`, and dropped otherwise with `import.unsupported-construct`.
Edges `a:L -- R:b` SHALL become named relations with `route` statements from the given sides
(`L` west, `R` east, `T` north, `B` south), `-->` and `<--` setting the arrowhead
direction, `<-->` becoming `<->`, `--` becoming the line token `--`, and `{group}` modifiers relating
the services' groups.

#### Scenario: Sides become ports
- **WHEN** an architecture diagram has `db:L -- R:server`
- **THEN** the sheet has `db -- server as e1` and `route e1 from db.west to server.east`, with no
  `style` statement for `e1`

#### Scenario: Arrow edge
- **WHEN** an architecture diagram has `db:L --> R:server`
- **THEN** the sheet has `db -> server as e1` with its route, and `import.unsupported-construct` is not reported

### Requirement: Mermaid block diagrams
`block-beta` SHALL become a free composition: `columns n` (or one column per item of the first
row when absent) sets a grid of cells 168 wide and 84 tall; items fill rows left to right, `:n`
spans `n` columns, `space` and `space:n` leave cells empty, and nested `block:id:span … end`
becomes an untitled group (`group id ""`) with its own columns, whose children are placed from its
interior, `groupPadding` below its top edge. Every box SHALL get a `place` at its cell's centre and a
`size` of its span's width minus 28 by 56; every group a `place` and `size` around its cells.
Shapes SHALL map to `shape` (`[t]` rectangle, `(t)` rounded, `([t])` pill, `((t))` circle,
`{t}` diamond, `[(t)]` cylinder, `{{t}}` hexagon, `[[t]]` framed, `>t]` flag, `[/t/]`
parallelogram, `[/t\]` trapezoid; `(((t)))` circle, `[\t\]` parallelogram and `[\t/]` trapezoid
approximated). Block arrows `id<["t"]>(dir)` SHALL become boxes with `shape arrow` (approximated
when the direction is not left to right). Links, `classDef`, `class` and `style` SHALL map as in
flowcharts.

#### Scenario: Spans on a grid
- **WHEN** a block diagram has `columns 3`, then `a b c`, then `d:2 e`
- **THEN** `d` is placed across the first two cells of the second row with width 308, and `e` in
  the third cell

#### Scenario: Block shapes
- **WHEN** a block diagram declares `a{{"Hex"}}` and `b[/"Lean"/]`
- **THEN** the sheet declares `box a "Hex"` with `style a { shape hexagon }` and `box b "Lean"`
  with `style b { shape parallelogram }`, without `import.approximated`

#### Scenario: Nested block
- **WHEN** a block diagram has `block:services … end` holding `a` and `b`
- **THEN** the sheet declares `group services ""` with `a` and `b` placed from 16 px below its top
  edge, and no `layout.container-margin` is reported

### Requirement: Mermaid gantt charts
`gantt` SHALL become a gantt chart: `title` (and `accTitle` when there is no title) to `title`,
`accDescr` (one line or `{ … }`) to `description`, `section <name>` to `section <id> "<name>"` with
the id from the name (`slugId`, unique), each task line `<name> : <metadata>` to a `task`, a
`milestone` (tag `milestone`) or a `marker` (tag `vert`) with the name as label, the tags `done`,
`active` and `crit` to `done`, `active` and `critical`, `click <id> href "<url>"` to `url` in the
task's block, `%%` comments to `//` comments before the next statement, and tasks before the first
section at the chart's top level. A task's id SHALL be its written id through `sanitizeId`, or
Mermaid's own `task<n>` when it has none; an id equal to a clause word (`for`, `to`, `after`…) or
taken SHALL be renamed with `import.renamed-id`. `click <id> call <callback>(…)` SHALL be dropped as
`gantt.click` (warning); an `after` or `until` id the chart does not declare SHALL be dropped as
`gantt.after` (warning); a line that cannot be read SHALL be `import.syntax` with a "Not imported"
comment, as in the other front-ends. Every construct SHALL appear in the coverage table `gantt` in
English and Spanish.

#### Scenario: The owner's roadmap
- **WHEN** `corpus/import/mermaid/gantt-roadmap.mmd` (the owner's source) is imported
- **THEN** the status is `complete` with no finding, the sheet is `corpus/import/mermaid/gantt-roadmap.meltemi` (sections `tecnologia`, `nuevo_flujo_genai_hub` and `i_d`; `task tec1 "Prueba de concepto con el equipo de Arquitectura" after tec0 for 10d`), and it validates with no diagnostic

#### Scenario: Tags and a link
- **WHEN** a task is `Deploy :crit, done, dep1, 2026-06-01, 2d` followed by `click dep1 href "https://ci.example.com"`
- **THEN** the sheet has `task dep1 "Deploy" from 2026-06-01 for 2d done critical { url "https://ci.example.com" }`

#### Scenario: A callback
- **WHEN** the chart has `click dep1 call openTicket("dep1")`
- **THEN** `gantt.click` is reported as dropped (warning) and nothing of it is written

#### Scenario: A missing predecessor
- **WHEN** a task is `Test :t1, after build, 3d` and no task is `build`
- **THEN** `gantt.after` is reported and the task follows the previous task

### Requirement: Mermaid gantt schedules
The front-end SHALL parse dates with the chart's `dateFormat` (every dayjs token Mermaid documents:
`YYYY`, `YY`, `Q`, `M`, `MM`, `MMM`, `MMMM`, `D`, `DD`, `Do`, `DDD`, `DDDD`, `X`, `x`, `H`, `HH`, `h`,
`hh`, `a`, `A`, `m`, `mm`, `s`, `ss`, `S`, `SS`, `SSS`, `Z`, `ZZ`; `YYYY-MM-DD` by default) and write
them as ISO dates, a time only when it is not midnight; zones (`Z`, `ZZ`) SHALL be dropped with
`import.approximated`, and a format without a day SHALL put dates on the import's day (the option
`today`, the machine's day by default), approximated once. Every metadata form SHALL map: a start date
to `from`, `after a b` to `after a, b`, an end date to `to` the day before (Mermaid's end is
exclusive) unless `inclusiveEndDates` is written or the end has a time, `until a b` to `until a, b`,
and a duration `ms`, `s`, `m`, `h`, `d`, `w`, `M` or `y` (decimals kept) to `s` (milliseconds rounded
up, approximated), `s`, `min`, `h`, `d`, `w` (`7n` d when the chart excludes days), and days for `M`
and `y` computed from Mermaid's schedule (approximated, naming both). A milestone SHALL be `at` its
start plus half its duration, or `after` its dependency when it has one (a duration then
approximated). The front-end SHALL replay Mermaid's scheduling (the latest end of `after`, the previous
task by default, the import's day for a start it cannot find, ends pushed past excluded days, `until`
the earliest start) and report each task whose Meltemi dates differ from Mermaid's, once, as
`import.approximated` (`gantt.schedule`) with both dates; a start date on an excluded day SHALL be
written as the next working day with that finding. A date that cannot be read SHALL be `import.syntax`
on the task, which is written without that clause.

#### Scenario: Mermaid's dates kept
- **WHEN** the owner's source is imported
- **THEN** the sheet's tasks resolve to the dates Mermaid draws: tec0 1–5 June, tec1 8–19 June, tec2 22 June, flu0 15–17 June, flu1 18 June–1 July, flu2 2–15 July, flu3 16–29 July, sdlc0 1 July–11 August, sdlc1 3–7 August and sdlc2 10–28 August 2026

#### Scenario: Another date format and an exclusive end
- **WHEN** a chart has `dateFormat DD/MM/YYYY` and `Design :d1, 01/06/2026, 06/06/2026`
- **THEN** the sheet has `task d1 "Design" from 2026-06-01 to 2026-06-05`

#### Scenario: Weeks under exclusions
- **WHEN** a chart with `excludes weekends` has `Build :b1, 2026-06-01, 1w`
- **THEN** the sheet has `task b1 "Build" from 2026-06-01 for 7d`, the dates Mermaid draws, and no finding

#### Scenario: A month
- **WHEN** a chart has `Pilot :p1, 2026-01-31, 1M`
- **THEN** the sheet has `for 28d` and `import.approximated` names `1M` and `28d`

#### Scenario: A start on Saturday
- **WHEN** a chart with `excludes weekends` has `Kick-off :k1, 2026-06-06, 2d`
- **THEN** the sheet has `from 2026-06-08 for 2d` and `import.approximated` (`gantt.schedule`) gives
  Mermaid's start, 2026-06-06, and Meltemi's, 2026-06-08

#### Scenario: An unreadable date
- **WHEN** a chart with the default format has, after another task, `Fix :f1, 2026-13-45, 2d`
- **THEN** `import.syntax` is reported on the task, the status is `partial`, and the sheet has
  `task f1 "Fix" for 2d`, which follows the task before it

### Requirement: Mermaid gantt calendars and axes
`excludes` SHALL become `exclude` (`weekends`, weekday names and dates; several lines add up),
`weekend friday` SHALL make `weekends` Friday and Saturday (`exclude friday, saturday`), `includes`
SHALL become `include`, `weekday <day>` SHALL become `weekStart <day>` (and `weekStart sunday`,
Mermaid's default, SHALL be written when `tickInterval` is in weeks and no `weekday` is),
`tickInterval <n><unit>` SHALL become `ticks` (`millisecond` as `1s`, approximated), `axisFormat`
SHALL be kept with `%c`, `%x` and `%X` expanded to their d3 forms and `%L` and `%Z` dropped
(approximated), `topAxis` and `config.gantt.topAxis` SHALL become `axis both`,
`config.gantt.displayMode: compact` SHALL become `display compact`, `todayMarker off` SHALL write
nothing, no `todayMarker` SHALL write `today` (Mermaid draws the line by default), and a styled
`todayMarker` SHALL write `today` with `import.approximated` (`gantt.todayMarker`, the style
dropped). An `excludes` value that is not `weekends`, a weekday or a date SHALL be dropped as
`gantt.excludes` (warning).

#### Scenario: The owner's calendar
- **WHEN** the owner's source (`axisFormat %d %b`, `excludes weekends`, no `todayMarker`) is imported
- **THEN** the sheet has `axisFormat "%d %b"`, `exclude weekends` and `today`, in that order, before
  the first section

#### Scenario: A Friday weekend
- **WHEN** a chart has `excludes weekends` and `weekend friday`
- **THEN** the sheet has `exclude friday, saturday`

#### Scenario: Compact from the front matter
- **WHEN** a chart's front matter has `config:` / `gantt:` / `displayMode: compact` and `barGap: 6`
- **THEN** the sheet has `display compact` and `barGap` is reported dropped as `mermaid.config`

#### Scenario: An exclusion that is no day
- **WHEN** a chart has `excludes holidays`
- **THEN** `gantt.excludes` is reported as dropped and no `exclude` statement is written

### Requirement: Sequence half arrows
The sixteen half-arrow tokens of Mermaid 11.13 SHALL be read as messages: `-|\`, `-|/`, `-\\` and
`-//` as `->` from the left participant to the right one, their reverse forms `/|-`, `\|-`, `//-`
and `\\-` as `->` from the right participant to the left one, and each of the eight with a doubled
dash as `-->`. Each SHALL be reported with `import.approximated`, the half head being drawn as the
message's own head, and SHALL NOT make the import partial.

#### Scenario: Half arrows are messages
- **WHEN** a sequence has `Alice-|\John: Ping` and `John--|/Alice: Pong`
- **THEN** the sheet has `Alice -> John: "Ping"` and `John --> Alice: "Pong"`, two
  `import.approximated` findings, and the status is `complete`

#### Scenario: A reverse half arrow
- **WHEN** a sequence has `Alice//-John: Ack`
- **THEN** the sheet has `John -> Alice: "Ack"` and one `import.approximated`

#### Scenario: An unfinished token
- **WHEN** a sequence has `Alice-|John: Hi`
- **THEN** `import.syntax` points at the line, the line is kept as a comment in the sheet, and the
  status is `partial`

### Requirement: Sequence central connections
A message written with `()` beside its arrow (`A->>()B`, `A()->>B`, `A()->>()B`) SHALL be read as
a message between the two participants, and `()` SHALL never become part of a participant's name.
`()` at the target SHALL set `arrowhead circle` and `()` at the source `arrowtail circle`, each
message reported once with `import.approximated`.

#### Scenario: A connection at the target
- **WHEN** a sequence declares `participant Alice` and `participant John` and has
  `Alice->>()John: Hello John`
- **THEN** the sheet declares no participant but `Alice` and `John`, has
  `Alice -> John: "Hello John" as m1` with `style m1 { arrowhead circle }`, one
  `import.approximated` and no `import.renamed-id`

#### Scenario: A connection at both ends
- **WHEN** a sequence has `John()->>()Alice: Great!`
- **THEN** the sheet has `John -> Alice: "Great!" as m1` whose style sets `arrowtail circle` and
  `arrowhead circle`

#### Scenario: A connection without a participant
- **WHEN** a sequence declares `participant Alice` and has `Alice->>(): Hello`
- **THEN** `import.syntax` points at the line, the sheet declares no participant but `Alice`, and
  the status is `partial`

### Requirement: Sequence numbering values
`autonumber <start> <increment>` SHALL be read with whole numbers or decimals of up to two places.
The sheet SHALL get `autonumber <n>` with the whole part of the start. A start with decimals, or
an increment other than 1, SHALL be reported once with `import.approximated`; any other value
SHALL be reported with `import.syntax` and SHALL write no `autonumber`.

#### Scenario: Decimal numbering
- **WHEN** a sequence has `autonumber 10.5 0.5`
- **THEN** the sheet has `autonumber 10`, one `import.approximated`, and the status is `complete`

#### Scenario: Not a number Mermaid reads
- **WHEN** a sequence has `autonumber 1.234`
- **THEN** `import.syntax` points at the line and the sheet has no `autonumber` statement

### Requirement: Architecture alignment
`align row a b …` and `align column a b …` of an architecture diagram SHALL become the constraints
`row a, b, …` and `column a, b, …` in the sheet's `placement` block, the members in the written
order. A directive with fewer than two members, or one that names something other than a declared
service or junction, SHALL be dropped with `import.unsupported-construct` and SHALL NOT make the
import partial.

#### Scenario: A column of databases
- **WHEN** an architecture diagram declares the services `db1`, `db2`, `db3` and `mcp` and has
  `align column db1 db2 db3`
- **THEN** the sheet's `placement` block has `column db1, db2, db3`, no `import.syntax` is
  reported, and the status is `complete`

#### Scenario: A directive that cannot hold
- **WHEN** the same diagram has `align row db1` and `align row db1 ghost`
- **THEN** the sheet has no `row` statement, each line is reported with
  `import.unsupported-construct`, and the status is `complete`

### Requirement: Flowchart icon nodes
A node written `@{ icon: "<pack>:<name>" }` SHALL keep its icon when `hasIcon` accepts the name or
the pack is `tabler`: without `form` as `icon` with `shape icon`, and with `form` (`square`,
`circle`, `rounded`) as `icon` with `iconPosition center` on a node of that `shape`. `pos: "t"`
SHALL set `labelPosition top`, and `h` SHALL set `iconSize` within 8 to 128. An icon that cannot
be drawn SHALL be dropped with `import.unsupported-construct`, the node and its label kept.

#### Scenario: An icon in a square
- **WHEN** a flowchart declares
  `A@{ icon: "fa:user", form: "square", label: "User Icon", pos: "t", h: 60 }` and `hasIcon`
  accepts `fa:user`
- **THEN** the sheet declares `node A "User Icon"` whose style sets `icon "fa:user"`,
  `shape square`, `iconPosition center`, `labelPosition top` and `iconSize 60`, with no finding
  for `icon`, `form`, `pos` or `h`

#### Scenario: An icon alone
- **WHEN** a flowchart declares `A@{ icon: "tabler:user", label: "User" }`
- **THEN** the sheet declares `node A "User"` whose style sets `icon "tabler:user"` and
  `shape icon`

#### Scenario: An icon that cannot be drawn
- **WHEN** a flowchart declares `A@{ icon: "fa:user", label: "User" }` and `hasIcon` accepts
  nothing
- **THEN** the sheet declares `node A "User"` with no `icon`, one `import.unsupported-construct`
  names `fa:user`, and the status is `complete`

### Requirement: Flowchart shapes with a counterpart
The `@{ shape: … }` names `cloud` and `person` SHALL become `shape cloud` and `shape person`.
`datastore` and `data-store` SHALL become a `data` element; `notch-pent`, `loop-limit` and
`notched-pentagon` `shape pentagon`; and `lin-doc`, `lined-document`, `docs`, `documents`,
`st-doc`, `stacked-document`, `tag-doc` and `tagged-document` `shape document`, these three
groups with `import.approximated`. A name with no counterpart SHALL be drawn as a `node` with
`import.approximated`.

#### Scenario: Cloud and person
- **WHEN** a flowchart declares `C@{ shape: cloud, label: "CDN" }` and `D@{ shape: person }`
- **THEN** the sheet declares `node C "CDN"` with `style C { shape cloud }` and `node D` with
  `style D { shape person }`, neither `import.approximated`

#### Scenario: A data store
- **WHEN** a flowchart declares `E@{ shape: datastore, label: "Store" }`
- **THEN** the sheet declares `data E "Store"` with one `import.approximated`

#### Scenario: A shape without a counterpart
- **WHEN** a flowchart declares `F@{ shape: bucket }`
- **THEN** the sheet declares `node F` without a `shape` style, and one `import.approximated`
  names `bucket`

### Requirement: Flowchart step animation
An edge with `e@{ step: <n> }`, `n` a positive whole number, SHALL get `animate e { effect trace;
duration <d>; delay <(n − 1) × d>; repeat 1 }`, where `d` is `config.flowchart.stepDuration` in
seconds, or one second, and a delay of zero is not written. Each SHALL be reported with
`import.approximated`, the steps playing once. Any other `step`, or one whose delay would exceed
60 seconds, SHALL be dropped with `import.unsupported-construct`.

#### Scenario: Two steps
- **WHEN** a flowchart has `Client e1@--> API`, `API e2@--> Cache`, `e1@{ step: 1 }` and
  `e2@{ step: 2 }`
- **THEN** the sheet has `animate e1 { effect trace; duration 1s; repeat 1 }` and
  `animate e2 { effect trace; duration 1s; delay 1s; repeat 1 }`, with two `import.approximated`

#### Scenario: A step duration
- **WHEN** the same flowchart has front matter `config.flowchart.stepDuration: 0.5`
- **THEN** both effects have `duration 500ms` and that of `e2` has `delay 500ms`

#### Scenario: A step that is not a step
- **WHEN** a flowchart has `e1@{ step: first }` and `e2@{ step: 0 }`
- **THEN** the sheet has no `animate` statement, each line is reported with
  `import.unsupported-construct`, and the status is `complete`

### Requirement: Mermaid look and theme
In the flow, sequence and free sheets it writes, the front-end SHALL set `theme "sketch.light"`
for `config.look: handDrawn`, `theme "technical.dark"` for `config.theme: dark`, and
`theme "sketch.dark"` for both. Any other `look`, `theme` or `layout` value SHALL be dropped with
`import.unsupported-construct`, the sheet keeping the default theme.

#### Scenario: A hand-drawn flowchart
- **WHEN** a flowchart has front matter `config.look: handDrawn`
- **THEN** its diagram has `theme "sketch.light"` and no finding names `look`

#### Scenario: Hand-drawn and dark
- **WHEN** a sequence diagram has front matter `config.look: handDrawn` and `config.theme: dark`
- **THEN** its diagram has `theme "sketch.dark"`

#### Scenario: A look without a counterpart
- **WHEN** a flowchart has front matter `config.look: neo` and `config.theme: forest`
- **THEN** its diagram has no `theme` statement, each setting is reported with
  `import.unsupported-construct`, and the status is `complete`

### Requirement: Mermaid kanban boards
`kanban` SHALL become a free composition with `preset board` and `layout auto`: one untitled group
`board` with `layout row`, `spacing 24` and `align stretch`, holding for each column a group with
`layout column` and `spacing 12`, titled with the column's title, and for each task indented under
a column a `sticky` with its text, all in source order. A column or task written without an id
SHALL take one from its text, rewritten as source ids are.

#### Scenario: A board of two columns
- **WHEN** a kanban has the column `todo[Todo]` with the task `docs[Create Documentation]` and the
  column `[In progress]` with the task `id6[Create renderer]`
- **THEN** the sheet has `group board ""` holding `group todo "Todo"` with
  `sticky docs "Create Documentation"` and `group In_progress "In progress"` with
  `sticky id6 "Create renderer"`, each column with `layout column`, no `place` statement, and the
  status is `complete`

#### Scenario: A task without an id
- **WHEN** a kanban has the column `Todo` with the task `[Create Documentation]`
- **THEN** the sheet has `group Todo "Todo"` holding
  `sticky Create_Documentation "Create Documentation"`

#### Scenario: A line that is neither a column nor a task
- **WHEN** a kanban has the line `id3[Unclosed`
- **THEN** `import.syntax` points at the line, the line is kept as a comment in the sheet, and the
  status is `partial`

### Requirement: Kanban card details
Task metadata `@{ ticket, assigned, priority }` SHALL be kept in the sticky's `description`: the
values present, joined by ` · ` in that order, reported with `import.approximated`. With
`config.kanban.ticketBaseUrl` and a `ticket`, the sticky SHALL get `url`, the base with `#TICKET#`
replaced by the ticket; a base that is not an `http:` or `https:` address, and any other metadata
key, SHALL be dropped with `import.unsupported-construct`.

#### Scenario: Details and a ticket link
- **WHEN** a kanban has front matter
  `config.kanban.ticketBaseUrl: 'https://yourproject.atlassian.net/browse/#TICKET#'` and the task
  `id3[Update Database Function]@{ ticket: MC-2037, assigned: 'knsv', priority: 'High' }`
- **THEN** the block of `sticky id3` has `description "MC-2037 · knsv · High"` and
  `url "https://yourproject.atlassian.net/browse/MC-2037"`, with one `import.approximated`

#### Scenario: A base that is not a web address
- **WHEN** the same kanban has `config.kanban.ticketBaseUrl: 'javascript:alert(1)//#TICKET#'`
- **THEN** `sticky id3` has its `description` and no `url`, and the setting is reported with
  `import.unsupported-construct`

### Requirement: Mermaid swimlane diagrams
`swimlane-beta [direction]` SHALL be read by the flowchart rules, its direction as the flow
direction (`TB` without one): nodes, links, classes and styles as in flowcharts, and each
`subgraph` as a group titled with the lane's label, in source order. The diagram SHALL be reported
once with `import.approximated`, lanes being drawn as groups and not as bands across the sheet.

#### Scenario: Lanes become groups
- **WHEN** a source is `swimlane-beta LR` with `subgraph sales [Sales team]` holding
  `lead[Qualify lead]` and `quote[Prepare quote]`, `subgraph finance [Finance team]` holding
  `review[Review terms]` and `approve[Approve quote]`, and `lead --> quote --> review --> approve`
- **THEN** the sheet is a flow diagram with `direction LR`, `group sales "Sales team"` holding
  `node lead "Qualify lead"` and `node quote "Prepare quote"`, `group finance "Finance team"`
  holding the other two, the relations `lead -> quote`, `quote -> review` and `review -> approve`,
  exactly one `import.approximated`, and the status `complete`

#### Scenario: A line the flowchart rules cannot read
- **WHEN** a swimlane diagram has the line `lead --=> quote`
- **THEN** `import.syntax` points at the line and the status is `partial`

### Requirement: Mermaid agentflow diagrams
`agentflow` and `agentflow-beta`, with an optional direction, SHALL become a flow diagram with
`layout auto`: `flow id["Title"] … end` blocks as nested groups, nodes declared in a
`global … end` block at the top level whatever block mentions them, and nodes and edge labels as
in flowcharts. `-->` SHALL become `->`, `-.-` the dashed line `---`, and `--x` `->` with
`arrowhead cross`.

#### Scenario: Flows become groups
- **WHEN** a source is `agentflow TB` with `flow team["Content Team"]` holding
  `flow writer["Writer"]`, which holds `compose["Compose draft"]@{ shape: task }`
- **THEN** the sheet has `group team "Content Team"` holding `group writer "Writer"` holding
  `node compose "Compose draft"`

#### Scenario: A shared node stays outside
- **WHEN** an agentflow has `global`, `corpus["Shared corpus"]@{ shape: refdoc }` and `end`, then
  `flow summariser["Summariser"]` holding `summarise["Summarise"]@{ shape: task }` and
  `summarise -.- corpus`
- **THEN** `corpus` is declared outside `group summariser`, and the sheet has
  `summarise --- corpus`

#### Scenario: The three edges
- **WHEN** an agentflow has `check -- yes --> ship`, `fix --x check` and `fix -.- logs`
- **THEN** the sheet has `check -> ship: "yes"`, `fix -> check as e1` with
  `style e1 { arrowhead cross }`, and `fix --- logs`

#### Scenario: A flow that is not closed
- **WHEN** an agentflow has `flow writer["Writer"]` with no `end`
- **THEN** `import.syntax` points at the line of the block and the status is `partial`

### Requirement: Agentflow shapes and metadata
The agentflow shape aliases SHALL map `task` to a `node`, `decision` to a `decision`, `tool` to
`shape framed`, `input` to `shape parallelogram`, `action` to `shape hexagon`, and `refdoc` to
`shape document` with `import.approximated`; other names by the flowchart tables. The
`description` key of `@{ … }` SHALL become the element's `description`. `view: collapsed`,
`connector` lines and the other keys SHALL be dropped with `import.unsupported-construct`, once
for each element.

#### Scenario: The aliases
- **WHEN** an agentflow declares `brief["Brief"]@{ shape: input }`,
  `draft["Draft copy"]@{ shape: task }`, `spellcheck["spell_check"]@{ shape: tool }`,
  `guide["Style guide"]@{ shape: refdoc }` and `publish["Publish"]@{ shape: action }`
- **THEN** the sheet declares `node brief "Brief"` with `style brief { shape parallelogram }`,
  `node draft "Draft copy"` without a `shape` style, `node spellcheck "spell_check"` with
  `shape framed`, `node guide "Style guide"` with `shape document` and one `import.approximated`,
  and `node publish "Publish"` with `shape hexagon`

#### Scenario: A description is kept
- **WHEN** an agentflow declares
  `fetch["fetch"]@{ shape: tool, description: "Reads the forecast" }`
- **THEN** the block of `fetch` has `description "Reads the forecast"`

#### Scenario: Keys that are not drawn
- **WHEN** an agentflow has
  `researcher@{ model: "claude-sonnet-4-20250514", instruction: "Research and cite sources." }`
- **THEN** `researcher` has no `description`, one `import.unsupported-construct` names `model` and
  `instruction`, and the status is `complete`

### Requirement: Mermaid use case diagrams
`usecase-beta` SHALL become a flow diagram with `layout auto` and its `direction`: an `actor` as a
`node` with `shape person`; a use case written `id("t")`, as a quoted string or only as the end of
a relationship as a `node` with `shape ellipse`; `id[t]` as a `node`; and `systemBoundary … end`
as a group holding its declarations. `<<stereotype>>` SHALL become the description `«stereotype»`
(approximated), and `note for x "t"` a `note` joined to `x` by the dashed line `---`.

#### Scenario: An actor, a use case and a boundary
- **WHEN** a source is `usecase-beta` with `direction LR`, `actor Customer("Customer")`,
  `systemBoundary "Order system"` holding `Checkout("Place order")`, and `Customer --> Checkout`
- **THEN** the sheet is a flow diagram with `direction LR`, `node Customer` with
  `style Customer { shape person }`, `group Order_system "Order system"` holding
  `node Checkout "Place order"` with `style Checkout { shape ellipse }`, and `Customer -> Checkout`

#### Scenario: An end that is not declared
- **WHEN** a use case diagram has `actor User` and `User --> Login`
- **THEN** the sheet declares `node Login` with `style Login { shape ellipse }`

#### Scenario: A note
- **WHEN** a use case diagram has `note for Login "Requires a session"`
- **THEN** the sheet has a `note` with that text and `note1 --- Login`

#### Scenario: A boundary that is not closed
- **WHEN** a use case diagram has `systemBoundary "Orders"` with no `end`
- **THEN** `import.syntax` points at the line of the boundary and the status is `partial`

### Requirement: Use case relationships
Use case relationships SHALL become relations: `-->` as `->`, `<--` reversed, `--` as the line
`--`, `--o` and `o--` with a `circle` head and `--x` and `x--` with a `cross` head at the marked
end, `--|>` with `arrowhead triangleOutline`, and `A ..> : include B` and `A ..> : extend B` as
`A --> B` labelled `«include»` and `«extend»`. Labels, edge ids, classes, styles and animation
SHALL map as in flowcharts; JSON tables and actor metadata SHALL be dropped with
`import.unsupported-construct`.

#### Scenario: Include and generalisation
- **WHEN** a use case diagram has `Checkout ..> : include Payment` and `Admin --|> Person`
- **THEN** the sheet has `Checkout --> Payment: "«include»"` and `Admin -> Person as e1` with
  `style e1 { arrowhead triangleOutline }`

#### Scenario: Marked ends
- **WHEN** a use case diagram has `User --o Start` and `Finish x-- Support`
- **THEN** the sheet has `User -> Start as e1` with `style e1 { arrowhead circle }`, and
  `Finish -- Support as e2` with `style e2 { arrowtail cross }` and no `arrowhead`

#### Scenario: A relationship word that is not one
- **WHEN** a use case diagram has `Checkout ..> : merge Payment`
- **THEN** `import.syntax` points at the line, the line is kept as a comment in the sheet, and the
  status is `partial`

#### Scenario: Actor metadata
- **WHEN** a use case diagram has `actor Hollow("Hollow actor")@{ type: hollow }`
- **THEN** the sheet declares `node Hollow "Hollow actor"` with `style Hollow { shape person }`,
  and one `import.unsupported-construct`
