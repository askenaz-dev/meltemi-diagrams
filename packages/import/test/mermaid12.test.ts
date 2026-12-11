// Mermaid 11.13 to 12.4 (`mermaid-import`, change `mermaid-12-import`): the syntax newer than the
// importer was written against, read without inventing anything, and the newer diagram types.
import { describe, expect, it } from "vitest";
import { compile } from "@meltemi/diagrams-model";
import {
  detectFormat,
  importText,
  MERMAID_COVERAGE,
  type ImportResult,
} from "@meltemi/diagrams-import";

const codes = (r: ImportResult) => r.findings.map((f) => f.code);
const constructs = (r: ImportResult, code: string) =>
  r.findings.filter((f) => f.code === code).map((f) => f.construct);

/** Imports a Mermaid source and checks that the sheet compiles without errors. */
function run(text: string, options: Parameters<typeof importText>[1] = {}): ImportResult {
  const result = importText(text, { fileName: "sheet.mmd", ...options });
  if (result.text !== null) {
    const errors = compile(result.text).diagnostics.filter((d) => d.severity === "error");
    expect(errors, result.text).toEqual([]);
  }
  return result;
}

const sequence = (...lines: string[]) => run(["sequenceDiagram", ...lines].join("\n"));

describe("Mermaid diagram types", () => {
  it.each([
    "venn-beta",
    "ishikawa-beta",
    "wardley-beta",
    "cynefin-beta",
    "treeView-beta",
    "eventmodeling",
    "railroad-beta",
    "railroad-ebnf-beta",
    "railroad-abnf-beta",
    "railroad-peg-beta",
  ])("knows %s as a type that is not imported", (keyword) => {
    const result = importText(`${keyword}\n  a\n`);
    expect(detectFormat(`${keyword}\n  a\n`)).toBe("mermaid");
    expect(result.status).toBe("failed");
    expect(codes(result)).toEqual(["import.unsupported-diagram"]);
    expect(result.findings[0]!.message).toBe(`Mermaid \`${keyword}\` diagrams are not imported.`);
  });

  it("names the newer types in the hint", () => {
    const hint = importText("classDiagram\n  class A\n").findings[0]!.hints!.join(" ");
    for (const word of ["kanban", "swimlane-beta", "agentflow", "usecase-beta"]) {
      expect(hint).toContain(word);
    }
  });

  it("writes the coverage against Mermaid 12.4", async () => {
    const { COVERAGE_VERSIONS } = await import("@meltemi/diagrams-import");
    expect(COVERAGE_VERSIONS.mermaid).toBe("Mermaid 12.4");
  });
});

describe("sequence syntax of 11.13 to 12.4", () => {
  it("reads an inline alias", () => {
    const result = sequence('    participant API@{ "type": "boundary", "alias": "Public API" }');
    expect(result.text).toContain('boundary API "Public API"');
    expect(codes(result)).toEqual([]);
  });

  it("lets the external alias win", () => {
    const result = sequence(
      '    participant API@{ "type": "boundary", "alias": "Internal Name" } as External Name',
    );
    expect(result.text).toContain('boundary API "External Name"');
  });

  it("keeps the whole part of a decimal start", () => {
    const result = sequence("    autonumber 10.5 0.5", "    Alice->>John: Hi");
    expect(result.text).toMatch(/\n {2}autonumber 10\n/);
    expect(constructs(result, "import.approximated")).toEqual(["sequence.autonumber.step"]);
    expect(result.status).toBe("complete");
    expect(sequence("    autonumber 0.5", "    A->>B: x").text).toMatch(/autonumber 0\n/);
  });

  it("refuses a number Mermaid does not read", () => {
    const result = sequence("    autonumber 1.234", "    Alice->>John: Hi");
    expect(constructs(result, "import.syntax")).toEqual(["sequence.autonumber"]);
    expect(result.text).not.toMatch(/autonumber/);
  });

  it("reads half arrows as messages, approximated", () => {
    const result = sequence("    Alice-|\\John: Ping", "    John--|/Alice: Pong");
    expect(result.text).toContain('Alice -> John: "Ping"');
    expect(result.text).toContain('John --> Alice: "Pong"');
    expect(constructs(result, "import.approximated")).toEqual([
      "sequence.message.half",
      "sequence.message.half",
    ]);
    expect(result.status).toBe("complete");
  });

  it("writes a reverse half arrow from the right participant", () => {
    const result = sequence("    Alice//-John: Ack");
    expect(result.text).toContain('John -> Alice: "Ack"');
    expect(constructs(result, "import.approximated")).toEqual(["sequence.message.half"]);
  });

  it.each([
    ["-|\\", "->", false],
    ["-|/", "->", false],
    ["-\\\\", "->", false],
    ["-//", "->", false],
    ["/|-", "->", true],
    ["\\|-", "->", true],
    ["//-", "->", true],
    ["\\\\-", "->", true],
    ["--|\\", "-->", false],
    ["--|/", "-->", false],
    ["--\\\\", "-->", false],
    ["--//", "-->", false],
    ["/|--", "-->", true],
    ["\\|--", "-->", true],
    ["//--", "-->", true],
    ["\\\\--", "-->", true],
  ])("reads the half arrow %s", (token, arrow, reverse) => {
    const result = sequence(`    Alice${token}John: x`);
    const expected = reverse ? `John ${arrow} Alice: "x"` : `Alice ${arrow} John: "x"`;
    expect(result.text).toContain(expected);
    expect(result.status).toBe("complete");
  });

  it("does not read an unfinished token", () => {
    const result = sequence("    Alice-|John: Hi");
    expect(constructs(result, "import.syntax")).toEqual(["sequence.statement"]);
    expect(result.text).toContain("// Not imported: Alice-|John: Hi");
    expect(result.status).toBe("partial");
  });

  it("keeps a participant id with a hyphen", () => {
    const result = sequence("    order-api->>b: x");
    expect(result.text).toContain('order_api -> b: "x"');
  });
});

