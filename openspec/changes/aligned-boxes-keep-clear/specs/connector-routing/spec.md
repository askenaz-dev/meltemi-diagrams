## ADDED Requirements

### Requirement: Connectors of moved boxes
In `auto` mode, a connector with `routing auto` that the engine routed, one of whose ends a constraint then moved, SHALL be drawn as an `orthogonal` connector through its anchors, like the engine's other routes. Other routing values, and connectors whose ends did not move, SHALL be drawn as before.

#### Scenario: A moved end
- **WHEN** a `layout auto` flow diagram has `app -- db1` and a `column db1, db2, db3` moves `db1`
- **THEN** every segment of the connector between `app` and `db1` is horizontal or vertical
