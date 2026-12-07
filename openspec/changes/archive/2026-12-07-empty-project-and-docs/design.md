## Context

The playground's canvas sends its edits to the open file's `CanvasSession`. With no `.meltemi` file open, that session has no analysis, so `receive` returned nothing: no plan and no rejection. The canvas had already marked the edit pending and announced it. Adding a file emits no `changed`, which is what keeps the anonymous project.

## Decisions

- The studio answers the canvas's actions while nothing can be drawn. `createDiagram` becomes a new file through `addFiles` and the explorer's starter text, titled with the kind's name. Other actions get `edit.unsafe-target` with a reason. The file goes to the root, as the explorer's empty-project button does, and is named by the kind so that the person can rename it. The studio emits `changed` for it, so the page keeps it as it keeps typing.
- The empty message carries `creatable` (none in view mode), which the shared canvas already draws for a source without diagrams. Nothing changes in `@meltemi/diagrams-canvas` or in VS Code, whose canvas always has a source.
- The Docs menu's entries are links (`target="_blank"`, `rel="noopener"`), so they can be copied or opened with the middle button. `docs.ts` holds the addresses; the VS Code guide opens at its installation heading in each language. The label stays visible on wide screens, because being seen is the point: the header wraps below about 1170 pixels instead of 1070.