describe("exact message heads", () => {
  it("keeps a lost message's cross and a line without a head", () => {
    const result = sequence("    Alice-xJohn: Lost", "    Alice->John: Open");
    expect(result.text).toContain('Alice -> John: "Lost" as m1');
    expect(result.text).toContain('Alice -> John: "Open" as m2');
    expect(result.text).toContain("style m1 { arrowhead cross }");
    expect(result.text).toContain("style m2 { arrowhead none }");
    expect(codes(result)).not.toContain("import.approximated");
  });

  it("names nothing that needs no style", () => {
    const result = sequence("    Alice->>John: Hello", "    John-->>Alice: Hi");
    expect(result.text).not.toMatch(/ as m\d/);
    expect(result.text).not.toContain("style");
  });

  it("moves a message's name past a participant that has it", () => {
    const result = sequence("    participant m1", "    m1-xJohn: Lost");
    expect(result.text).toContain('m1 -> John: "Lost" as m2');
  });

  it("has no approximated entry left for -x, --x, -> and -->", () => {
    for (const arrow of ["-x", "--x", "->", "-->"]) {
      const entry = MERMAID_COVERAGE.find((e) => e.construct === `sequence.message.${arrow}`);
      expect(entry?.status, arrow).toBe("mapped");
    }
  });
});

describe("sequence central connections", () => {
  it("puts a circle at the target", () => {
    const result = sequence(
      "    participant Alice",
      "    participant John",
      "    Alice->>()John: Hello John",
    );
    expect(result.text).toContain('Alice -> John: "Hello John" as m1');
    expect(result.text).toContain("style m1 { arrowhead circle }");
    expect(constructs(result, "import.approximated")).toEqual(["sequence.message.central"]);
    expect(codes(result)).not.toContain("import.renamed-id");
    expect(result.text).not.toMatch(/participant John_2|\(\)/);
  });

  it("puts a circle at both ends", () => {
    const result = sequence("    John()->>()Alice: Great!");
    expect(result.text).toContain('John -> Alice: "Great!" as m1');
    expect(result.text).toContain("style m1 { arrowtail circle; arrowhead circle }");
  });

  it("puts a circle at the source", () => {
    const result = sequence("    Alice()->>John: Hi");
    expect(result.text).toContain("style m1 { arrowtail circle }");
  });

  it("refuses a connection without a participant", () => {
    const result = sequence("    participant Alice", "    Alice->>(): Hello");
    expect(constructs(result, "import.syntax")).toEqual(["sequence.statement"]);
    expect(result.text).not.toMatch(/participant (?!Alice)/);
    expect(result.status).toBe("partial");
  });
});

