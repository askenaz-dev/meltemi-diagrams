# 0082 — The import dialog checks before it imports, and the export dialog shows what it writes

## Context

On 2026-12-10 the owner imported a Mermaid sequence diagram in the web application and reported
four things. The import dialog said nothing until **Import** was pressed, its name field always
read `imported`, and the page told the importer that pasted text was a file called `imported.txt`,
so the sheet's header named a file nobody had. A numbered message's disc was painted over by the
canvas's selection outline and by the `trace` and `flow` effects, in every output. The export
dialog was one long column of fields with nothing showing the picture it would write. And the
control to export without the branding, which owners, administrators and entitled accounts have,
was hidden from everybody else, so nobody could tell it existed. The change is
`import-export-polish`.

## Decision

- **The precheck is the import.** The dialog runs `importText` on its source, at once on paste,
  drop and file choice and 250 ms after typing, and shows the result in a status region with four
  states, each with an icon and words. The import uses the same call, so the two cannot disagree.
- **The Import button is never a dead control.** When nothing can be imported it looks unavailable
  (`aria-disabled`) and stays reachable; a press moves focus to the region that says why.
- **A source without a file has a name, not a file name.** `ImportOptions.name` names a diagram the
  source does not name, after the file's stem and before its kind, and never reaches the header.
  `ImportedDiagram.title` carries the name the source gives a diagram, and `suggestedName` turns a
  result into the name a host proposes: the file's stem, else the title, else `imported-<kind>`,
  `imported-diagrams` for several untitled diagrams, `imported` when nothing was imported.
- **A message's number is a part of the message.** Its disc and digits are a scene group of role
  `number` after the label and before the tags; effects and a story's `trace` go before it, and the
  canvas's outlines leave a hole for it from `LayoutResult.numbers`. The track does not change, so
  no instant, mark or still picture moves.
- **The export dialog previews the export itself**: the dialog's request as a static outlined SVG,
  shown as an image. Formats are grouped as picture, page and video; the less used options sit in a
  disclosure that counts what is set; the profiles and the catalog are views of their own; the
  format, the font policy, the scale, the motion, the player's options and the disclosure are
  remembered per browser.
- **Everyone sees the branding switch.** It reads **Meltemi branding** and is on at each opening. It
  works for an entitled account and in a local workspace, where the command line already writes
  `frame none`; for anybody else it is locked and says how the permission is obtained.

## Alternatives considered

- **A disabled Import button**, as asked: it cannot take focus, explains nothing to a keyboard or
  touch user, and has poor contrast.
- **Running the precheck in a worker**: a second bundle of the importer and a message protocol for
  a call that takes milliseconds on the sources people paste.
- **Starting an effect's track at the disc's edge**: every mark of a numbered message would move,
  in the MCP preview and in stories, to fix a drawing order.
- **Inline SVG or embedded fonts for the export preview**: the picture's ids and styles would join
  the page, or every redraw would carry its fonts.
- **Saying `unbranded: true` in the local session answer**: it edits the session contract for what
  the page can decide by itself.

## Consequences

- Pasted sources get readable file and diagram names, and their sheets no longer name a file.
- Hosts other than the web application can propose the same name with `suggestedName`.
- An SVG of a numbered sequence diagram has one more group per message; its pixels do not change.
- A person who may not export without the branding sees the switch locked, with the way to get it.
