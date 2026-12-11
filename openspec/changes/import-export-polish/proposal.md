# Import and export polish

## Why

The owner imported a Mermaid sequence diagram in the playground on 2026-12-10 and reported four
things, each reproduced against `b722596`:

- **The import dialog is blind.** Its name field always starts as `imported`, and for pasted text
  the page tells the importer the source is a file called `imported.txt`, so the sheet's header
  comment names a file nobody had. Whether a source can be imported is only known after pressing
  **Import**.
- **The number of a message is painted over.** In a diagram with `autonumber`, the canvas's
  selection and hover outlines run through the disc, and the `trace` and `flow` effects are drawn
  after it. An SVG exported at `--at 700ms` shows the trace's line over the number, so the players
  and the videos have it too.
- **The export dialog wastes its room.** It is one column of full-width fields in a 760 px dialog,
  with every hint always shown and the profiles and the catalog below the fold. Nothing shows what
  the export will look like before it is written.
- **The branding control cannot be found.** It exists, but it is built only for a signed-in person
  who is entitled. Production sets no sponsors account, so everybody else sees nothing at all, and
  a local workspace never gets it, although the engine draws `frame none` for anyone.

The owner asked for one proposal that fixes these to the standard of the rest of the tool. The
design was reviewed against accessibility and form guidance on the same day: states told by more
than colour, no dead buttons, no layout jumps, touch sizes, and options disclosed progressively.

This is a post-1.0 change outside `docs/roadmap-1.0.md`.

## What Changes

- **Import precheck.** While the source is pasted, typed, dropped or chosen, the dialog runs the
  importer and says what it found: the format and the kind of diagram, what maps, what is
  approximated or dropped with its line, or why nothing can be imported. Each state has its own
  icon and words.
- **Import button that explains itself.** The button looks unavailable while nothing can be
  imported, stays reachable by keyboard, and a press moves focus to the reason instead of doing
  nothing.
- **Suggested name.** Until the person edits it, the name follows the source: the chosen file's
  name, else the source's title, else `imported-<kind>` (`imported-sequence`). The name also names
  the diagram, and the header comment of a pasted source names only its format.
- **Preview of the import.** The dialog draws the diagram the import would create, with the page's
  own compiler and layout.
- **More ways in.** A file dropped on the dialog is read as a chosen one, and a pasted mermaid.live
  link is decoded in the browser, with no request.
- **A message's number stays readable.** The disc and its number become a part of the message
  drawn over its arrow, as its tags are: effects pass under it, and the canvas's outlines leave a
  hole for it.
- **Compact export dialog.** A preview of the picture beside the options, formats in three groups
  (picture, page, video), the common options in a grid, the rarely used ones in a disclosure that
  says how many are changed, and the profiles and the catalog in their own views.
- **Copy the picture.** The dialog can put the picture on the clipboard as a PNG.
- **Remembered export options.** The format, the font policy, the scale and the motion choice are
  kept in the browser between openings.
- **Visible branding control.** The control becomes a switch, **Meltemi branding**, on at each
  opening and shown to everyone. It works for an entitled person and in a local workspace; for
  anybody else it is shown locked with the way to get it. The preview follows it.
- **Narrow and touch screens.** Both dialogs fill a narrow screen in one column and their controls
  grow on a coarse pointer.
- **A success colour** joins the playground's tokens, which have an error and a warning colour
  only.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-playground`: the import requirement gains the precheck, the button's behaviour, the
  suggested name, the preview, dropped files and mermaid.live links, and the dialogs' behaviour on
  narrow and touch screens.
- `playground-exports`: the export dialog's layout, preview, grouped formats, disclosure, copy and
  remembered options are added; "Exports without the branding" and the branding scenario of "Same
  requests as the CLI" change from a checkbox for the entitled to a switch everyone sees.
- `diagram-import`: "Ids and labels" takes a name given by the host for a source without a file.
- `sequence-layout`: the number of a message becomes a group of its own in the message's group,
  and the layout result gives its box.
- `motion-effects`: `trace` and `flow` are placed under a message's number, as under its label.
- `sequence-editor-tools`: the outlines of a numbered message leave its number uncovered.

## Non-goals

- Reading the syntax Mermaid added from 11.13 to 12.4 belongs to the change `mermaid-12-import`,
  proposed with this one. The precheck reports what the importer reports; it adds no coverage.
- Turning on the sponsors path in production (`SPONSORS_ACCOUNT`) belongs to the hosted service's
  configuration in the Web repository and to `sponsorship-entitlement`. This change only makes the
  path visible where the service already offers it.
- The export commands of the VS Code extension keep their own steps; they belong to
  `vscode-extension`. The fix of the message number reaches VS Code through the shared canvas.

## Impact

- `packages/playground`: `src/dialogs.ts` (import dialog), `src/exports/dialog.ts` and a new
  `src/exports/preview.ts`, `src/exports/files.ts`, `src/cloud/support.ts`, `src/ui.ts`,
  `src/messages/{en,es}.ts`, `playground.css`; unit tests and the browser suite.
- `packages/import`: `ImportOptions.name`, an exported `suggestedName`, and the id rule; tests.
- `packages/layout`: `sequence.ts` (the number's group) and `LayoutResult.numbers`; scene tests
  and the visual baselines of numbered sequence diagrams, whose pixels do not change.
- `packages/motion`: `frames.ts` (`beforeLabel`) and `css.ts`; frame and CSS tests.
- `packages/canvas`: `app.ts` (the outline's mask); the webview suite.
- `packages/cloud`: only its browser scenarios (`scenarios-unbranded.ts`, `scenarios-sponsors.ts`),
  which read the dialog. No route, store or migration changes.
- Documentation: `docs/language/sequence.md`, `docs/language/motion.md`, the playground and import
  guides in English and Spanish, `CHANGELOG.md` and decision 0082.
- No new dependency: the link is inflated with the browser's `DecompressionStream`, and the
  picture is copied with the Clipboard API.