const mmd = (...lines: string[]) => run(lines.join("\n"));
const withFront = (config: string[], ...lines: string[]) =>
  run(["---", "config:", ...config.map((l) => `  ${l}`), "---", ...lines].join("\n"));
/** The sheet's lines, trimmed, to look for statements wherever they are nested. */
const lines = (r: ImportResult) => (r.text ?? "").split("\n").map((l) => l.trim());

describe("the newer flow types", () => {
  it("imports the four of them with the right type", () => {
    const types = [
      mmd("kanban", "  todo[Todo]", "    a[Task]"),
      mmd("swimlane-beta LR", "  subgraph s [Lane]", "    a", "  end"),
      mmd("agentflow TB", "  a --> b"),
      mmd("usecase-beta", "  actor User", "  User --> Login"),
    ].map((r) => {
      expect(codes(r)).not.toContain("import.unsupported-diagram");
      return /diagram \w+: (\w+)/.exec(r.text ?? "")?.[1];
    });
    expect(types).toEqual(["free", "flow", "flow", "flow"]);
  });
});

describe("architecture alignment", () => {
  const services = [
    "architecture-beta",
    "  service db1(database)[DB 1]",
    "  service db2(database)[DB 2]",
    "  service db3(database)[DB 3]",
    "  service mcp(server)[MCP]",
  ];

  it("writes a column of databases", () => {
    const r = mmd(...services, "  align column db1 db2 db3");
    expect(lines(r)).toContain("column db1, db2, db3");
    expect(codes(r)).not.toContain("import.syntax");
    expect(r.status).toBe("complete");
  });

  it("drops a directive that cannot hold", () => {
    const r = mmd(...services, "  align row db1", "  align row db1 ghost");
    expect(lines(r).some((l) => l.startsWith("row "))).toBe(false);
    expect(constructs(r, "import.unsupported-construct")).toEqual([
      "architecture.align",
      "architecture.align",
    ]);
    expect(r.status).toBe("complete");
  });
});

