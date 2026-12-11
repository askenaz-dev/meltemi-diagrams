# Spec Delta

## ADDED Requirements

### Requirement: Import precheck
While the import dialog is open the page SHALL run the importer on its source, adding no file, and
show the outcome in a status region beside it, in one of four states, each with its own icon and
words and never told by colour alone: waiting for a source, complete, partial, or cannot be
imported. It SHALL name the format and each diagram's kind and give the counts that
`meltemi-diagrams import --check` prints for the same source.

#### Scenario: A source that imports completely
- **WHEN** the person pastes a Mermaid `sequenceDiagram` with `autonumber`, two participants and four messages, for which `meltemi-diagrams import --check` prints `9 mapped, 0 approximated, 0 dropped` and `complete`
- **THEN** the region shows the complete state's icon, reads "Mermaid · sequenceDiagram · imports completely" and "9 mapped", and no file was added to the project

#### Scenario: A partial source names its lines
- **WHEN** the third line of a `sequenceDiagram` is `Alice ~~~ John: what`, which the importer reports as `import.syntax` on line 3 with the status `partial`
- **THEN** the region shows the partial state's icon, reads "imports in part" with "2 mapped, 1 dropped", and lists "Line 3: Cannot read `Alice ~~~ John: what`."; choosing that entry selects line 3 of the source

#### Scenario: A kind that is not imported
- **WHEN** the person pastes `classDiagram` followed by `class Animal`
- **THEN** the region shows the cannot-import state's icon and the importer's finding and hint, "Mermaid `classDiagram` diagrams are not imported." and the kinds that are

#### Scenario: Not a diagram
- **WHEN** the person pastes two lines of prose
- **THEN** the region shows the cannot-import state with the importer's `import.unknown-format` message and its hint

#### Scenario: Nothing yet
- **WHEN** the dialog opens, or the source is emptied
- **THEN** the region shows the waiting state, "Paste a source, drop a file or choose one."

#### Scenario: In Spanish
- **WHEN** the interface language is Spanish and the first source is pasted
- **THEN** the region reads "Mermaid · sequenceDiagram · se importa completo" and "9 convertidos", and the importer's findings are in Spanish

### Requirement: The precheck keeps pace with the person
The precheck SHALL run at once when a source is pasted, dropped or chosen, and 250 ms after typing
stops; the outcome of an older run SHALL never replace a newer one. The status region SHALL be
announced to assistive technology when its state changes and not on every keystroke, and SHALL
keep its height in its four states so that the dialog's other controls do not move.

#### Scenario: Typing does not flicker
- **WHEN** the person types `sequenceDia` without pausing
- **THEN** the region stays in the state it had, and 250 ms after the last key it shows the outcome for the text as it is

#### Scenario: Announced once
- **WHEN** the person adds a message to a source that already imported completely
- **THEN** the counts change in the region and nothing is announced, since the state is still complete

#### Scenario: A source that cannot be read keeps the layout
- **WHEN** the state goes from complete to cannot be imported
- **THEN** the name field and the dialog's buttons are where they were, and the change of state is announced once

### Requirement: The Import button says why
The dialog's **Import** button SHALL import what the precheck found when its state is complete or
partial. In the other two states, and in a page that turned read-only, it SHALL look unavailable
and say so to assistive technology while staying reachable by keyboard: pressing it SHALL add no
file, keep the dialog open with its text, and move focus to the status region, which holds the
reason.

#### Scenario: A press that cannot import explains itself
- **WHEN** the source is a `classDiagram` and the person presses **Import**, by pointer or with the keyboard
- **THEN** no file is created, the dialog stays open with the text, and focus is on the status region that reads the reason

#### Scenario: A partial source is still imported
- **WHEN** the state is partial and the person presses **Import**
- **THEN** the file opens once, the dialog closes, and the findings and the report are available from the import's status, as "Importing Mermaid and PlantUML" requires

#### Scenario: Read-only in the meantime
- **WHEN** the page turned read-only while the dialog was open and the person presses **Import**
- **THEN** nothing is added and the status region says the page is read-only

### Requirement: Suggested name of an import
Until the person edits the name field it SHALL follow the source: the chosen or dropped file's
name without its extension; else the name or title the source gives its first diagram, as a file
name; else `imported-<kind>`, the kind in lower case without a trailing `Diagram` or `-beta` and
`c4` for every C4 kind; `imported-diagrams` for several untitled diagrams; `imported` while
nothing is found. A name the person typed SHALL be kept.

#### Scenario: By kind
- **WHEN** an untitled Mermaid `sequenceDiagram` is pasted into a dialog whose name was not edited
- **THEN** the name reads `imported-sequence`

#### Scenario: By title
- **WHEN** the pasted source has `title: Checkout flow`
- **THEN** the name reads `checkout-flow`

#### Scenario: By file
- **WHEN** the file `payments.mmd` is chosen or dropped
- **THEN** the name reads `payments`

#### Scenario: Other kinds
- **WHEN** a `flowchart`, a `C4Container`, an `architecture-beta` and a `gantt` source are pasted in turn
- **THEN** the name reads `imported-flowchart`, `imported-c4`, `imported-architecture` and `imported-gantt`

#### Scenario: The person's name is kept
- **WHEN** the person typed `billing` in the name field and then pastes another source
- **THEN** the name still reads `billing`

#### Scenario: A name the importer cannot use
- **WHEN** the dialog's name is not edited and the source is a `classDiagram`, which is not imported
- **THEN** the name reads `imported`, and nothing is created under it

