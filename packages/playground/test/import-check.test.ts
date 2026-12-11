import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LatestRun,
  PRECHECK_DELAY,
  counts,
  describe as describeResult,
  isMermaidLiveLink,
  lineSpan,
  listedFindings,
  mermaidLiveCode,
  newFilePath,
  precheck,
  proposedName,
  reason,
} from "../src/import-check.js";
import { en } from "../src/messages/en.js";
import { es } from "../src/messages/es.js";

const SEQUENCE = [
  "sequenceDiagram",
  "    autonumber",
  "    Alice->>+John: Hello John, how are you?",
  "    Alice->>+John: John, can you hear me?",
  "    John-->>-Alice: Hi Alice, I can hear you!",
  "    John-->>-Alice: I feel great!",
  "",
].join("\n");

describe("the precheck", () => {
  it("finds a sequence diagram that imports completely, with the CLI's counts", () => {
    const found = precheck(SEQUENCE);
    expect(found.state).toBe("complete");
    const result = found.result!;
    expect(describeResult(result)).toEqual({ format: "Mermaid", kinds: "sequenceDiagram" });
    // `meltemi-diagrams import --check` prints `9 mapped, 0 approximated, 0 dropped`.
    expect(counts(result)).toEqual({ mapped: 9, approximated: 0, dropped: 0 });
    expect(en.import.complete("Mermaid", "sequenceDiagram")).toBe(
      "Mermaid · sequenceDiagram · imports completely",
    );
    expect(en.import.counts(9, 0, 0)).toBe("9 mapped");
    expect(es.import.complete("Mermaid", "sequenceDiagram")).toBe(
      "Mermaid · sequenceDiagram · se importa completo",
    );
    expect(es.import.counts(9, 0, 0)).toBe("9 convertidos");
  });

  it("names the line of a partial source", () => {
    const found = precheck(
      "sequenceDiagram\n    Alice->>John: Hello\n    Alice ~~~ John: what\n    John-->>Alice: Fine\n",
    );
    expect(found.state).toBe("partial");
    expect(counts(found.result!)).toEqual({ mapped: 2, approximated: 0, dropped: 1 });
    expect(en.import.counts(2, 0, 1)).toBe("2 mapped, 1 dropped");
    const [first, ...rest] = listedFindings(found.result!);
    expect(rest).toEqual([]);
    expect(en.import.line(first!.range.start.line, first!.message)).toBe(
      "Line 3: Cannot read `Alice ~~~ John: what`.",
    );
  });

  it("gives the importer's reason and hint for a kind that is not imported", () => {
    const found = precheck("classDiagram\n    class Animal\n");
    expect(found.state).toBe("failed");
    const why = reason(found.result!);
    expect(why.message).toBe("Mermaid `classDiagram` diagrams are not imported.");
    expect(why.hints.join(" ")).toMatch(/^Supported: flowchart, graph, sequenceDiagram/);
  });

  it("gives the unknown format's message for prose", () => {
    const found = precheck("hello there\nthis is prose\n");
    expect(found.state).toBe("failed");
    expect(found.result!.findings[0]!.code).toBe("import.unknown-format");
    expect(reason(found.result!).message).not.toBe("");
  });

  it("waits while there is no source", () => {
    expect(precheck("")).toEqual({ state: "waiting" });
    expect(precheck("  \n ")).toEqual({ state: "waiting" });
    expect(en.import.waiting).toBe("Paste a source, drop a file or choose one.");
  });

  it("reads Spanish findings when the interface is Spanish", async () => {
    const { setLocale } = await import("@meltemi/diagrams-i18n");
    setLocale("es");
    try {
      const found = precheck("classDiagram\n    class Animal\n");
      expect(reason(found.result!).message).toMatch(/classDiagram/);
      expect(reason(found.result!).message).not.toBe(
        "Mermaid `classDiagram` diagrams are not imported.",
      );
    } finally {
      setLocale("en");
    }
  });
});