describe("flowchart counterparts", () => {
  const accepts = (...names: string[]) => ({ hasIcon: (n: string) => names.includes(n) });

  it("puts an icon in a square", () => {
    const r = run(
      'flowchart LR\n  A@{ icon: "fa:user", form: "square", label: "User Icon", pos: "t", h: 60 }',
      accepts("fa:user"),
    );
    expect(lines(r)).toContain('node A "User Icon"');
    expect(lines(r)).toContain(
      'style A { icon "fa:user"; shape square; iconPosition center; labelPosition top; iconSize 60 }',
    );
    expect(r.findings).toEqual([]);
  });

  it("draws an icon alone", () => {
    const r = mmd("flowchart LR", '  A@{ icon: "tabler:user", label: "User" }');
    expect(lines(r)).toContain('node A "User"');
    expect(lines(r)).toContain('style A { icon "tabler:user"; shape icon }');
  });

  it("drops an icon that cannot be drawn and keeps the node", () => {
    const r = mmd("flowchart LR", '  A@{ icon: "fa:user", label: "User" }');
    expect(lines(r)).toContain('node A "User"');
    expect(r.text).not.toContain("icon");
    const dropped = r.findings.filter((f) => f.code === "import.unsupported-construct");
    expect(dropped).toHaveLength(1);
    expect(dropped[0]!.message).toContain("fa:user");
    expect(r.status).toBe("complete");
  });

  it("still reports the fields it does not read", () => {
    const r = mmd(
      "flowchart LR",
      '  A@{ img: "https://example.com/a.png", w: 60, constraint: "on", label: "A" }',
    );
    expect(constructs(r, "import.unsupported-construct")).toEqual([
      "flowchart.meta",
      "flowchart.meta",
      "flowchart.meta",
    ]);
  });

  it("drops a click on an id that no node has", () => {
    const r = mmd("flowchart LR", "  A --> B", '  click ghost "https://example.com"');
    expect(r.text).not.toContain("url");
    expect(constructs(r, "import.unsupported-construct")).toEqual(["flowchart.click"]);
  });

  it("clamps the icon size", () => {
    const r = mmd("flowchart LR", '  A@{ icon: "tabler:user", h: 400 }');
    expect(r.text).toContain("iconSize 128");
  });

  it("takes an icon token from a label", () => {
    const r = run('flowchart LR\n  B["fa:fa-ban forbidden"]', accepts("fa:ban"));
    expect(lines(r)).toContain('node B "forbidden"');
    expect(lines(r)).toContain('style B { icon "fa:ban" }');
    expect(r.findings).toEqual([]);
  });

  it("keeps the text of an icon token that cannot be drawn", () => {
    const r = mmd("flowchart LR", '  B["fa:fa-ban forbidden"]');
    expect(lines(r)).toContain('node B "forbidden"');
    expect(r.text).not.toContain("icon");
    expect(codes(r)).toEqual(["import.approximated"]);
  });

  it("draws cloud and person", () => {
    const r = mmd("flowchart LR", '  C@{ shape: cloud, label: "CDN" }', "  D@{ shape: person }");
    expect(lines(r)).toContain('node C "CDN"');
    expect(lines(r)).toContain("style C { shape cloud }");
    expect(lines(r)).toContain("style D { shape person }");
    expect(codes(r)).not.toContain("import.approximated");
  });

  it("draws a data store as data", () => {
    const r = mmd("flowchart LR", '  E@{ shape: datastore, label: "Store" }');
    expect(lines(r)).toContain('data E "Store"');
    expect(codes(r)).toEqual(["import.approximated"]);
  });

  it.each([
    ["notch-pent", "pentagon"],
    ["loop-limit", "pentagon"],
    ["lin-doc", "document"],
    ["docs", "document"],
    ["tagged-document", "document"],
  ])("draws %s as %s, approximated", (name, shape) => {
    const r = mmd("flowchart LR", `  A@{ shape: ${name} }`);
    expect(lines(r)).toContain(`style A { shape ${shape} }`);
    expect(codes(r)).toContain("import.approximated");
  });

  it("draws a shape without a counterpart as a node", () => {
    const r = mmd("flowchart LR", "  F@{ shape: bucket }");
    expect(lines(r)).toContain("node F");
    expect(r.text).not.toContain("shape");
    const approximated = r.findings.filter((f) => f.code === "import.approximated");
    expect(approximated).toHaveLength(1);
    expect(approximated[0]!.message).toContain("bucket");
  });

  it("keeps a click's address", () => {
    const r = mmd(
      "flowchart LR",
      "  B --> C",
      '  click B "https://www.github.com" "This is a tooltip for a link"',
      '  click C href "https://www.github.com" _blank',
    );
    expect(r.text!.match(/url "https:\/\/www\.github\.com"/g)).toHaveLength(2);
    expect(constructs(r, "import.approximated")).toEqual([
      "flowchart.click.href",
      "flowchart.click.href",
    ]);
    expect(codes(r)).not.toContain("import.unsupported-construct");
  });

  it("drops a click that calls", () => {
    const r = mmd(
      "flowchart LR",
      "  A --> D",
      '  click A callback "Tooltip for a callback"',
      '  click D "javascript:alert(1)"',
    );
    expect(r.text).not.toContain("url");
    expect(constructs(r, "import.unsupported-construct")).toEqual([
      "flowchart.click",
      "flowchart.click",
    ]);
  });

  const steps = ["flowchart LR", "  Client e1@--> API", "  API e2@--> Cache"];

  it("plays two steps in order", () => {
    const r = mmd(...steps, "  e1@{ step: 1 }", "  e2@{ step: 2 }");
    expect(lines(r)).toContain("animate e1 { effect trace; duration 1s; repeat 1 }");
    expect(lines(r)).toContain("animate e2 { effect trace; duration 1s; delay 1s; repeat 1 }");
    expect(constructs(r, "import.approximated")).toEqual([
      "flowchart.link.step",
      "flowchart.link.step",
    ]);
  });

  it("reads the step duration", () => {
    const r = withFront(
      ["flowchart:", "  stepDuration: 0.5"],
      ...steps,
      "  e1@{ step: 1 }",
      "  e2@{ step: 2 }",
    );
    expect(lines(r)).toContain("animate e1 { effect trace; duration 500ms; repeat 1 }");
    expect(lines(r)).toContain(
      "animate e2 { effect trace; duration 500ms; delay 500ms; repeat 1 }",
    );
  });

  it("drops a step that is not a step, or that starts too late", () => {
    const r = mmd(...steps, "  e1@{ step: first }", "  e2@{ step: 0 }");
    expect(r.text).not.toContain("animate");
    expect(constructs(r, "import.unsupported-construct")).toEqual([
      "flowchart.link.step",
      "flowchart.link.step",
    ]);
    expect(r.status).toBe("complete");
    const late = mmd(...steps, "  e1@{ step: 62 }");
    expect(late.text).not.toContain("animate");
  });

  it("writes a step beside a flowing edge", () => {
    const r = mmd(...steps, "  e1@{ animate: true, step: 1 }");
    expect(r.text!.match(/animate e1 /g)).toHaveLength(2);
    expect(constructs(r, "import.syntax")).toEqual([]);
  });
});