### Requirement: The path of the new file is shown
Under the name field the dialog SHALL show the path the new file will get, as the import will
write it: in `diagrams/`, with `-2`, `-3` and so on when the name is taken, and with the suggested
name when the field holds nothing that can name a file.

#### Scenario: A free name
- **WHEN** the name reads `imported-sequence` and the project has no such file
- **THEN** the line under the field reads `diagrams/imported-sequence.meltemi`

#### Scenario: A taken name
- **WHEN** the project already has `diagrams/imported-sequence.meltemi` and the name reads `imported-sequence`
- **THEN** the line under the field reads `diagrams/imported-sequence-2.meltemi`, and the import writes that file

#### Scenario: A name that is no file name
- **WHEN** the person clears the name field or types only `///`
- **THEN** the line under the field shows the path of the suggested name, and the import uses it

### Requirement: A pasted source claims no file
The page SHALL give the importer the dialog's name as the name of a source that has no file, and a
file name only when a file was chosen or dropped. The sheet of a pasted source SHALL therefore
name only the format in its header comment, and its first diagram SHALL take the dialog's name as
its id when the source gives none.

#### Scenario: Pasted text
- **WHEN** an untitled `sequenceDiagram` is pasted and imported with the suggested name
- **THEN** the new file starts with `language "0.2"` and a comment that names `mermaid` and no file, and declares `diagram imported_sequence: sequence`

#### Scenario: A chosen file
- **WHEN** `payments.mmd` is chosen and imported
- **THEN** the header comment names `payments.mmd (mermaid)` and the diagram is `payments`

#### Scenario: A name that cannot be an id
- **WHEN** the name field reads `2026-plan` and an untitled source is imported
- **THEN** the file is `diagrams/2026-plan.meltemi` and its diagram's id is the one the importer's rule for names gives, `n2026_plan`

### Requirement: Preview of an import
In the complete and partial states the dialog SHALL draw the first diagram the import would
create, compiled and laid out as the canvas draws the new file, scaled to fit a frame of fixed
size, and SHALL say how many more diagrams there are. The frame SHALL say that there is no preview
when nothing can be imported, SHALL never show the picture of an older source, and SHALL say that
the preview was skipped for a source over 100,000 characters, which is still prechecked.

#### Scenario: The picture of the result
- **WHEN** the `sequenceDiagram` of two participants and four messages is pasted
- **THEN** the frame shows a picture with the two heads, the four messages and their numbers, drawn with the page's theme for new files

#### Scenario: Several diagrams
- **WHEN** a Markdown source with three diagram blocks is pasted
- **THEN** the frame shows the first diagram and reads "and 2 more"

#### Scenario: Nothing to draw
- **WHEN** the state is cannot be imported
- **THEN** the frame keeps its size and reads "No preview"

#### Scenario: An old picture never returns
- **WHEN** a flowchart whose layout is still being computed is replaced by a `classDiagram`
- **THEN** the frame reads "No preview" and does not show the flowchart when its layout arrives

#### Scenario: A very large source
- **WHEN** a source of 120,000 characters is pasted
- **THEN** the status region shows its precheck and the frame reads "Preview skipped for a large source"

### Requirement: Dropped files and mermaid.live links
A file dropped on the import dialog SHALL be read as a chosen file is. A source that is a single
`https://mermaid.live/` address whose fragment holds `pako:` or `base64:` data SHALL be replaced
by the `code` of the state it carries, decoded in the browser with no request to any origin. Data
that does not decode to such a state, or that inflates past 1 MB, SHALL leave the text as it was,
and the status region SHALL say that the link could not be read.

#### Scenario: A dropped file
- **WHEN** `payments.mmd` is dropped on the dialog
- **THEN** its text is the source, the precheck runs at once and the name reads `payments`

#### Scenario: A link from the Mermaid live editor
- **WHEN** the person pastes `https://mermaid.live/edit#pako:` followed by the data of a state whose `code` is a flowchart
- **THEN** the source becomes that flowchart, the precheck shows it, and the page made no request to another origin

#### Scenario: A link that cannot be read
- **WHEN** the pasted address's data is cut short, is not the JSON of a state, or inflates past 1 MB
- **THEN** the address stays in the source and the status region reads "This mermaid.live link could not be read. Paste the diagram's text."

#### Scenario: A dropped picture
- **WHEN** a PNG is dropped on the dialog
- **THEN** nothing is read from it and the status region says which files the dialog reads

### Requirement: Dialogs on narrow and touch screens
In a viewport 720 px wide or narrower the import and the export dialogs SHALL fill the screen in
one column, with their preview at most a third of the height and their buttons kept in view at the
bottom; the control that has focus SHALL never be hidden behind those buttons. On a device whose
primary pointer is coarse, the buttons, switches, tabs, options and fields of both dialogs SHALL
be at least 44 px tall.

#### Scenario: A phone in portrait
- **WHEN** the export dialog is opened at 390 × 844
- **THEN** it fills the screen, the preview is above the options and no taller than 281 px, **Export SVG** is visible without scrolling, and nothing scrolls sideways

#### Scenario: Focus stays in view
- **WHEN** the person moves with the keyboard to the last option of the import dialog at 390 × 844
- **THEN** that control is wholly visible above the dialog's buttons

#### Scenario: A coarse pointer
- **WHEN** the page runs where `(pointer: coarse)` matches and either dialog is open
- **THEN** every button, switch, tab, option and field of the dialog is at least 44 px tall
