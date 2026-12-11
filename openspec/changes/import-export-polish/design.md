# Design

## Context

See `proposal.md` for the four reports. What shapes the approach:

- **The importer is synchronous and never throws.** `importText` of `@meltemi/diagrams-import`
  returns the sheet, the status, the diagrams, the findings and the coverage in one call, and the
  page already bundles it. A precheck is one more call, not a new service.
- **The import dialog invents a file.** `packages/playground/src/dialogs.ts` passes
  `fileName: "<name>.txt"`, which the importer uses twice: for the diagram's id and for the header
  comment. Only the first use is wanted for pasted text.
- **A message's group has a fixed order.** `SequenceEmitter.message` in
  `packages/layout/src/sequence.ts` emits the line, the heads, the disc's rect and text, the label
  group, then the tags' groups. `beforeLabel` in `packages/motion/src/frames.ts` inserts a trace
  or particles before the first group of role `label` or `tag`, which is after the disc.
- **The canvas masks its outlines for pills only.** `drawOverlay` in `packages/canvas/src/app.ts`
  builds a mask with a hole per tag from `LayoutResult.tags`; the disc has no entry anywhere.
- **The export dialog is a list.** `openExportDialog` builds one column of `field(...)` rows and
  hides the rows a format does not take. The branding box is built only when
  `session.kind === "cookie"` and the answer entitles the person.
- **The playground has what the new controls need**: a `.switch`, tab lists (account panel,
  shell), radio groups (new project), motion tokens (`--pg-motion-fast`, `--pg-motion`,
  `--pg-ease`), a global `prefers-reduced-motion` rule, and a settings dialog that fills the
  screen at 720 px. It has no success colour and no sizes for a coarse pointer.
- **The page's policy allows no other origin.** Whatever the dialogs add must work with
  `default-src 'none'` and `blob:` images.

## Goals / Non-Goals

**Goals:**

- One call path for the precheck and the import, so they can never disagree.
- The number of a message readable in every surface, with no pixel changed in a still picture.
- An export dialog whose preview is the export's own output.
- No new dependency and no server change.

**Non-Goals:**

- A second layout for the VS Code import and export commands.
- Any change to what the importer reads (`mermaid-12-import`).
- A general component library for the playground: the two dialogs reuse what exists and add a
  format group and a status region, nothing reusable beyond them.

## Decisions

### D1. The precheck is `importText`, on the main thread, debounced

The dialog calls `importText(text, { fileName?, name, locale })` and renders its `ImportResult`.
It runs at once on paste, drop and file choice, and 250 ms after the last key; each run carries a
counter and a result older than the newest is dropped.

- *Alternative: a Web Worker.* It would keep typing smooth on very large sources, but needs the
  importer bundled a second time and a message protocol, for a function that takes a few
  milliseconds on the sources people paste. Not now.
- *Alternative: validate on blur only*, as form guidance suggests for ordinary fields. A paste is
  the whole input here, so waiting for blur would hide the answer the person is looking for.
- **Recommendation:** main thread with the debounce. The preview (D5) has the size cap that
  protects the page from a huge source.

### D2. The Import button is never a dead control

The owner asked for the precheck to "enable the button". The button takes `aria-disabled="true"`
and the unavailable look while nothing can be imported, but not the `disabled` attribute: it stays
in the tab order, and a press moves focus to the status region (`tabindex="-1"`), which already
holds the reason.

- *Alternative: `disabled`.* It is what was asked, literally, but a disabled button cannot be
  focused, shows no reason to a keyboard or touch user, and has low contrast.
