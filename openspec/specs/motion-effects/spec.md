# motion-effects Specification

## Purpose
The `animate` language: effects, properties with defaults, valid targets and one effect per channel, with their diagnostics.

## Requirements

### Requirement: Effect properties
`animate <target>[, <target>…] { … }` SHALL accept `effect` (`flow`, `pulse`, `dash`, `trace`),
`duration` (100 ms to 60 s), `repeat` (`forever` or 1 to 1000), `delay` (0 to 60 s), `direction`
(`forward`, `reverse`), `particles` (1 to 8) and `color` (a quoted colour or a colour token), in
flow, free, sequence and C4 diagrams. Unwritten properties SHALL take the defaults: for the
duration, the effective theme's `flowDuration`, `dashDuration`, `pulseDuration` or
`traceDuration` when the theme writes it, else 1200 ms for flow, 1500 ms for trace and 1 s
otherwise; `repeat forever`, no delay, `forward`, one particle, and as colour the theme's accent
for flow, pulse and trace, and the target's stroke for dash. Flow particles SHALL be drawn with a
radius of `max(4, 1.5 × width)` scene units on a line of `width`, inside their relation's group
under its label, the same in the CSS and the frame profiles. Every motion plan SHALL take the durations of the theme the diagram was laid out
with, so that the canvas preview, the animated SVG, the players and the videos plan the same
motion.
`direction` SHALL apply to flow, dash and trace, `particles` to flow, `color` to flow, pulse and
trace; elsewhere they SHALL be `prop.invalid-value`. Each `AnimationEntry` SHALL carry the written
values and the JSON model SHALL include them.

#### Scenario: Defaults
- **WHEN** a diagram has `animate pay { effect flow }`
- **THEN** its animation entry has effect `flow` and no other written values, and the motion plan
  uses 1200 ms, forever, no delay, forward and one particle

#### Scenario: Theme default
- **WHEN** the diagram's theme writes `flowDuration 800ms` and the diagram has `animate pay { effect flow }`
- **THEN** the motion plan uses 800 ms for `pay`, and an effect that writes `duration 2s` still uses 2 s

#### Scenario: Trace defaults
- **WHEN** a diagram whose theme's accent is `#1D4ED8` has `animate pay { effect trace }`
- **THEN** the motion plan uses 1500 ms, forever, forward and the colour `#1D4ED8`

#### Scenario: Particles and halos in the accent
- **WHEN** a diagram under `technical.light` has `animate pay { effect flow }` on a relation stroked `#526579` and `animate api { effect pulse }` on a node stroked `#DCE5ED`
- **THEN** the motion plan colours both effects with the theme's accent, the particle's radius is 4 for a line 1.3 wide, and the animated SVG and the frame at 300 ms draw them with that colour and radius

#### Scenario: Particles pass under the label
- **WHEN** `a -> b: "Pay" as r` has `animate r { effect flow }`
- **THEN** in the frame at 600 ms and in the animated SVG the particle is an item of the relation's group placed before its label

#### Scenario: Written colour wins
- **WHEN** a diagram has `animate pay { effect flow; color danger }`
- **THEN** the particles take the theme's `danger` colour, not the accent

#### Scenario: Property that does not apply
- **WHEN** a block is `animate api { effect pulse; particles 3 }`
- **THEN** `prop.invalid-value` points at `particles`

### Requirement: Effect targets
`flow` and `trace` SHALL target relations, free `line` objects and pens, and in gantt charts tasks and milestones with dependencies; `dash` SHALL target relations, free lines, pens and elements with an
outline (gantt tasks, milestones, markers and sections among them); `pulse` SHALL target elements, relations, free lines, pens and named notes and fragments. A free line or a pen SHALL be animated as a relation is: particles, a dash, a glow and a trace along its drawn path, which its scene group carries as `track`; a group with a `track` SHALL be animated as a connector whatever its role. A `flow` or `trace` on a gantt task or milestone SHALL run along each of its incoming dependency arrows, whose relation groups carry their routes as `track`. Any other target, a gantt task or milestone without dependencies included,
SHALL be `animate.invalid-target` (error) naming what the effect accepts.

#### Scenario: Flow on a box
- **WHEN** a flow diagram has `animate api { effect flow }` where `api` is a node
- **THEN** `animate.invalid-target` says flow particles run along relations

#### Scenario: Trace on a box
- **WHEN** a flow diagram has `animate api { effect trace }` where `api` is a node
- **THEN** `animate.invalid-target` says a trace runs along relations

