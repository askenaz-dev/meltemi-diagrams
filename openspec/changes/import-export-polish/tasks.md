# Tasks

## 1. A message's number stays readable

- [x] 1.1 Search `role === "tag"` and `role: "tag"` in `packages/{layout,motion,render,player,canvas,editor}` and list in the PR description every place that must also know the role `number`; verify the list by a grep that finds no other reader of a message group's items
- [x] 1.2 In `packages/layout/src/sequence.ts` emit the disc and its text as one group `{ role: "number", id: <message key> }` after the label group and before the tags, and add `LayoutResult.numbers`; verify with new cases in the sequence layout tests for the four scenarios of `sequence-layout` (order, with tags, same pixels, no `autonumber`)
- [x] 1.3 Make `beforeLabel` in `packages/motion/src/frames.ts` stop at the first of `label`, `number` and `tag`, for the frame profile and for `css.ts`; verify with tests for the four scenarios of `motion-effects`, the unchanged `motionStateAt` among them
- [x] 1.4 In `drawOverlay` of `packages/canvas/src/app.ts` add the disc's box from `numbers` to the outline's mask for the selection, hover and highlight routes, shifted while the message is dragged; verify with a new scenario in `pnpm vscode:test-webview` that measures no outline pixel inside the disc, selected, hovered and mid-drag
- [x] 1.5 Export the reproduction of the report (`autonumber`, `animate hello { effect trace }`, `--at 700ms`) with `pnpm mdg export` and verify that the trace's polyline precedes the group of role `number` in the SVG, and that the visual baselines of numbered sequence diagrams and of the sketch themes pass unchanged
- [x] 1.6 Say in `docs/language/sequence.md`, `docs/language/motion.md` and their `docs/es/` pages that a message's number is drawn over its arrow and that effects pass under it, add the role `number` where `docs/language/svg-export.md` lists the roles, and add the `CHANGELOG.md` entry; verify with the documentation link check of `pnpm test`

## 2. The importer names a source without a file

- [x] 2.1 Add `ImportOptions.name` to `packages/import/src/import.ts`: a candidate for diagram ids after the file stem and before the kind, never written in the header; verify with tests for the three new scenarios of `diagram-import` ("A name for a source without a file", "The title wins", "A name with nothing to keep")
- [x] 2.2 Add `title: string | null` to `ImportedDiagram` in `report.ts`, set from the PlantUML block name, the title or the Markdown heading that named the diagram; verify with a test per source of the title and one for an untitled diagram, and with the CLI's `--json` snapshot updated
- [x] 2.3 Export `suggestedName(result, fileName?)` from `packages/import/src/index.ts` with the order file stem, title, `imported-<kind>`, `imported-diagrams`, `imported`; verify with a table test over `flowchart`, `graph`, `sequenceDiagram`, the four C4 kinds, `architecture-beta`, `block-beta`, `gantt`, the PlantUML kinds, a Markdown source with three blocks, a title of 60 characters and an empty result
- [x] 2.4 Document `name`, `title` and `suggestedName` in the package's README (the `docs/import/` pages are coverage tables generated from `coverage.ts` and say nothing of ids; the web app guide says how a pasted source is named, task 4.6), and record decision 0082 in `docs/decisions/`; verify with the documentation link check

## 3. Import dialog: precheck and button

