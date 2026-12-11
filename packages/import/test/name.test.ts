import { describe, expect, it } from "vitest";
import { importText, suggestedName } from "@meltemi/diagrams-import";

const SEQUENCE = "sequenceDiagram\n    Alice->>John: Hello\n";

describe("a name for a source without a file", () => {
  it("names the diagram and keeps the header free of any file", () => {
    const result = importText(SEQUENCE, { name: "imported-sequence" });
    expect(result.status).toBe("complete");
    expect(result.text).toContain("diagram imported_sequence: sequence");
    expect(result.text).toContain("// Imported from mermaid by meltemi-diagrams.");
    expect(result.text).not.toMatch(/\.txt|\.mmd/);
    expect(result.diagrams[0]!.title).toBeNull();
  });

  it("lets the source's title win over the given name", () => {
    const result = importText("sequenceDiagram\n    title: Checkout flow\n    Alice->>John: Hi\n", {
      name: "imported-sequence",
    });
    expect(result.diagrams[0]!.id).toBe("checkout_flow");
    expect(result.diagrams[0]!.title).toBe("Checkout flow");
  });

  it("falls back to the kind when the given name keeps nothing", () => {
    const result = importText(SEQUENCE, { name: "///" });
    expect(result.diagrams[0]!.id).toBe("sequence_diagram");
  });

  it("rewrites a name that cannot be an id as ids are", () => {
    expect(importText(SEQUENCE, { name: "2026-plan" }).diagrams[0]!.id).toBe("n2026_plan");
  });

  it("puts the file's stem before the given name", () => {
    const result = importText(SEQUENCE, { fileName: "payments.mmd", name: "other" });
    expect(result.diagrams[0]!.id).toBe("payments");
    expect(result.text).toContain("// Imported from payments.mmd (mermaid) by meltemi-diagrams.");
  });
});

describe("the title of an imported diagram", () => {
  it("is the PlantUML block's name", () => {
    const result = importText("@startuml checkout\nAlice -> Bob: Hi\n@enduml\n");
    expect(result.diagrams[0]!.title).toBe("checkout");
  });

  it("is the nearest Markdown heading", () => {
    const result = importText("# Payments\n\n```mermaid\nflowchart LR\n  a --> b\n```\n", {
      format: "markdown",
    });
    expect(result.diagrams[0]!.title).toBe("Payments");
  });

  it("is null for an untitled diagram", () => {
    expect(importText("flowchart LR\n  a --> b\n").diagrams[0]!.title).toBeNull();
  });
});

describe("suggestedName", () => {
  const name = (text: string, fileName?: string) => suggestedName(importText(text), fileName);

  it("takes the file's name without its extension", () => {
    expect(suggestedName(importText(SEQUENCE, { fileName: "payments.mmd" }), "payments.mmd")).toBe(
      "payments",
    );
  });

  it("takes the title as a file name", () => {
    expect(name("sequenceDiagram\n    title: Checkout flow\n    Alice->>John: Hi\n")).toBe(
      "checkout-flow",
    );
  });

  it.each([
    ["flowchart LR\n  a --> b\n", "imported-flowchart"],
    ["graph TD\n  a --> b\n", "imported-flowchart"],
    [SEQUENCE, "imported-sequence"],
    ['C4Context\n  Person(a, "A")\n', "imported-c4"],
    ['C4Container\n  Person(a, "A")\n', "imported-c4"],
    ['C4Component\n  Person(a, "A")\n', "imported-c4"],
    ['C4Dynamic\n  Person(a, "A")\n', "imported-c4"],
    ["architecture-beta\n  service db(database)[DB]\n", "imported-architecture"],
    ["block-beta\n  a b\n", "imported-block"],
    ["gantt\n  dateFormat YYYY-MM-DD\n  section S\n  Task :a1, 2026-01-01, 3d\n", "imported-gantt"],
    ["@startuml\nAlice -> Bob: Hi\n@enduml\n", "imported-sequence"],
    ["@startuml\n[API] --> [DB]\n@enduml\n", "imported-plantuml"],
    ['@startuml\n!include <C4/C4_Container>\nPerson(a, "A")\n@enduml\n', "imported-c4"],
  ])("names %j by its kind", (text, expected) => {
    expect(name(text)).toBe(expected);
  });

  it("says diagrams for several untitled ones", () => {
    const markdown = [
      "```mermaid\nflowchart LR\n  a --> b\n```",
      "```mermaid\nflowchart LR\n  c --> d\n```",
      "```mermaid\nsequenceDiagram\n  A->>B: x\n```",
    ].join("\n\n");
    expect(suggestedName(importText(markdown, { format: "markdown" }))).toBe("imported-diagrams");
  });

  it("keeps a long title to 40 characters at a word", () => {
    const title = "The quite long checkout flow of the online shop for returning customers";
    const suggested = name(`sequenceDiagram\n    title: ${title}\n    Alice->>John: Hi\n`);
    expect(suggested.length).toBeLessThanOrEqual(40);
    expect(suggested).toBe("the-quite-long-checkout-flow-of-the");
  });

  it("is imported when nothing was imported", () => {
    expect(name("classDiagram\n  class Animal\n")).toBe("imported");
    expect(name("")).toBe("imported");
  });
});