#### Scenario: Flow on a line
- **WHEN** a free diagram has `line l from (0, 0) to (300, 0)` and `animate l { effect flow }`
- **THEN** no diagnostic is reported, and the motion plan holds a flow effect for `l` with a track of two points and the frame at 600 ms draws a particle on it

#### Scenario: Dash and pulse on a line
- **WHEN** a free diagram has `animate l { effect dash }` and `animate l { effect pulse }` on a line
- **THEN** no diagnostic is reported, the dash animates the line's stroke and the pulse glows along its track

#### Scenario: Trace on a pen
- **WHEN** a free diagram has `pen p [(0, 0), (40, 10), (80, 0)]` and `animate p { effect trace; repeat 1 }`
- **THEN** no diagnostic is reported, the motion plan holds a trace for `p` along its track, and the frame at 40 % of its cycle (a trace grows over the first 80 %) highlights the first half of the smoothed path

#### Scenario: Flow on a text
- **WHEN** a free diagram has `animate t { effect flow }` where `t` is a text
- **THEN** `animate.invalid-target` says flow particles run along relations, lines and pens

#### Scenario: Flow into a gantt task
- **WHEN** the owner's chart has `animate flu3 { effect flow }`
- **THEN** no diagnostic is reported and the motion plan holds a flow effect along the arrow from flu2 to flu3

#### Scenario: Pulse on a milestone
- **WHEN** a gantt chart has `animate beta { effect pulse }` where `beta` is a milestone
- **THEN** no diagnostic is reported and the pulse glows around the diamond's bounds

#### Scenario: Trace on a task without dependencies
- **WHEN** the owner's chart has `animate tec0 { effect trace }`
- **THEN** `animate.invalid-target` says tec0 has no dependency arrows to trace

### Requirement: Required effect
An `animate` block without `effect` SHALL be `animate.missing-effect` (error) on the statement.

#### Scenario: No effect
- **WHEN** a block is `animate pay { duration 2s }`
- **THEN** `animate.missing-effect` is reported

### Requirement: Conflicting effects
Each effect drives one channel (particles, dash, halo, trace). Two effects of the same channel on
the same target, in one statement list or several statements, SHALL be `animate.conflict` (error)
on the second, with the first as related information. Effects of different channels on one target
SHALL be accepted.

#### Scenario: Two flows on one relation
- **WHEN** a diagram has `animate pay { effect flow }` and `animate pay, ship { effect flow }`
- **THEN** `animate.conflict` points at `pay` in the second statement

#### Scenario: Flow and dash together
- **WHEN** a diagram has `animate pay { effect flow }` and `animate pay { effect dash }`
- **THEN** there is no diagnostic

#### Scenario: Trace and pulse together
- **WHEN** a diagram has `animate pay { effect trace }` and `animate pay { effect pulse }`
- **THEN** there is no diagnostic

### Requirement: Effects on notes
`pulse` SHALL target notes in flow diagrams, free compositions and C4 views as elements. `dash` SHALL target a note or a free text that has an outline: one whose `style` entries, applied classes or a `rule` of the diagram for its kind set `fill`, `stroke` or `pattern`; on a note or text without one, `dash` SHALL be `animate.invalid-target` (error) with the reason naming the target and its kind and the hint to give it a `fill` or a `stroke`, or to use a pulse. The model SHALL expose the predicate (`outlined(diagram, element)`) so the editor offers the dash to the same targets. A theme's rule SHALL not count, since the model resolves no theme. The dash on an outlined note SHALL run along its outline rect, not its leader.

#### Scenario: Pulse on a free note
- **WHEN** a free diagram has `animate hint { effect pulse }` on a note
- **THEN** it compiles without diagnostics and the halo is planned on the note's box

#### Scenario: Dash on an outlined note
- **WHEN** a flow diagram has `style limits { stroke "#e8a600" }` and `animate limits { effect dash }` on a note
- **THEN** it compiles without diagnostics and the frame at 400 ms moves the dash of the note's rect, not of its leader

#### Scenario: Dash from a rule
- **WHEN** a free diagram has `rule note { fill "#fff3bf" }` and `animate hint { effect dash }`
- **THEN** it compiles without diagnostics

#### Scenario: Dash on a note without an outline
- **WHEN** a diagram has `animate limits { effect dash }` on a note with no `fill`, `stroke` or `pattern` from the diagram
- **THEN** `animate.invalid-target` says `limits` is a note without an outline and names the `fill` or `stroke` to write, or a pulse

#### Scenario: The editor offers the dash
- **WHEN** an outlined note is selected on the canvas
- **THEN** the Effects section lists Pulse and Moving dash, and a note without an outline lists Pulse alone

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
