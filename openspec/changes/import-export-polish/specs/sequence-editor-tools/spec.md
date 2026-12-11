# Spec Delta

## ADDED Requirements

### Requirement: Outlines leave a message's number readable
On the canvas, the outline of a selected, hovered or highlighted message that has a number SHALL
stop at its disc, as it stops at the pills of its tags: no part of the outline SHALL be drawn
inside the disc's box, also while the message is being dragged.

#### Scenario: A selected numbered message
- **WHEN** the first message of a sequence diagram with `autonumber` is selected
- **THEN** its outline runs along the arrow from the edge of the disc, and the number `1` is drawn with nothing over it

#### Scenario: Hover
- **WHEN** the pointer rests on the second message, which is not selected
- **THEN** the thin outline shown for it does not cross its disc either

#### Scenario: While it is dragged
- **WHEN** the selected message is dragged down by 40
- **THEN** the hole in its outline moves with the disc

#### Scenario: Without numbers
- **WHEN** the diagram has no `autonumber`
- **THEN** a selected message's outline runs the whole arrow, as before
