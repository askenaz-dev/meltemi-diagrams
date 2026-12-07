import { DIAGRAM_STARTERS } from "@meltemi/diagrams-edit";
import type { HostMessage } from "@meltemi/diagrams-editor";
import { describe, expect, it } from "vitest";
import { DOCS_GUIDES, agentSetupHref, docsUrl } from "../src/docs.js";
import { en } from "../src/messages/en.js";
import { newStudio } from "./support/cloud.js";

/**
 * The canvas while no `.meltemi` source is open (`empty-project-and-docs`): it offers the kinds of
 * diagram, New diagram writes and opens a new source, and nothing it asks is dropped unanswered.
 * And the page's way to the documentation.
 */

const MANIFEST = '{ "name": "x" }\n';
const DIAGRAM = 'diagram x: flow {\n  title "x"\n  a["A"]\n}\n';

const create = (type: string, revision = 0) => ({
  type: "action",
  revision,
  action: { kind: "createDiagram", type },
});

/** A studio with these files, and what its listeners heard since it opened `open`. */
function watched(files: [string, string][], open?: string) {
  const studio = newStudio();
  const canvas: HostMessage[] = [];
  const status: string[] = [];
  const changed: string[] = [];
  studio.listen({
    canvas: (messages) => canvas.push(...messages),
    status: (message) => status.push(message),
    changed: (path) => changed.push(path),
  });
  studio.load(files, open);
  studio.analyzeNow();
  return { studio, canvas, status, changed };
}

const emptyOf = (messages: readonly HostMessage[]) =>
  messages.find((m): m is Extract<HostMessage, { type: "empty" }> => m.type === "empty");

describe("the canvas with no source open", () => {
  it.each([
    ["a project with no files", [], undefined],
    ["project.json", [["project.json", MANIFEST]], "project.json"],
    ["a file that is not a source", [["notes.md", "hello"]], "notes.md"],
  ] as [string, [string, string][], string | undefined][])(
    "offers every kind of diagram under its message: %s",
    (_what, files, open) => {
      const { canvas } = watched(files, open);
      expect(emptyOf(canvas)?.creatable).toEqual([...DIAGRAM_STARTERS]);
    },
  );

  it("New diagram writes a source of its kind at the project's root, opens it and keeps it", () => {
    const { studio, canvas, status, changed } = watched(
      [["project.json", MANIFEST]],
      "project.json",
    );
    canvas.length = 0;
    studio.receive(create("sequence", 1));
    expect(studio.open).toBe("sequence.meltemi");
    const text = studio.host.text("sequence.meltemi") ?? "";
    expect(text).toContain("diagram sequence: sequence {");
    expect(text).toContain(`title "${en.explorer.actions.kinds.sequence}"`);
    expect(studio.nothingToDraw).toBe(false);
    expect(status).toContain(en.explorer.actions.created("sequence.meltemi"));
    // The page keeps the project when a file's content changes.
    expect(changed).toContain("sequence.meltemi");
    expect(canvas.some((m) => m.type === "rejected")).toBe(false);
  });

  it("in a project with no files, the new source is its first file", () => {
    const { studio } = watched([]);
    studio.receive(create("flow"));
    expect(studio.host.paths()).toEqual(["flow.meltemi"]);
    expect(studio.open).toBe("flow.meltemi");
  });

  it("names a new source apart from the files and folders of the project", () => {
    const { studio } = watched(
      [
        ["project.json", MANIFEST],
        ["flow.meltemi", DIAGRAM],
        ["flow-2.meltemi/notes.md", "a folder named like a source"],
      ],
      "project.json",
    );
    studio.receive(create("flow", 1));
    expect(studio.open).toBe("flow-3.meltemi");
    expect(studio.host.text("flow-3.meltemi")).toContain("diagram flow_3: flow {");
    // The file that was there is untouched.
    expect(studio.host.text("flow.meltemi")).toBe(DIAGRAM);
  });

  it("refuses any other edit with its reason, instead of leaving the canvas waiting", () => {
    const { studio, canvas } = watched([["project.json", MANIFEST]], "project.json");
    canvas.length = 0;
    studio.receive({ type: "action", revision: 1, action: { kind: "createStory" } });
    expect(canvas).toEqual([
      { type: "rejected", code: "edit.unsafe-target", reason: en.studio.needsSource },
    ]);
    expect(studio.host.paths()).toEqual(["project.json"]);
  });

  it("an unknown kind of diagram is refused, and writes nothing", () => {
    const { studio, canvas } = watched([["project.json", MANIFEST]], "project.json");
    canvas.length = 0;
    studio.receive(create("mindmap", 1));
    expect(studio.host.paths()).toEqual(["project.json"]);
    expect(studio.open).toBe("project.json");
  });

  it("in view mode offers nothing and writes nothing", () => {
    const { studio, canvas } = watched(
      [
        ["project.json", MANIFEST],
        ["notes.md", "hello"],
      ],
      "project.json",
    );
    studio.setReadOnly(true);
    canvas.length = 0;
    studio.select("notes.md");
    expect(emptyOf(canvas)?.creatable).toEqual([]);
    studio.receive(create("flow", 1));
    expect(studio.host.paths()).toEqual(["notes.md", "project.json"]);
    expect(studio.open).toBe("notes.md");
  });

  it("a source keeps its own canvas: New diagram adds to the open file", () => {
    const { studio } = watched([["a.meltemi", DIAGRAM]], "a.meltemi");
    studio.receive(create("flow", 1));
    expect(studio.host.paths()).toEqual(["a.meltemi"]);
    expect(studio.open).toBe("a.meltemi");
  });
});

describe("the way to the documentation", () => {
  it("opens each guide in the interface's language", () => {
    expect(DOCS_GUIDES.map((guide) => docsUrl(guide, "en"))).toEqual([
      "https://docs.meltemi.dev/diagrams/",
      "https://docs.meltemi.dev/diagrams/getting-started/",
      "https://docs.meltemi.dev/diagrams/editor/#installing",
      "https://docs.meltemi.dev/diagrams/agents/",
      "https://docs.meltemi.dev/diagrams/cli/",
    ]);
    expect(DOCS_GUIDES.map((guide) => docsUrl(guide, "es"))).toEqual([
      "https://docs.meltemi.dev/es/diagrams/",
      "https://docs.meltemi.dev/es/diagrams/getting-started/",
      "https://docs.meltemi.dev/es/diagrams/editor/#instalación",
      "https://docs.meltemi.dev/es/diagrams/agents/",
      "https://docs.meltemi.dev/es/diagrams/cli/",
    ]);
  });

  it("sets an agent up with the hosted page, or the local workspace's own prompt", () => {
    expect(agentSetupHref(false, en.about.agentsPage)).toBe("agent-setup/");
    expect(agentSetupHref(true, en.about.agentsPage)).toBe("/agent-setup/local/prompt.md");
  });
});
