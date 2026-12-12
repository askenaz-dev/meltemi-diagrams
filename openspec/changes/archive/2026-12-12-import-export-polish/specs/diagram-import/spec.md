# Spec Delta

## MODIFIED Requirements

### Requirement: Ids and labels
Source ids that are not identifiers SHALL be rewritten deterministically (characters outside
`[A-Za-z0-9_]` become `_`, a leading digit gets the prefix `n`, collisions get `_2`, `_3`;
statement words such as `node` or `else` stay ids, since the language reads them by position), each with an `import.renamed-id` info finding. An element without a
label SHALL use its source id as its label. Diagram ids SHALL come from the PlantUML block name,
else the title, else the nearest Markdown heading, else the file stem, else the name the host
gives a source that has no file, else the diagram kind, rewritten the same way and unique in the
sheet. The name a host gives SHALL name diagrams only: the sheet's header comment SHALL name a
file only when the source has one. Each imported diagram of the result SHALL carry the name or
title its source gave it, or none.

#### Scenario: Renamed id keeps the visible text
- **WHEN** a flowchart declares `order-api[Order API]` and `1 --> order-api`
- **THEN** the sheet declares `order_api "Order API"` and `n1 "1"`, with two `import.renamed-id`
  findings

#### Scenario: A name for a source without a file
- **WHEN** an untitled `sequenceDiagram` is imported with no file name and the name `imported-sequence`
- **THEN** the sheet declares `diagram imported_sequence: sequence`, its header comment names `mermaid` and no file, and the result's diagram carries no title

#### Scenario: The title wins over the given name
- **WHEN** a `sequenceDiagram` with `title: Checkout flow` is imported with the name `imported-sequence`
- **THEN** the diagram is `checkout_flow` and the result's diagram carries the title `Checkout flow`

#### Scenario: A name with nothing to keep
- **WHEN** the given name is `///`
- **THEN** the diagram's id comes from the diagram kind, as without a name
