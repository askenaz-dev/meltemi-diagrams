## ADDED Requirements

### Requirement: Moved boxes keep clear
After each solving round, two overlapping boxes on one layer, at least one moved by the solver, SHALL be parted: one moves along an axis no `align` or `order` holds it on, away from the other to 40 px clear, keeping its side and pushing on the boxes in its way; the smallest move wins, and an unmoved box moves first only when no moved box can. Placed boxes SHALL never move. Boxes on different layers, or one inside the other, SHALL be left as they are.

#### Scenario: A column lands on a box
- **WHEN** a `layout auto` flow diagram with `direction LR` has `web -> app`, `app -- db1`, `app -- cache` and the nodes `db2` and `db3`, and declares `column db1, db2, db3`
- **THEN** no two of the six boxes overlap, the centres of `db1`, `db2` and `db3` share one x, and no `layout.overlap` is reported

#### Scenario: A row keeps its order
- **WHEN** a `layout auto` diagram with `direction LR` holds `db1`, `db2`, `db3`, `app` and `cache` in a group, `web` outside it, `web -> app`, `app -- db1`, `app -- cache`, and declares `column db1, db2, db3` and `row app, db1`
- **THEN** `web` is left of `app`, `app` is left of `db1`, the centres of `app` and `db1` share one y, and no box overlaps another

#### Scenario: A placed box stays
- **WHEN** an `assisted` diagram arranged one box per 240 px places `b` at (340, 100) and declares `column a, c`, which moves `a` and `c` onto `b`
- **THEN** `b` is centred at (340, 100), and neither `a` nor `c` overlaps it

#### Scenario: Another layer
- **WHEN** `a` is on the layer `back` and a `column a, c` moves it onto `b` on the main layer
- **THEN** `a` stays over `b`, and `c` does not overlap `b`

#### Scenario: Nothing may move
- **WHEN** a `manual` diagram places `a` and `b` at (100, 100) and declares `row a, b`
- **THEN** both keep their places and `layout.overlap` is reported
