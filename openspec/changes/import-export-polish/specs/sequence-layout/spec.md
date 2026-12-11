# Spec Delta

## ADDED Requirements

### Requirement: A message's number is drawn over its arrow
Under `autonumber`, the disc and the number of a message SHALL be one scene group of role
`number` whose id is the message's key, inside the message's group after its label group and
before the groups of its tags, so that whatever is drawn along the arrow passes under it.
`LayoutResult.numbers` SHALL give each numbered message's disc as a box in diagram coordinates.
The disc's place, size, colours and number SHALL stay as "Sequence drawing" gives them.

#### Scenario: The number's group
- **WHEN** `alice -> john: "Hello" as hello` is laid out under `autonumber`
- **THEN** the group of `hello` holds, in this order, the arrow's line and head, its label group, and a group of role `number` and id `hello` with the disc and the text `1`; and `numbers` gives `hello` a box 16 units wide and high, centred on the arrow's start

#### Scenario: With tags
- **WHEN** the same message has `tag "v2"`
- **THEN** the group of role `number` follows the label group and precedes the pill's group

#### Scenario: The same picture
- **WHEN** a numbered sequence diagram whose labels do not reach its discs is exported as SVG without effects before and after this requirement
- **THEN** the two pictures paint the same pixels

#### Scenario: Without numbers
- **WHEN** the diagram has no `autonumber`
- **THEN** no group of role `number` is drawn and `numbers` is empty