- *Alternative: always enabled, validate on press* (today's behaviour). It gives no sign before
  the press that the import will fail.
- **Recommendation:** `aria-disabled` plus the focus move. It reads as unavailable and still
  answers.

### D3. The name follows the source, and names the diagram

Order: the chosen or dropped file's stem; else the source's own name or title; else
`imported-<kind>`. The field carries a "touched" flag: once the person types in it, the dialog
stops writing to it. The kind word is the source's kind in lower case without `Diagram` and
`-beta`, and `c4` for the four C4 kinds, so `sequenceDiagram` gives `imported-sequence`.

- *Alternative: the kind alone (`sequence`).* Shorter, but two imports and a template both called
  `sequence` say less in the explorer than `imported-sequence`, and the owner typed that form.
- *Alternative: the Meltemi type (`flow`, `sequence`).* An architecture diagram and a flowchart
  would both be `imported-flow`.
- **Recommendation:** `imported-<kind>` from the source's kind.

The page passes the field's value as a new `ImportOptions.name`, and a `fileName` only when there
is a file. `name` enters the id candidates after the file stem and before the kind, and never
reaches the header comment.

- *Alternative: keep passing a made-up `fileName`.* It keeps the false comment.
- *Alternative: pass nothing.* The id would be `sequence_diagram`, unrelated to the file's name.
- **Recommendation:** `ImportOptions.name`.

### D4. `suggestedName` lives in the import package

`suggestedName(result: ImportResult, fileName?: string): string` is exported from
`@meltemi/diagrams-import`, and `ImportedDiagram` gains `title: string | null` (the PlantUML block
name, the title or the Markdown heading, whichever named the diagram).

- *Alternative: compute it in the playground.* The rule would need the importer's own knowledge
  of where an id came from, guessed back from the id.
- **Recommendation:** the import package, so any host can show the same name.

### D5. The import's preview is the page's own compile and layout

The dialog compiles the precheck's sheet with `analyzeDocument` of `@meltemi/diagrams-editor`,
outside the project, and draws the first diagram's scene with `renderSvg` into a frame of fixed
size. Flow diagrams are laid out by ELK asynchronously: the same run counter as D1 discards a
picture that arrives late. Sources over 100,000 characters are prechecked and not drawn.

- *Alternative: no picture, counts only.* The counts say what was read, not whether the result
  looks right, which is what the person wants to know before importing.
- *Alternative: add the file, then let the person undo.* It changes the project to answer a
  question.
- **Recommendation:** the picture, with the size cap.

### D6. A mermaid.live link is inflated by the browser

The live editor writes its state as `<serde>:<data>` in the address's fragment, where `pako` is
zlib deflate in URL-safe base64 and `base64` is URL-safe base64 of the JSON (read on 2026-12-10 in
`src/lib/util/serde.ts` of `mermaid-js/mermaid-live-editor`). The page decodes it with
`DecompressionStream("deflate")`, stops at 1 MB of output, parses the JSON and takes its `code`
when it is a string.

- *Alternative: add `pako`.* A dependency for one function the platform has.
- *Alternative: fetch the link.* The page's policy forbids it, and the data is all in the address.
- **Recommendation:** `DecompressionStream`. Where a browser lacks it, the link "could not be
  read", which is the same message as for bad data.

### D7. The number is a part of the message, ordered like its tags

The disc's rect and text become one group `{ role: "number", id: <message key> }`, emitted after
the label group and before the tags. `beforeLabel` looks for the first group of role `label`,
`number` or `tag`. `LayoutResult.numbers?: ReadonlyMap<string, Box>`, beside the existing
`tags`, gives the discs, and `drawOverlay` adds one more hole to the mask it already builds.

- *Alternative: start the effect's track at the disc's edge.* It would move every mark of a
  numbered message (`motionStateAt`, the MCP preview's `along`, a story's `draw`) to fix a paint
  order.
- *Alternative: a separate layer under all messages for effects.* It breaks the rule that an
  effect lives in its target's group, which highlights and stories rely on.
- **Recommendation:** the group and the order. The track does not change, so no instant, mark or
  baseline of motion moves, and a still picture paints the same pixels.

### D8. A relation's glow stays above the drawing

`pulse` on a relation draws a band at half opacity in the `motion` group, above everything,
labels included. It also crosses the disc.

- *Alternative: mask the band at the disc.* The band is translucent and already crosses labels by
  design; a hole only at the number would look like a defect.
- **Recommendation:** leave it. The number stays readable through a band at half opacity.

### D9. The export preview is `produceExport`, outlined, in an `<img>`

`packages/playground/src/exports/preview.ts` builds the dialog's own request with the format
`svg`, static, and the font policy `outlined`, runs it through `studio.settled` like an export,
and shows the text as a `blob:` image. It is redrawn 150 ms after a change settles, with the run
counter of D1. Under it, the size in pixels comes from the SVG's own `width` and `height`, times
the scale for PNG; a video shows its frame, rate and duration from `VIDEO_DEFAULTS` and the
Duration field's rule.

- *Alternative: inline SVG.* The picture's markup would join the page's document: its ids and
  styles could collide with the page's, and a link in it would be live.
- *Alternative: the `embedded` policy.* An image cannot load the page's fonts, so they would have
  to be embedded on every redraw, a large string each time; `system` would draw the wrong fonts.
- *Alternative: show the weight of the file too.* It needs the real export with its fonts on each
  change. The size in pixels is free.
- **Recommendation:** outlined, as an image, with the size in pixels only.

### D10. Three views behind tabs, with a shared side

The left side (preview, size, branding switch, language) stays; the right side is one of **This
diagram**, **Profiles** and **Catalog**, a `tablist` like the account panel's. The format is a
`radiogroup` with three labelled clusters. Instant, Link, Size and Frames per second go into a
native `<details>`.

- *Alternative: one view, with profiles and catalog in a second disclosure.* Less to build, but
  it keeps three jobs in one scroll, which is what the owner reported.
- **Recommendation:** tabs.

### D11. Options are remembered per browser

`localStorage["meltemi.playground.export"]` holds the format, the font policy, the scale, the
motion choice, the player's options and whether **More options** was open, written when an export
succeeds and validated when read.

- *Alternative: per project.* A cloud project has an id and the browser project does not; the
  choices kept are habits of the person, not properties of a document.
- *Alternative: remember everything.* A remembered theme, instant or link would silently apply to
  another file. The branding switch stays on at each opening, as the entitlement's rule says.
- **Recommendation:** per browser, those six values.

### D12. Everyone sees the branding switch; the page decides for a local workspace

The switch reads **Meltemi branding** and is on. It is unlocked for a cookie session with
`entitlements.unbranded` and for `session.kind === "local"`. Otherwise it is rendered locked (the
input `disabled`, a lock glyph, one line with the way in), and `build` ignores it.

- *Alternative: change the local session answer to say `unbranded: true`.* One rule for the page,
  but it edits the long session requirement of `cloud-accounts` to say something the page can
  decide: a local workspace is the person's own machine, where the CLI already writes
  `frame none`.
- *Alternative: keep hiding it from those who cannot use it.* That is today's behaviour, and the
  reason the owner could not find it.
- *Alternative: keep the checkbox "Export without…".* A negative box does not read well beside a
  preview that shows the strip; a switch named for the thing it shows does.
- **Recommendation:** the switch, shown to all, unlocked by the page for a local workspace.

### D13. A success colour, and states that do not depend on it

`--pg-success` joins `--pg-error` and `--pg-warning` in the three theme blocks of
`playground.css` (light `#1a7f37`, dark `#4ac26b`, both checked at 4.5:1 or more against
`--pg-bg` in a unit test). The status region draws its icon and its border in the state's colour
and its words in `--pg-fg`, so no text depends on a tinted pair.

- *Alternative: reuse `--pg-accent` for success.* The accent already means selection and focus.
- **Recommendation:** the new token.

### D14. Narrow and touch rules are scoped to the two dialogs

`.pg-dialog.import` and `.pg-dialog.export` take the full-screen rule the settings dialog has at
720 px, with `position: sticky` actions and `scroll-padding-bottom` for them, and a
`@media (pointer: coarse)` block that sets `min-height: 44px` on their controls.

- *Alternative: the whole page.* The header, the explorer and the inspector would all change
  size; that is a change of its own.
- **Recommendation:** the two dialogs.

### D15. Motion

Only opacity moves: the preview's picture cross-fades over `--pg-motion-fast` when it is
replaced, and the lock line fades in. Nothing animates height or position, so no control shifts.
The global `prefers-reduced-motion` rule already stops both.

## Risks / Trade-offs

- [A scene consumer assumes a message's group has only `label` and `tag` groups] → search
  `role === "tag"` across `render`, `motion`, `player`, `canvas` and `editor` in the first task of
  that group, and run the sketch themes' baselines, whose painter walks groups by role.
- [The outlined preview differs from an `embedded` export by a hair of hinting] → it is a preview
  at a fraction of its size; the exported file is unchanged, and the spec's identity scenarios
  ("Same SVG") stay on the export.
- [The clipboard write is refused in the headless browser of the suite] → grant the permission
  in the scenario's context, and cover the refusal with a second scenario that denies it.
- [The cloud browser scenarios read the old checkbox] → `scenarios-unbranded.ts` and
  `scenarios-sponsors.ts` are updated in the same group as the switch.
- [A long kind or title makes a long file name] → `suggestedName` keeps the importer's limit of
  40 characters for ids.
- [The counts in the scenarios (9 mapped) were read from the built CLI of the main checkout] →
  the scenarios tie them to what `import --check` prints, so the test reads the number from the
  importer and not from this text.
- [Two changes edit the import package] → `mermaid-12-import` changes the Mermaid front-ends and
  the writer and modifies only the spec `mermaid-import`; this change touches `import.ts`,
  `report.ts` and the spec `diagram-import`. No requirement is modified by both.

## Open Questions

None that change the specs. The exact glyphs of the four states come from the canvas's existing
16 × 16 set and are chosen when the region is built.
