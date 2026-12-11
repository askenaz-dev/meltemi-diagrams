// What the import dialog's button does (`web-playground`, "Importing Mermaid and PlantUML", "The
// Import button says why", "A pasted source claims no file"): the file it adds and what it says, or
// nothing on a page that turned read-only. The dialog's drawing is covered by the browser suite.
import { describe, expect, it, vi } from "vitest";

// The page's DOM helpers are not needed to import: the report dialog is only opened on demand.
vi.mock("../src/ui.js", () => ({
  ICONS: { import: "", problems: "" },
  announce: () => undefined,
  chooseFiles: () => Promise.resolve([]),
  download: () => undefined,
  field: () => undefined,
  h: () => undefined,
  icon: () => undefined,
  openDialog: () => undefined,
}));

const { importSource } = await import("../src/import-dialog.js");

/** The parts of the page an import uses, and what it did to them. */
function playground(readOnly: boolean, files: string[] = []) {
  const calls: string[] = [];
  const added = new Map<string, string>();
  const page = {
    studio: {
      readOnly,
      host: { has: (path: string) => files.includes(path) || added.has(path) },
      addFiles: (entries: Iterable<readonly [string, string]>) => {
        for (const [path, text] of entries) {
          added.set(path, text);
          calls.push(`add ${path}`);
        }
      },
    },
    keepNow: () => void calls.push("keep"),
    status: (message: string) => void calls.push(`status ${message}`),
  };
  return { page: page as unknown as Parameters<typeof importSource>[0], calls, added };
}

const SEQUENCE = "sequenceDiagram\n    Alice->>John: Hello\n";

describe("importing a source", () => {
  it("adds the file the name gives and says so", () => {
    const { page, calls, added } = playground(false);
    const outcome = importSource(page, { text: "graph TD\n  A --> B\n", name: "imported" });
    expect(outcome).toMatchObject({ added: "diagrams/imported.meltemi" });
    expect(calls[0]).toBe("add diagrams/imported.meltemi");
    expect(calls).toContain("keep");
    expect(calls.at(-1)).toMatch(
      /^status Imported mermaid into diagrams\/imported\.meltemi: complete/,
    );
    expect(added.get("diagrams/imported.meltemi")).toMatch(/diagram imported: flow/);
  });

  it("names a pasted source's diagram after the file and claims no file", () => {
    const { page, added } = playground(false);
    importSource(page, { text: SEQUENCE, name: "imported-sequence" });
    const text = added.get("diagrams/imported-sequence.meltemi")!;
    expect(text).toContain("diagram imported_sequence: sequence");
    expect(text).toContain("// Imported from mermaid by meltemi-diagrams.");
  });

  it("names a chosen file's diagram after the file and names the file", () => {
    const { page, added } = playground(false);
    importSource(page, { text: SEQUENCE, name: "payments", fileName: "payments.mmd" });
    const text = added.get("diagrams/payments.meltemi")!;
    expect(text).toContain("diagram payments: sequence");
    expect(text).toContain("// Imported from payments.mmd (mermaid) by meltemi-diagrams.");
  });

  it("proposes the name from the source when the person gave none", () => {
    const { page, added } = playground(false);
    expect(importSource(page, { text: "flowchart LR\n  a --> b\n" })).toMatchObject({
      added: "diagrams/imported-flowchart.meltemi",
    });
    expect(added.get("diagrams/imported-flowchart.meltemi")).toContain(
      "diagram imported_flowchart: flow",
    );
  });

  it("takes the next free path when the name is taken", () => {
    const { page } = playground(false, ["diagrams/imported-sequence.meltemi"]);
    expect(importSource(page, { text: SEQUENCE, name: "imported-sequence" })).toMatchObject({
      added: "diagrams/imported-sequence-2.meltemi",
    });
  });

  it("uses the proposed name when the field holds nothing a path keeps", () => {
    const { page } = playground(false);
    expect(importSource(page, { text: SEQUENCE, name: "///" })).toMatchObject({
      added: "diagrams/imported-sequence.meltemi",
    });
  });

  it("rewrites a name that cannot be an id", () => {
    const { page, added } = playground(false);
    importSource(page, { text: SEQUENCE, name: "2026-plan" });
    expect(added.get("diagrams/2026-plan.meltemi")).toContain("diagram n2026_plan: sequence");
  });

  it("imports a partial source and says how many findings it has", () => {
    const { page, calls } = playground(false);
    const outcome = importSource(page, {
      text: "flowchart LR\n  a --> b\n  A --=> B\n",
      name: "x",
    });
    expect(outcome).toMatchObject({ added: "diagrams/x.meltemi" });
    expect(calls.at(-1)).toMatch(/partial, \d+ findings/);
  });

  it("adds nothing for a source that cannot be imported", () => {
    const { page, calls } = playground(false);
    expect(importSource(page, { text: "classDiagram\n  class A\n", name: "x" })).toMatchObject({
      refused: "nothing",
    });
    expect(calls).toEqual([]);
  });

  it("adds nothing for an empty source", () => {
    const { page, calls } = playground(false);
    expect(importSource(page, { text: "  ", name: "x" })).toEqual({ refused: "empty" });
    expect(calls).toEqual([]);
  });

  it("adds nothing and says nothing was added once the page is read-only", () => {
    const { page, calls } = playground(true);
    expect(importSource(page, { text: "graph TD\n  A --> B\n", name: "x" })).toEqual({
      refused: "read-only",
    });
    expect(calls).toEqual([]);
  });
});