describe("Mermaid look and theme", () => {
  it("draws a hand-drawn flowchart in the sketch theme", () => {
    const r = withFront(["look: handDrawn"], "flowchart LR", "  a --> b");
    expect(lines(r)).toContain('theme "sketch.light"');
    expect(r.findings.map((f) => f.message).join(" ")).not.toContain("look");
  });

  it("draws hand-drawn and dark as sketch.dark", () => {
    const r = withFront(["look: handDrawn", "theme: dark"], "sequenceDiagram", "  a->>b: hi");
    expect(lines(r)).toContain('theme "sketch.dark"');
  });

  it("draws dark alone as technical.dark", () => {
    const r = withFront(["theme: dark"], "flowchart LR", "  a --> b");
    expect(lines(r)).toContain('theme "technical.dark"');
  });

  it("drops a look without a counterpart", () => {
    const r = withFront(["look: neo", "theme: forest"], "flowchart LR", "  a --> b");
    expect(r.text).not.toContain("theme");
    expect(codes(r).filter((c) => c === "import.unsupported-construct")).toHaveLength(2);
    expect(r.status).toBe("complete");
  });

  it("reports a gantt's look as before", () => {
    const r = withFront(
      ["look: handDrawn"],
      "gantt",
      "  dateFormat YYYY-MM-DD",
      "  a :2026-01-01, 3d",
    );
    expect(r.text).not.toContain("theme");
    expect(codes(r)).toContain("import.unsupported-construct");
  });
});

describe("Mermaid kanban boards", () => {
  it("writes a board of two columns", () => {
    const r = mmd(
      "kanban",
      "  todo[Todo]",
      "    docs[Create Documentation]",
      "  [In progress]",
      "    id6[Create renderer]",
    );
    const l = lines(r);
    expect(l).toContain("preset board");
    expect(l).toContain('group board "" {');
    expect(l).toContain('group todo "Todo" {');
    expect(l).toContain('sticky docs "Create Documentation"');
    expect(l).toContain('group In_progress "In progress" {');
    expect(l).toContain('sticky id6 "Create renderer"');
    expect(l.filter((x) => x === "layout column")).toHaveLength(2);
    expect(r.text).not.toContain("place ");
    expect(r.status).toBe("complete");
  });

  it("names a task from its text", () => {
    const r = mmd("kanban", "  Todo", "    [Create Documentation]");
    expect(lines(r)).toContain("group Todo {");
    expect(lines(r)).toContain('sticky Create_Documentation "Create Documentation"');
  });

  it("keeps a line it cannot read", () => {
    const r = mmd("kanban", "  Todo", "    id3[Unclosed");
    expect(constructs(r, "import.syntax")).toEqual(["kanban.statement"]);
    expect(r.text).toContain("// Not imported: id3[Unclosed");
    expect(r.status).toBe("partial");
  });

  const card =
    "    id3[Update Database Function]@{ ticket: MC-2037, assigned: 'knsv', priority: 'High' }";

  it("keeps a card's details and links its ticket", () => {
    const r = withFront(
      ["kanban:", "  ticketBaseUrl: 'https://yourproject.atlassian.net/browse/#TICKET#'"],
      "kanban",
      "  todo[Todo]",
      card,
    );
    expect(lines(r)).toContain('description "MC-2037 · knsv · High"');
    expect(lines(r)).toContain('url "https://yourproject.atlassian.net/browse/MC-2037"');
    expect(constructs(r, "import.approximated")).toEqual(["kanban.details"]);
  });

  it("drops a base that is not a web address", () => {
    const r = withFront(
      ["kanban:", "  ticketBaseUrl: 'javascript:alert(1)//#TICKET#'"],
      "kanban",
      "  todo[Todo]",
      card,
    );
    expect(lines(r)).toContain(
      'sticky id3 "Update Database Function" { description "MC-2037 · knsv · High" }',
    );
    expect(r.text).not.toContain("url");
    expect(codes(r)).toContain("import.unsupported-construct");
  });

  it("keeps an assignee alone", () => {
    const r = mmd("kanban", "  todo[Todo]", "    a[Task]@{ assigned: 'knsv' }");
    expect(r.text).toContain('description "knsv"');
  });

  it("imports the board of Mermaid's page with its six columns", () => {
    const r = mmd(
      "kanban",
      "  Todo",
      "    [Create Documentation]",
      "    docs[Create Blog about the new diagram]",
      "  [In progress]",
      "    id6[Create renderer so that it works in all cases. We also add some extra text here for testing purposes. And some more just for the extra flare.]",
      "  id9[Ready for deploy]",
      "    id8[Design grammar]@{ assigned: 'knsv' }",
      "  id10[Ready for test]",
      "    id4[Create parsing tests]@{ ticket: MC-2038, assigned: 'K.Sveidqvist', priority: 'High' }",
      "    id66[last item]@{ priority: 'Very Low', assigned: 'knsv' }",
      "  id11[Done]",
      "    id5[define getData]",
      "    id2[Title of diagram is more than 100 chars when user duplicates diagram with 100 char]@{ ticket: MC-2036, priority: 'Very High'}",
      "    id3[Update DB function]@{ ticket: MC-2037, assigned: knsv, priority: 'High' }",
      "  id12[Can't reproduce]",
      "    id3[Weird flickering in Firefox]",
    );
    expect(r.status).toBe("complete");
    const columns = lines(r)
      .filter((l) => l.startsWith("group ") && !l.startsWith("group board"))
      .map((l) => l.split(" ")[1]);
    expect(columns).toEqual(["Todo", "In_progress", "id9", "id10", "id11", "id12"]);
  });
});

