# Spec Delta

## ADDED Requirements

### Requirement: Effects pass under a message's number
The items a `trace` or a `flow` adds to a relation's group SHALL be placed before the first of its
label, its number and its tags, in the frame profile and in the animated SVG alike, so that the
disc and the number of a numbered message are drawn over the trace's line, its head and the
particles. The track of the effect, and so the instants and the places of its marks, SHALL NOT
change.

#### Scenario: A trace under the number
- **WHEN** a sequence diagram with `autonumber` has `animate hello { effect trace }` and is drawn at 700 ms
- **THEN** in the group of `hello` the trace's line and its head precede the group of role `number`, and the number `1` is readable over the line

#### Scenario: Particles under the number
- **WHEN** the same diagram has `animate great { effect flow; particles 2 }` on a reply and is exported as an animated SVG
- **THEN** both particles are items of the reply's group placed before its label and its number

#### Scenario: A message with a number only
- **WHEN** a numbered message has no label and no tags and has `animate m { effect trace }`
- **THEN** the trace's items precede the group of role `number`, which is the last item of the message's group

#### Scenario: The marks do not move
- **WHEN** `motionStateAt` is asked for the first diagram at 700 ms before and after this requirement
- **THEN** the phase and the marks of `hello` are the same
