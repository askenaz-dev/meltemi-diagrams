## Why

`row` and `column` constraints draw overlapping boxes in `layout auto`. The constraint solver runs
after the engine and moves free boxes onto the reference edge (the first placed member, else the
mean of the members), ignoring every other box. In a hand-written flow with `direction LR`
(`web -> app`, `app -- db1`, `app -- cache`) and `column db1, db2, db3`, the column lands on `web`
and `app`, and the picture reports `layout.overlap` while no constraint conflicts. The Mermaid
importer now writes `row` and `column` for architecture `align` (change `mermaid-12-import`), so
imported diagrams hit it too. Adding `order … vertical` separates the members from each other but
still leaves them on the other boxes.

The connectors of the moved boxes also change look: in `auto` mode the engine's routes are
orthogonal, but a relation whose end a constraint moved falls back to the anchor rules and is drawn
as a diagonal line.

## What Changes

- The solver keeps the boxes it moves clear of the others. When a box it moved overlaps another box
  on the same layer, one of the two moves along an axis no `align`, `row`, `column` or `order`
  holds it on, away from the other and the node spacing (40 px) clear of it, keeping the side it was
  on, and pushes on the boxes it would land on. The cheapest such move is taken, and a box the
  arrangement left alone moves only when no moved box can. Placed boxes never move, as before.
- Boxes that may overlap are left alone: boxes on different layers, and a box and what holds it.
- An overlap no free box can resolve is still reported by the existing `layout.overlap` check.
- In `auto` mode, an `auto` connector the engine routed, one of whose ends a constraint moved, is
  drawn orthogonal through its anchors, like the engine's other routes, instead of straight.
- The constraints section of `docs/language/layout.md` (and its Spanish page) explains both.

## Capabilities

### New Capabilities

### Modified Capabilities

- `layout-constraints`: solving keeps moved boxes clear of the others.
- `connector-routing`: an `auto` connector whose end a constraint moved stays orthogonal in `auto`
  mode.

## Impact

- `packages/layout/src/constraints.ts` (the solver gains an optional `separate` pass, exported
  through `SolverOptions`; the default stays off for other callers) and
  `packages/layout/src/layout.ts` (turns it on, says which boxes may overlap, and shapes moved
  connectors).
- Pictures change only for diagrams whose constraints moved a box onto another, and for the
  connectors of boxes constraints moved in `auto` mode. No corpus snapshot or visual acceptance
  picture of the repository changes.
- Tests in `packages/layout/test/engine.test.ts` (grid engine) and
  `packages/layout-elk/test/elk.test.ts` (ELK).
- A decision note in `docs/decisions/`.
