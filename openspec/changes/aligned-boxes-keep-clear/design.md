## Context

Constraints (`align`, `row`, `column`, `order`, `distance`) hold in every layout mode. In `auto`
and `assisted` the engine arranges the free boxes first; `solveConstraints` then moves free boxes
until each constraint holds, for up to 20 rounds, and reports what still fails as
`layout.constraint-conflict`. An alignment takes the first placed member as its reference, else
the mean of the members. Nothing in the solver looks at boxes outside the constraint, so a member
moved to the mean can land on a box the engine put there. The composition check then reports
`layout.overlap`, but the picture is already wrong.

Connectors follow the engine's routes in `auto` mode unless an end moved because of a constraint,
in which case the route is rebuilt from the anchors. For `routing auto` that means the anchor rules,
which join two anchors with a straight line, so these connectors come out diagonal among orthogonal
ones.

## Goals / Non-Goals

**Goals:**

- No overlap in `auto` or `assisted` that a constraint caused and a free box can undo.
- Keep what the constraints say: no move along an axis an alignment or an order holds a box on, and
  placed boxes never move.
- Keep the engine's arrangement where it was not disturbed, and the relative order of the boxes.
- Connectors of moved boxes look like the rest in `auto` mode.

**Non-Goals:**

- Feeding constraints to ELK (layer and order constraints): ELK layered cannot align across layers,
  and the adapter stays replaceable.
- Changing the reference of an alignment.
- Rerouting connectors with explicit sides around boxes better than the router already does.
- Removing overlaps that no constraint caused.

## Decisions

### D1. Separate inside the solver's rounds

After each round of constraint moves, a separation pass looks at every pair of overlapping boxes on
the same layer of which the solver moved at least one. Separating can disturb a `distance`, which
the next round fixes. The pass never moves a box along an axis an alignment or order holds it on,
so the constraints it could break are only those the rounds already repair. The rounds stop when
neither the constraints nor the separation move anything, or after 20 rounds as before.

- Alternative: a pass after the solver. It could break a `distance` with no round left to repair
  it.
- Alternative: hand the constraints to ELK. It aligns only within a layer, the adapter is meant to
  be replaceable, and `assisted` mode would still need the solver.

### D2. Which box moves, and where

For an overlapping pair, each box that is free on an axis is a candidate on that axis. It moves away
from the other box, keeping the side it is on (for the same centre, the later box goes down or
right), to the node spacing clear of it. Every box it would then land on ahead of it is pushed on in
the same direction, the same spacing apart; a box in the way that is placed, or held on that axis,
makes the candidate impossible. The candidate with the smallest total movement wins, and a box the
solver had not moved yet costs far more as the first mover, so the engine's arrangement is kept
unless nothing else can move.

- Alternative: the nearest free slot along the axis, in either direction. Tried first: it put `app`
  right of the `db1` it connects to on its east side, and crossed the connectors.
- Alternative: push only the pair apart. Tried first: `app` went back and forth between `db1` and
  `web` until the rounds ran out.

### D3. Boxes that may overlap

Boxes on different layers are a backdrop and what is drawn on it, and a box drawn inside another
(a group or a container member) is meant to overlap it: the separation leaves both alone, as the
composition check does.

### D4. Moved connectors stay orthogonal

In `auto` mode, a connector with `routing auto` that the engine routed and one of whose ends a
constraint moved is shaped as `orthogonal` through its anchors. The engine's routes are orthogonal,
so the picture keeps one kind of connector. Other routing values and other modes are unchanged.

## Risks / Trade-offs

- [A long chain of pushes moves many boxes] → only boxes ahead of the mover, in one direction, and
  only when they would overlap; the cheapest candidate is taken.
- [An explicit `route` with sides can loop once its boxes moved] → the router already handles that
  case; separation keeps relative order, which keeps most sides facing each other.
- [Pictures of existing diagrams with constraints change] → only where a constraint put a box on
  another; the repository's corpus and visual acceptance pictures do not change.