describe("Mermaid swimlane diagrams", () => {
  it("draws lanes as groups", () => {
    const r = mmd(
      "swimlane-beta LR",
      "  subgraph sales [Sales team]",
      "    lead[Qualify lead]",
      "    quote[Prepare quote]",
      "  end",
      "  subgraph finance [Finance team]",
      "    review[Review terms]",
      "    approve[Approve quote]",
      "  end",
      "  lead --> quote --> review --> approve",
    );
    const l = lines(r);
    expect(l).toContain("direction LR");
    expect(l).toContain('group sales "Sales team" {');
    expect(l).toContain('node lead "Qualify lead"');
    expect(l).toContain('group finance "Finance team" {');
    expect(l).toEqual(
      expect.arrayContaining(["lead -> quote", "quote -> review", "review -> approve"]),
    );
    expect(codes(r)).toEqual(["import.approximated"]);
    expect(r.status).toBe("complete");
  });

  it("reads top to bottom without a direction", () => {
    expect(lines(mmd("swimlane-beta", "  a --> b"))).toContain("direction TB");
  });

  it("reports a line the flowchart rules cannot read", () => {
    const r = mmd("swimlane-beta", "  lead --=> quote");
    expect(codes(r)).toContain("import.syntax");
    expect(r.status).toBe("partial");
  });
});