describe("the name and the path of the new file", () => {
  it("proposes imported-<kind>, the title, the file, or imported", () => {
    expect(proposedName(precheck(SEQUENCE))).toBe("imported-sequence");
    expect(
      proposedName(precheck("sequenceDiagram\n    title: Checkout flow\n    A->>B: x\n")),
    ).toBe("checkout-flow");
    expect(proposedName(precheck(SEQUENCE, "payments.mmd"), "payments.mmd")).toBe("payments");
    expect(proposedName(precheck("classDiagram\n  class A\n"))).toBe("imported");
    expect(proposedName(precheck(""))).toBe("imported");
  });

  it("writes in diagrams/, with -2 and -3 while the project has the path", () => {
    const none = () => false;
    expect(newFilePath("imported-sequence", "x", none)).toBe("diagrams/imported-sequence.meltemi");
    const taken = new Set(["diagrams/imported-sequence.meltemi"]);
    expect(newFilePath("imported-sequence", "x", (p) => taken.has(p))).toBe(
      "diagrams/imported-sequence-2.meltemi",
    );
    taken.add("diagrams/imported-sequence-2.meltemi");
    expect(newFilePath("imported-sequence", "x", (p) => taken.has(p))).toBe(
      "diagrams/imported-sequence-3.meltemi",
    );
  });

  it("uses the proposed name when the field holds nothing a path keeps", () => {
    expect(newFilePath("", "imported-sequence", () => false)).toBe(
      "diagrams/imported-sequence.meltemi",
    );
    expect(newFilePath("///", "imported-sequence", () => false)).toBe(
      "diagrams/imported-sequence.meltemi",
    );
    expect(newFilePath("billing.meltemi", "x", () => false)).toBe("diagrams/billing.meltemi");
  });

  it("finds the span of a line to select", () => {
    const text = "one\ntwo\nthree";
    expect(lineSpan(text, 1)).toEqual({ start: 0, end: 3 });
    expect(lineSpan(text, 3)).toEqual({ start: 8, end: 13 });
    expect(lineSpan(text, 9)).toEqual({ start: 13, end: 13 });
  });
});

describe("mermaid.live links", () => {
  const FLOW = "flowchart LR\n  shop[Shop] --> orders[(Orders)]";
  const base64url = (bytes: Uint8Array) =>
    Buffer.from(bytes)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  const state = (code: unknown) => JSON.stringify({ code, mermaid: '{"theme":"default"}' });
  const pako = (json: string) =>
    `https://mermaid.live/edit#pako:${base64url(deflateSync(Buffer.from(json), { level: 9 }))}`;

  it("reads the code of a pako link", async () => {
    const link = pako(state(FLOW));
    expect(isMermaidLiveLink(link)).toBe(true);
    expect(await mermaidLiveCode(link)).toBe(FLOW);
  });

  it("reads the code of a base64 link", async () => {
    const link = `https://mermaid.live/view#base64:${base64url(Buffer.from(state(FLOW)))}`;
    expect(await mermaidLiveCode(link)).toBe(FLOW);
  });

  it("reads nothing from cut, non-JSON or oversized data", async () => {
    const link = pako(state(FLOW));
    expect(await mermaidLiveCode(link.slice(0, -12))).toBeUndefined();
    expect(await mermaidLiveCode(pako("not json"))).toBeUndefined();
    expect(await mermaidLiveCode(pako(state(42)))).toBeUndefined();
    expect(await mermaidLiveCode(pako(state("x".repeat(2000))), 1000)).toBeUndefined();
  });

  it("is only a single mermaid.live address", () => {
    expect(isMermaidLiveLink("see https://mermaid.live/edit#pako:abc")).toBe(false);
    expect(isMermaidLiveLink("https://example.com/edit#pako:abc")).toBe(false);
    expect(isMermaidLiveLink("flowchart LR")).toBe(false);
  });
});

describe("the precheck keeps pace", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("runs 250 ms after the last key, once", () => {
    const runs: number[] = [];
    const runner = new LatestRun(PRECHECK_DELAY);
    for (let i = 0; i < 5; i++) {
      runner.schedule(() => void runs.push(i));
      vi.advanceTimersByTime(100);
    }
    expect(runs).toEqual([]);
    vi.advanceTimersByTime(PRECHECK_DELAY);
    expect(runs).toEqual([4]);
  });

  it("runs at once when asked", () => {
    const runs: string[] = [];
    const runner = new LatestRun(PRECHECK_DELAY);
    runner.schedule(() => void runs.push("typed"));
    runner.schedule(() => void runs.push("pasted"), true);
    vi.advanceTimersByTime(1000);
    expect(runs).toEqual(["pasted"]);
  });

  it("tells an older run that a newer one began", async () => {
    const runner = new LatestRun(PRECHECK_DELAY);
    let older: (() => boolean) | undefined;
    runner.schedule((current) => void (older = current), true);
    expect(older!()).toBe(true);
    runner.schedule(() => undefined, true);
    expect(older!()).toBe(false);
    runner.cancel();
  });
});

describe("state colours", () => {
  /** The value of a custom property in a block of the stylesheet. */
  const css = readFileSync(new URL("../playground.css", import.meta.url), "utf8");
  const block = (start: string) => {
    const from = css.indexOf(start);
    return css.slice(from, css.indexOf("\n}", from));
  };
  const value = (text: string, name: string) =>
    new RegExp(`--pg-${name}:\\s*(#[0-9a-f]{6})`, "i").exec(text)![1]!;
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };

  it.each([":root {", ':root[data-theme="dark"] {'])(
    "reads at 4.5:1 or more on the page and the region in %s",
    (start) => {
      const theme = block(start);
      for (const state of ["success", "warning", "error"]) {
        for (const ground of ["bg", "surface"]) {
          const ratio = contrast(value(theme, state), value(theme, ground));
          expect(ratio, `${state} on ${ground}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );
});
