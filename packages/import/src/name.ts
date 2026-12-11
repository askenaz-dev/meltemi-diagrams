import { MERMAID_SUPPORTED, stemOf } from "./detect.js";
import type { ImportedDiagram, ImportResult } from "./report.js";

/** The longest name `suggestedName` gives, as the importer's ids. */
const LONGEST = 40;

/** A text as a file name: lower case words of letters and digits joined by `-`, at most 40. */
function fileWords(text: string): string {
  const words = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== "");
  let name = "";
  for (const word of words) {
    const next = name === "" ? word : `${name}-${word}`;
    if (next.length > LONGEST && name !== "") break;
    name = next.slice(0, LONGEST);
  }
  return name;
}

/**
 * The word for a diagram's kind in a suggested name: the Mermaid type it is read as (`flowchart`
 * for `graph`, `sequence` for `sequenceDiagram`, `c4` for every C4 view), `c4` and `sequence` for
 * PlantUML's, and `plantuml` for its component, deployment and use case diagrams.
 */
function kindWord(diagram: ImportedDiagram): string {
  const { format, kind } = diagram.source;
  if (/^c4/i.test(kind)) return "c4";
  if (format === "mermaid") {
    const read = MERMAID_SUPPORTED[kind];
    if (read !== undefined) return read;
  } else if (kind === "sequence") return "sequence";
  else if (kind === "description") return "plantuml";
  return fileWords(kind.replace(/Diagram$/, "").replace(/-beta$/, "")) || "diagram";
}

/**
 * The name a host proposes for the file an import creates: the file's name without its extension
 * when the source is a file; else the name or title the source gives its first diagram, as a file
 * name (`Checkout flow` is `checkout-flow`); else `imported-<kind>` for one diagram
 * (`imported-sequence`) and `imported-diagrams` for several; `imported` when nothing was imported.
 */
export function suggestedName(result: ImportResult, fileName?: string): string {
  if (fileName !== undefined) {
    const stem = stemOf(fileName).trim();
    if (stem !== "") return stem;
  }
  const first = result.diagrams[0];
  if (!first) return "imported";
  const titled = first.title === null ? "" : fileWords(first.title);
  if (titled !== "") return titled;
  if (result.diagrams.length > 1) return "imported-diagrams";
  return `imported-${kindWord(first)}`;
}