- [x] 3.1 Add `--pg-success` to the three theme blocks of `packages/playground/playground.css` and the styles of the status region (icon and border in the state's colour, words in `--pg-fg`, a fixed minimum height); verify with a unit test that computes a contrast of 4.5:1 or more for `--pg-success`, `--pg-warning` and `--pg-error` against `--pg-bg` in light and dark
- [x] 3.2 Build the status region in `packages/playground/src/dialogs.ts` from an `ImportResult`: its four states with their glyphs and words, the format, the kinds and the counts, and the list of findings whose entries select their line in the source; verify in `packages/playground/test/import-dialog.test.ts` with the first five scenarios of "Import precheck"
- [x] 3.3 Run the precheck at once on paste, drop and file choice and 250 ms after typing, drop stale results by a run counter, and announce the region only when its state changes; verify with fake timers for the three scenarios of "The precheck keeps pace with the person"
- [x] 3.4 Give **Import** the unavailable look with `aria-disabled` in the waiting, cannot-import and read-only cases, and move focus to the status region on a press; verify with tests for the three scenarios of "The Import button says why", by click and by Enter
- [x] 3.5 Add the English and Spanish words of the region and the button to `src/messages/{en,es}.ts`; verify with the messages parity test and the Spanish scenario of "Import precheck"

## 4. Import dialog: name, preview and ways in

- [x] 4.1 Follow `suggestedName` in the name field until the person types in it, show the path the file will get under it (with the `-2` rule), and import with `name` and, only for a file, `fileName`; verify with tests for the six scenarios of "Suggested name of an import", the three of "The path of the new file is shown" and the three of "A pasted source claims no file"
- [x] 4.2 Draw the first diagram of the precheck's sheet in a frame of fixed size with `analyzeDocument` and `renderSvg`, discard pictures of older runs, say "and N more", "No preview" and "Preview skipped for a large source"; verify with tests for the five scenarios of "Preview of an import", the late ELK layout with a deferred promise
- [x] 4.3 Read a file dropped on the dialog as a chosen one and refuse what is not text, naming the extensions; verify with tests for "A dropped file" and "A dropped picture"
- [x] 4.4 Decode a mermaid.live address with `DecompressionStream`, a 1 MB cap and a check of the state's `code`; verify with a link made in the test from a known flowchart for `pako:` and `base64:`, and with cut, non-JSON and oversized data
- [x] 4.5 Add the scenarios of groups 3 and 4 to `packages/playground/test/browser/run.ts` (complete, partial, cannot import, name by kind and by title, dropped file, link, no request to another origin) and update the existing import scenarios' selectors; verify with `pnpm playground:test-browser`
- [x] 4.6 Rewrite the Import row and section of `docs/web-app.md` and `docs/es/web-app.md` and add the `CHANGELOG.md` entry; verify with the documentation link check and by following the page's steps in the built playground

## 5. Export dialog: layout, formats and options

- [x] 5.1 Rebuild `openExportDialog` in `packages/playground/src/exports/dialog.ts` as two areas with the tabs **This diagram**, **Profiles** (only with profiles) and **Catalog**, the language and the branding control on the shared side, and a main button that names its work and shows in the first view only; verify with tests for the four scenarios of "Export dialog layout" and the three of "The export button names its work"
- [x] 5.2 Replace the format select by one radio group with the clusters Picture, Page and Video, arrow keys, and unavailable formats that stay listed with their reason; verify with tests for the four scenarios of "Formats in groups"
- [x] 5.3 Lay the options out in two columns and move Instant, Link, Size and Frames per second into **More options** with its count, opening it and focusing the option when the export refuses its value; verify with tests for the four scenarios of "Less used options"
- [x] 5.4 Offer the background as **The theme's**, **Transparent** and **Custom** with the existing field; verify with tests for the three scenarios of "Background choices"
- [x] 5.5 Keep the six remembered values in `localStorage`, written on a successful export and validated when read, with a preset winning over them; verify with tests for the three scenarios of "Remembered export options"
- [x] 5.6 Add the English and Spanish words of the tabs, the clusters, the disclosure and the button to `src/messages/{en,es}.ts`; verify with the messages parity test

## 6. Export dialog: preview, branding and copy

- [x] 6.1 Add `packages/playground/src/exports/preview.ts`: the dialog's request as a static outlined SVG through `studio.settled`, shown as a `blob:` image, redrawn 150 ms after a change with stale runs dropped, and the size line in tabular figures; verify with tests for the five scenarios of "Export preview"
- [x] 6.2 Replace the checkbox by the switch **Meltemi branding** with its states (entitled, local workspace, locked with the donation line, locked with the administrator line, locked with the sign-in link) and make `build` ignore a locked switch; verify with tests for the fifteen scenarios of "Exports without the branding" and the branding scenario of "Same requests as the CLI"
- [x] 6.3 Add **Copy image** for picture formats with `pngOf` and the Clipboard API, hidden where images cannot be written, with the refusal's message; verify with tests for the three scenarios of "Copy the picture" using a fake clipboard
- [x] 6.4 Update `packages/cloud/test/browser/scenarios-unbranded.ts` and `scenarios-sponsors.ts` for the switch and the locked lines, and add the local workspace's scenario to the local entry point's suite; verify with `pnpm cloud:test-browser`
- [x] 6.5 Add the export dialog's scenarios to `packages/playground/test/browser/run.ts` (preview follows the theme and the switch, formats by keyboard, a hidden wrong option, copy with the permission granted and denied, remembered format) and update the existing export scenarios' selectors; verify with `pnpm playground:test-browser`
- [x] 6.6 Rewrite the export section of `docs/web-app.md` and `docs/es/web-app.md`, say in `docs/local-compose.md` and its Spanish page that a local workspace exports without the branding, and add the `CHANGELOG.md` entry; verify with the documentation link check

## 7. Narrow and touch screens

- [x] 7.1 Give `.pg-dialog.import` and `.pg-dialog.export` the full-screen, one-column rule at 720 px with sticky actions, a preview of at most a third of the height and `scroll-padding-bottom`; verify with browser scenarios at 390 × 844 for the first two scenarios of "Dialogs on narrow and touch screens"
- [x] 7.2 Add the `(pointer: coarse)` block that sets 44 px on the two dialogs' controls; verify with a browser scenario in a touch context that measures every button, switch, tab, option and field

## 8. Integration

- [x] 8.1 Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm playground:test-browser`, `pnpm vscode:test-webview`, `pnpm player:test-browser` and `pnpm cloud:test-browser`; verify that every one passes
- [x] 8.2 Capture both dialogs in light and dark, English and Spanish, at 1280 × 800 and 390 × 844, in each precheck state and each branding state, and look at every picture before asking for review; verify by listing the files under the change's artifacts folder in the PR description
- [x] 8.3 Run `openspec validate import-export-polish --strict`; verify that it passes

## Workflow follow-up

- Archive the change after the pull request is merged and its release is verified in production.
- `mermaid-12-import` modifies no requirement this change modifies; the two can be archived in either order.
