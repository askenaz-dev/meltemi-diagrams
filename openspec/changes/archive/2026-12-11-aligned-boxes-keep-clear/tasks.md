# Tasks

## 1. Solver

- [x] 1.1 Give `solveConstraints` in `packages/layout/src/constraints.ts` an optional `SolverOptions` (`separate`, `mayOverlap`), off by default, and export the type from `packages/layout/src/index.ts`. Verified by `pnpm typecheck` and by the layout tests passing unchanged with it off.
- [x] 1.2 After each round, part the overlapping boxes of which the solver moved at least one: candidates along axes no `align` or `order` holds, away from the other box to the node spacing clear of it, pushing on the boxes ahead; the cheapest plan wins, a box no constraint moved costing more as the first mover; placed boxes and held axes never move. Verified by the scenarios "A column lands on a box", "A placed box stays" and "Nothing may move".
- [x] 1.3 Turn the pass on in `packages/layout/src/layout.ts`, leaving alone boxes on different layers and a box and what holds it. Verified by the scenarios "A row keeps its order" and "Another layer".

## 2. Connectors

- [x] 2.1 Shape as `orthogonal` an `auto` connector the engine routed whose end a constraint moved. Verified by the scenario "A moved end".

## 3. Tests and pictures

- [x] 3.1 Grid-engine tests in `packages/layout/test/engine.test.ts` and ELK tests in `packages/layout-elk/test/elk.test.ts` for the scenarios, each failing with the pass off. Verified by running them with `separate` false (red) and true (green).
- [x] 3.2 Draw the hand-written column example and the architecture example with `pnpm mdg export` and look at both pictures. Verified by no `layout.overlap` and by the pictures.
- [x] 3.3 Run the corpus snapshots and `pnpm acceptance:visual`. Verified by no snapshot or picture changing.

## 4. Docs

- [x] 4.1 Explain the separation and the moved connectors in the constraints section of `docs/language/layout.md` and `docs/es/language/layout.md`, and add the entry to `CHANGELOG.md`. Verified by the docs tests in `pnpm test`.
- [x] 4.2 Write the decision note in `docs/decisions/` from design.md. Verified by the docs tests in `pnpm test`.
- [x] 4.3 Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, the browser suites and `openspec validate aligned-boxes-keep-clear --strict`. Verified by all finishing without errors.