describe("Mermaid agentflow diagrams", () => {
  it("nests flows as groups", () => {
    const r = mmd(
      "agentflow TB",
      '  flow team["Content Team"]',
      '    flow writer["Writer"]',
      '      compose["Compose draft"]@{ shape: task }',
      "    end",
      "  end",
    );
    const text = r.text!;
    expect(text).toMatch(
      /group team "Content Team" \{\s+group writer "Writer" \{\s+node compose "Compose draft"/,
    );
    expect(r.status).toBe("complete");
  });

  it("keeps a global node outside the flows", () => {
    const r = mmd(
      "agentflow",
      "  global",
      '    corpus["Shared corpus"]@{ shape: refdoc }',
      "  end",
      '  flow summariser["Summariser"]',
      '    summarise["Summarise"]@{ shape: task }',
      "    summarise -.- corpus",
      "  end",
    );
    expect(r.text).toMatch(/group summariser "Summariser" \{\s+node summarise "Summarise"\s+\}/);
    expect(lines(r)).toContain('node corpus "Shared corpus"');
    expect(lines(r)).toContain("summarise --- corpus");
  });

  it("reads the three edges", () => {
    const r = mmd(
      "agentflow-beta LR",
      "  check -- yes --> ship",
      "  fix --x check",
      "  fix -.- logs",
    );
    const l = lines(r);
    expect(l).toContain('check -> ship: "yes"');
    expect(l).toContain("fix -> check as e1");
    expect(l).toContain("style e1 { arrowhead cross }");
    expect(l).toContain("fix --- logs");
  });

  it("reports a flow that is not closed", () => {
    const r = mmd("agentflow", '  flow writer["Writer"]', "    a --> b");
    expect(codes(r)).toContain("import.syntax");
    expect(r.status).toBe("partial");
  });

  it("maps the shape aliases", () => {
    const r = mmd(
      "agentflow",
      '  brief["Brief"]@{ shape: input }',
      '  draft["Draft copy"]@{ shape: task }',
      '  spellcheck["spell_check"]@{ shape: tool }',
      '  guide["Style guide"]@{ shape: refdoc }',
      '  publish["Publish"]@{ shape: action }',
      '  ok{"OK?"}@{ shape: decision }',
    );
    const l = lines(r);
    expect(l).toContain('node brief "Brief"');
    expect(l).toContain("style brief { shape parallelogram }");
    expect(l).toContain('node draft "Draft copy"');
    expect(r.text).not.toContain("style draft");
    expect(l).toContain("style spellcheck { shape framed }");
    expect(l).toContain("style guide { shape document }");
    expect(l).toContain("style publish { shape hexagon }");
    expect(l).toContain('decision ok "OK?"');
    expect(constructs(r, "import.approximated")).toEqual(["agentflow.shape.refdoc"]);
  });

  it("keeps a description", () => {
    const r = mmd(
      "agentflow",
      '  fetch["fetch"]@{ shape: tool, description: "Reads the forecast" }',
    );
    expect(r.text).toContain('description "Reads the forecast"');
  });

  it("drops the keys it does not draw, once for the element", () => {
    const r = mmd(
      "agentflow",
      '  researcher@{ model: "claude-sonnet-4-20250514", instruction: "Research and cite sources." }',
    );
    expect(r.text).not.toContain("description");
    const dropped = r.findings.filter((f) => f.code === "import.unsupported-construct");
    expect(dropped).toHaveLength(1);
    expect(dropped[0]!.message).toContain("model");
    expect(dropped[0]!.message).toContain("instruction");
    expect(r.status).toBe("complete");
  });

  it("reads metadata over several lines", () => {
    const r = mmd(
      "agentflow",
      "  writer@{",
      "    shape: task,",
      '    description: "Writes the draft"',
      "  }",
    );
    expect(r.text).toContain('description "Writes the draft"');
    expect(codes(r)).not.toContain("import.syntax");
  });

  it("drops connector lines", () => {
    const r = mmd("agentflow", "  a --> b", '  connector mcp["MCP"]');
    expect(constructs(r, "import.unsupported-construct")).toEqual(["agentflow.connector"]);
  });
});

describe("Mermaid use case diagrams", () => {
  it("draws an actor, a use case and a boundary", () => {
    const r = mmd(
      "usecase-beta",
      "  direction LR",
      '  actor Customer("Customer")',
      '  systemBoundary "Order system"',
      '    Checkout("Place order")',
      "  end",
      "  Customer --> Checkout",
    );
    const l = lines(r);
    expect(l).toContain("direction LR");
    expect(l).toContain("node Customer");
    expect(l).toContain("style Customer { shape person }");
    expect(r.text).toMatch(/group Order_system "Order system" \{\s+node Checkout "Place order"/);
    expect(l).toContain("style Checkout { shape ellipse }");
    expect(l).toContain("Customer -> Checkout");
    expect(r.status).toBe("complete");
  });

  it("draws an end that is not declared as a use case", () => {
    const r = mmd("usecase-beta", "  actor User", "  User --> Login");
    expect(lines(r)).toContain("node Login");
    expect(lines(r)).toContain("style Login { shape ellipse }");
  });

  it("joins a note to its element", () => {
    const r = mmd(
      "usecase-beta",
      "  actor User",
      "  User --> Login",
      '  note for Login "Requires a session"',
    );
    expect(lines(r)).toContain('note note1 "Requires a session"');
    expect(lines(r)).toContain("note1 --- Login");
  });

  it("reports a boundary that is not closed", () => {
    const r = mmd("usecase-beta", '  systemBoundary "Orders"', "    Pay");
    expect(codes(r)).toContain("import.syntax");
    expect(r.status).toBe("partial");
  });

  it("keeps a stereotype as the description", () => {
    const r = mmd("usecase-beta", '  Pay("Pay") <<important>>');
    expect(r.text).toContain('description "«important»"');
    expect(constructs(r, "import.approximated")).toEqual(["usecase.stereotype"]);
  });

  it("reads include and generalisation", () => {
    const r = mmd("usecase-beta", "  Checkout ..> : include Payment", "  Admin --|> Person");
    const l = lines(r);
    expect(l).toContain('Checkout --> Payment: "«include»"');
    expect(l).toContain("Admin -> Person as e1");
    expect(l).toContain("style e1 { arrowhead triangleOutline }");
  });

  it("marks the written ends", () => {
    const r = mmd("usecase-beta", "  User --o Start", "  Finish x-- Support", "  Back <-- Front");
    const l = lines(r);
    expect(l).toContain("User -> Start as e1");
    expect(l).toContain("style e1 { arrowhead circle }");
    expect(l).toContain("Finish -- Support as e2");
    expect(l).toContain("style e2 { arrowtail cross }");
    expect(l).toContain("Front -> Back");
  });

  it("refuses a relationship word that is not one", () => {
    const r = mmd("usecase-beta", "  Checkout ..> : merge Payment");
    expect(constructs(r, "import.syntax")).toEqual(["usecase.relationship"]);
    expect(r.text).toContain("// Not imported: Checkout ..> : merge Payment");
    expect(r.status).toBe("partial");
  });

  it("drops an actor's metadata", () => {
    const r = mmd("usecase-beta", '  actor Hollow("Hollow actor")@{ type: hollow }');
    expect(lines(r)).toContain('node Hollow "Hollow actor"');
    expect(lines(r)).toContain("style Hollow { shape person }");
    expect(constructs(r, "import.unsupported-construct")).toEqual(["usecase.actor.meta"]);
  });

  it("labels, names, classes, styles and animates relations as flowcharts do", () => {
    const r = mmd(
      "usecase-beta",
      "  actor User",
      "  User e1@--> Login : signs in",
      "  e1@{ animate: true }",
      "  classDef hot fill:#f96",
      "  class Login hot",
      "  style User stroke:#333",
    );
    const l = lines(r);
    expect(l).toContain('User -> Login: "signs in" as e1');
    expect(r.text).toMatch(/animate e1 \{/);
    expect(r.text).toContain("class hot");
    expect(l).toContain("node Login { class hot }");
    expect(l).toContain('style User { shape person; stroke "#333" }');
    expect(r.text).toContain('stroke "#333"');
    expect(r.text).not.toContain("node e1");
  });

  it("drops a JSON table", () => {
    const r = mmd("usecase-beta", "  actor User", "  table {", '    "a": 1', "  }");
    expect(constructs(r, "import.unsupported-construct")).toContain("usecase.table");
  });
});

describe("one use case diagram in two languages", () => {
  it("declares the same elements and relations from Mermaid and from PlantUML", async () => {
    const { readFileSync } = await import("node:fs");
    const read = (path: string) =>
      readFileSync(new URL(`../../../corpus/import/${path}`, import.meta.url), "utf8");
    const body = (text: string) =>
      text
        .split("\n")
        .filter(
          (l) => !l.startsWith("//") && !l.startsWith("diagram ") && !l.includes("// Imported"),
        )
        // PlantUML keeps the note's line break; Mermaid's note is one line.
        .map((l) => l.replace(/note note1 ".*"/, "note note1"));
    const mermaid = importText(read("mermaid/usecase-shop.mmd"), { fileName: "shop.mmd" });
    const plantuml = importText(read("plantuml/usecase.puml"), { fileName: "shop.puml" });
    expect(mermaid.status).toBe("complete");
    expect(body(mermaid.text!)).toEqual(body(plantuml.text!));
  });
});
