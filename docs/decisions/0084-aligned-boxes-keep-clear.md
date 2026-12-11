# 0084 — Constraints keep the boxes they move clear of the others

## Context

On 2026-12-10, drawing the imported examples of Mermaid architecture `align` (change
`mermaid-12-import`, decision 0083) showed boxes on top of each other. The cause is in the layout,
not the importer: a hand-written flow with `direction LR`, `web -> app`, `app -- db1`,
`app -- cache` and `column db1, db2, db3` reports `layout.overlap` for `web` and `app` against
`db1` in `layout auto`. The constraint solver runs after the engine and moves free boxes to the
reference edge of each alignment (the first placed member, else the mean of the members), without
looking at any other box. No `layout.constraint-conflict` is reported, because the constraint does
hold. The moved boxes' connectors were also drawn straight, and so diagonal, among the engine's
orthogonal routes. The change is `aligned-boxes-keep-clear`.

## Decision

- **Separate inside the solver's rounds.** After each round of constraint moves, two overlapping
  boxes on one layer, at least one of which the solver moved, are parted. The rounds stop when
  nothing moves, or after 20 as before.
- **Along a free axis, keeping sides.** A box moves only along an axis no `align`, `row`, `column`
  or `order` holds it on, away from the other box and keeping the side it is on (same centre: the
  later box goes down or right), to the node spacing (40 px) clear. The boxes ahead that it would
  land on are pushed on the same way; a placed box, or one held on that axis, in the way rules the
  move out.
- **The smallest move, the engine's boxes last.** Every possible mover and axis is planned and the
  smallest total movement wins. A box no constraint moved costs far more as the first mover, so the
  engine's arrangement changes only when nothing else can move.
- **What may overlap stays.** Boxes on different layers, and a box inside another (a group or a
  container member), are left alone, as the composition check leaves them.
- **Moved connectors stay orthogonal.** In `auto` mode, an `auto` connector the engine routed, one
  of whose ends a constraint moved, is shaped as `orthogonal` through its anchors.

## Alternatives considered

- **Constraints in ELK** (layer and order constraints): ELK layered aligns only within a layer, the
  engine sits behind a replaceable adapter, and `assisted` mode needs the solver anyway.
- **A pass after the solver**: it could break a `distance` with no round left to repair it.
- **Pushing only the pair apart**: tried first; `app` went back and forth between `db1` and `web`
  until the rounds ran out.
- **The nearest free slot in either direction**: tried next; it put `app` right of the `db1` its
  east side connects to, and the connectors crossed boxes.
- **Another reference for alignments**: the documented rule (first placed member, else the mean)
  stays; the separation does not need it to change.

## Consequences

- Diagrams whose constraints put a box on another draw differently; no corpus snapshot or visual
  acceptance picture of the repository changed.
- An overlap that no free box can undo, such as two placed boxes in `manual`, is still reported by
  `layout.overlap`.
- `solveConstraints` gains an optional `SolverOptions` argument, off by default, so other callers
  keep the old behaviour.
- A connector with explicit sides can still loop once its boxes moved: in the column example
  without the row, `route e2 from app.east to db1.west` runs past `db1` after the column moved it
  above `app`. The router draws that, not the solver.
