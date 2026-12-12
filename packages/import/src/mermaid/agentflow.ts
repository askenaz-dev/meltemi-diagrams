// Mermaid `agentflow` (`mermaid-import`, "Mermaid agentflow diagrams" and "Agentflow shapes and
// metadata"): read by the flowchart rules, with its blocks, shape aliases and metadata keys.

import type { Span } from "@meltemi/diagrams-language";
import { messages } from "../messages/index.js";
import { cleanLabel, type Statement } from "./common.js";
import { FlowchartReader, readFields, type FlowchartVertex } from "./flowchart.js";
import { NAMED_SHAPES } from "./shapes.js";

/** The agentflow shape aliases and the flowchart shape each is drawn with. */
const AGENT_SHAPES: Readonly<Record<string, string>> = {
  task: "rect",
  decision: "rhombus",
  tool: "subroutine",
  input: "lean_right",
  action: "hexagon",
  refdoc: "document",
};

/** The `@{ … }` keys a node keeps; the others are described in the source and not drawn. */
const KEPT = new Set(["shape", "label", "description"]);

/**
 * Builds the flow diagram of a Mermaid `agentflow`: `flow id["Title"] … end` blocks are groups,
 * nodes of a `global … end` block stay at the top level, `connector` lines are not drawn.
 */
export class AgentflowReader extends FlowchartReader {
  /** The blocks open: `flow` blocks are groups, `global` declares top-level nodes. */
  private readonly blocks: ("flow" | "global")[] = [];

  override statement(st: Statement): void {
    const t = st.text;
    if (/^global\s*$/.test(t)) {
      this.blocks.push("global");
      this.reporter.mapped("agentflow.global");
      return;
    }
    const flow = /^flow\s+(.+)$/.exec(t);
    if (flow) {
      this.blocks.push("flow");
      // A flow is a subgraph: `flow id["Title"]` reads as `subgraph id ["Title"]`.
      const head = flow[1]!.replace(/^([^\s[]+)\s*\[/, "$1 [");
      super.statement({ ...st, text: `subgraph ${head}` });
      this.reporter.mapped("agentflow.flow");
      return;
    }
    if (/^end\s*$/.test(t)) {
      const block = this.blocks.pop();
      if (block === "global") return;
      super.statement(st);
      return;
    }
    if (/^connector\b/.test(t)) {
      this.reporter.dropped("agentflow.connector", st.span, messages().agentflow.connector);
      return;
    }
    super.statement(st);
  }

  /** Nodes mentioned in a `global` block are declared at the top level. */
  protected override mentioned(source: string): void {
    if (this.blocks.includes("global")) this.pinned.add(source);
  }

  protected override nodeMeta(vertex: FlowchartVertex, body: string, span: Span): void {
    const fields = readFields(body);
    const shapeName = fields.get("shape");
    if (shapeName !== undefined) {
      const alias = AGENT_SHAPES[shapeName];
      const shape = alias ?? NAMED_SHAPES[shapeName];
      if (shapeName === "refdoc") {
        this.reporter.approximated("agentflow.shape.refdoc", span, messages().agentflow.refdoc);
      } else if (alias) this.reporter.mapped(`agentflow.shape.${shapeName}`);
      // A name of neither table is reported by the flowchart rules.
      vertex.shape = shape ?? vertex.shape;
      if (shape === undefined) super.nodeMeta(vertex, `shape: ${shapeName}`, span);
    } else vertex.shape ??= "rect";
    vertex.shapeSpan = span;
    const label = fields.get("label");
    if (label !== undefined) vertex.label = cleanLabel(`"${label}"`, this.reporter, span);
    const description = fields.get("description");
    if (description !== undefined) {
      vertex.description = description;
      this.reporter.mapped("agentflow.description");
    }
    this.nodeIcon(vertex, fields, span);
    const dropped = [...fields.keys()].filter(
      (key) => !KEPT.has(key) && key !== "icon" && key !== "form" && key !== "pos" && key !== "h",
    );
    if (dropped.length > 0) {
      this.reporter.dropped(
        "agentflow.meta",
        span,
        messages().agentflow.keys(dropped.map((k) => `\`${k}\``).join(", ")),
      );
    }
  }
}
