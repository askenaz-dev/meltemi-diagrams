# @meltemi/diagrams-import

Imports Mermaid (`flowchart`, `sequenceDiagram`, `C4*`, `architecture-beta`, `block-beta`, `gantt`)
and PlantUML (component, deployment, use case, sequence and C4-PlantUML, with the preprocessor)
into `.meltemi` sheets, with a report that says what was mapped, approximated or dropped, and
merges a re-import into a sheet that was adjusted since. A Mermaid `gantt` keeps the dates Mermaid
draws: the importer replays Mermaid's own scheduling and reports every task that Meltemi dates
differently.

It is part of [Meltemi Diagrams](https://github.com/askenaz-dev/meltemi-diagrams#readme), diagrams as code with a canvas, motion and
exports. Every package of the product has the same version.

## Install

```bash
npm install @meltemi/diagrams-import
```

Node 22.12.0 or later. The package is an ES module with type declarations.

## Use

```ts
import { importText } from "@meltemi/diagrams-import";

const result = importText("flowchart LR\n  shop[Web shop] --> orders[(Orders)]\n");
console.log(result.status, result.format); // the outcome and "mermaid"
console.log(result.text); // the .meltemi sheet
for (const finding of result.findings) console.log(finding);
```

A source read from a file takes `fileName`, which names its diagrams and is named in the sheet's
header. A source without a file, such as pasted text, takes `name` instead, which names a diagram
its source leaves unnamed and never reaches the header. Each diagram of the result carries the
`title` its source gives it, or `null`. `suggestedName` proposes the name of the file to create:

```ts
import { importText, suggestedName } from "@meltemi/diagrams-import";

const pasted = "sequenceDiagram\n  Alice->>John: Hello\n";
const name = suggestedName(importText(pasted)); // "imported-sequence"
const result = importText(pasted, { name }); // diagram imported_sequence: sequence
```

## Documentation

- [Mermaid coverage](https://github.com/askenaz-dev/meltemi-diagrams/blob/main/docs/import/mermaid.md)
- [PlantUML coverage](https://github.com/askenaz-dev/meltemi-diagrams/blob/main/docs/import/plantuml.md)
- [From Mermaid](https://github.com/askenaz-dev/meltemi-diagrams/blob/main/docs/tracks/from-mermaid.md)
- [From PlantUML](https://github.com/askenaz-dev/meltemi-diagrams/blob/main/docs/tracks/from-plantuml.md)
- [All documentation](https://github.com/askenaz-dev/meltemi-diagrams/blob/main/docs/README.md)

## Licence

MIT. Third-party components and their licences are listed in [THIRD_PARTY_LICENSES.md](https://github.com/askenaz-dev/meltemi-diagrams/blob/main/THIRD_PARTY_LICENSES.md).
