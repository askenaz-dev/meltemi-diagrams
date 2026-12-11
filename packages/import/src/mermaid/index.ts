import type { Span } from "@meltemi/diagrams-language";
import type { FlowDiagram } from "@meltemi/diagrams-model";
import { readC4, type C4Level, type C4Statement } from "../c4.js";
import { MERMAID_SUPPORTED, MERMAID_UNSUPPORTED } from "../detect.js";
import type { FrontContext, FrontOutcome } from "../front.js";
import { messages } from "../messages/index.js";
import type { Reporter, SourceLine } from "../report.js";
import type { Sheet } from "../writer.js";
import { AgentflowReader } from "./agentflow.js";
import { ArchitectureReader } from "./architecture.js";
import { BlockReader } from "./block.js";
import { splitStatements, yamlScalar, type Statement } from "./common.js";
import { FlowchartReader } from "./flowchart.js";
import { GanttReader, ganttConfigValue, ganttStatements, type GanttFront } from "./gantt.js";
import { KanbanReader } from "./kanban.js";
import { SequenceReader } from "./sequence.js";
import { UseCaseReader } from "./usecase.js";

const C4_LEVELS: Readonly<Record<string, C4Level>> = {
  C4Context: "context",
  C4Container: "container",
  C4Component: "component",
  C4Dynamic: "container",
};

/** What the front matter says that the importer reads. */
interface FrontMatter {
  title: string | undefined;
  /** The settings of a gantt chart: `displayMode`, and `config.gantt`. */
  gantt: { displayMode?: string; topAxis?: boolean };
  /** `config.look: handDrawn`, kept for a built-in sketch theme. */
  handDrawn?: boolean;
  /** `config.theme: dark`, kept for a built-in dark theme. */
  dark?: boolean;
  /** `config.flowchart.stepDuration`, in seconds. */
  stepDuration?: number;
  /** `config.kanban.ticketBaseUrl`, a web address with `#TICKET#`. */
  ticketBaseUrl?: string;
}

/** The type a diagram keyword is read as, when it is one the importer reads. */
const typeOf = (keyword: string): string | undefined => MERMAID_SUPPORTED[keyword];

/** The built-in theme a source's look and theme ask for, if any. */
function themeOf(front: Pick<FrontMatter, "handDrawn" | "dark">): string | undefined {
  if (front.handDrawn && front.dark) return "sketch.dark";
  if (front.handDrawn) return "sketch.light";
  if (front.dark) return "technical.dark";
  return undefined;
}

/** The first word of a diagram's lines, after comments. */
function keywordOf(lines: readonly SourceLine[]): string {
  const line = lines.find((l) => {
    const t = l.text.trim();
    return t !== "" && !t.startsWith("%%");
  });
  return line ? (/^[A-Za-z][A-Za-z0-9-]*/.exec(line.text.trim())?.[0] ?? "") : "";
}

/** The sections of `config` a type reads, besides `look` and `theme`. */
const CONFIG_SECTIONS: Readonly<Record<string, string>> = {
  gantt: "gantt",
  flowchart: "flowchart",
  swimlane: "flowchart",
  agentflow: "flowchart",
  kanban: "kanban",
};

/**
 * Reads the `config:` block of the front matter from the line after it. What the importer has a
 * counterpart for is kept: a gantt chart's `config.gantt` settings; elsewhere `look`, `theme`,
 * `flowchart.stepDuration` and `kanban.ticketBaseUrl`, by the diagram's type. Every other option is
 * reported, a section the type does not read once. Returns the index of the first line after it.
 */
function readConfig(
  r: Reporter,
  lines: readonly SourceLine[],
  from: number,
  into: FrontMatter,
  type: string | undefined,
): number {
  const stack: { indent: number; key: string }[] = [];
  /** The indentation of a section that is reported as a whole, whose lines are skipped. */
  let skipping: number | null = null;
  const section = type === undefined ? undefined : CONFIG_SECTIONS[type];
  // Gantt charts and C4 views keep their own reading of `config`; the others take a theme.
  const themed = type !== undefined && type !== "gantt" && type !== "c4";
  let k = from;
  for (; k < lines.length; k++) {
    const line = lines[k]!;
    const text = line.text;
    if (text.trim() === "" || text.trim().startsWith("#")) continue;
    // A key at the margin ends the block.
    if (!/^\s/.test(text)) break;
    const indent = text.length - text.trimStart().length;
    if (skipping !== null && indent > skipping) continue;
    skipping = null;
    const m = /^\s*([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(text);
    if (!m) {
      r.dropped("mermaid.config", line.span, messages().mermaid.config);
      continue;
    }
    while (stack.length > 0 && stack[stack.length - 1]!.indent >= indent) stack.pop();
    const path = [...stack.map((s) => s.key), m[1]!].join(".");
    const value = yamlScalar(m[2]!.replace(/\s+#.*$/, ""));
    if (value === "") {
      stack.push({ indent, key: m[1]! });
      if (stack.length === 1 && m[1] !== section) {
        r.dropped("mermaid.config", line.span, messages().mermaid.configKey(path));
        skipping = indent;
      }
      continue;
    }
    if (type === "gantt") {
      const setting = ganttConfigValue(path, value);
      if (setting) {
        Object.assign(into.gantt, setting);
        r.mapped(path === "gantt.topAxis" ? "gantt.topAxis" : "gantt.displayMode");
        continue;
      }
    } else if (themed && path === "look" && value === "handDrawn") {
      into.handDrawn = true;
      r.mapped("mermaid.config.look");
      continue;
    } else if (themed && path === "theme" && value === "dark") {
      into.dark = true;
      r.mapped("mermaid.config.theme");
      continue;
    } else if (section === "flowchart" && path === "flowchart.stepDuration") {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0.1 && seconds <= 60) {
        into.stepDuration = seconds;
        r.mapped("flowchart.stepDuration");
        continue;
      }
    } else if (section === "kanban" && path === "kanban.ticketBaseUrl") {
      if (/^https?:\/\//i.test(value)) {
        into.ticketBaseUrl = value;
        r.mapped("kanban.ticketBaseUrl");
        continue;
      }
    }
    r.dropped("mermaid.config", line.span, messages().mermaid.configKey(path));
  }
  return k;
}

/** Reads the lines between the `---` of the front matter, for a diagram of `type`. */
function readFrontMatter(
  r: Reporter,
  lines: readonly SourceLine[],
  type: string | undefined,
): FrontMatter {
  const out: FrontMatter = { title: undefined, gantt: {} };
  let inConfig = false;
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k]!;
    const top = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(line.text);
    if (top && !/^\s/.test(line.text)) {
      inConfig = top[1] === "config";
      if (top[1] === "title") {
        out.title = yamlScalar(top[2]!);
        r.mapped("mermaid.frontmatter.title");
      } else if (top[1] === "config") {
        if (top[2]!.trim() === "") k = readConfig(r, lines, k + 1, out, type) - 1;
        else r.dropped("mermaid.config", line.span, messages().mermaid.config);
      } else if (type === "gantt" && top[1] === "displayMode") {
        out.gantt.displayMode = yamlScalar(top[2]!);
        r.mapped("gantt.displayMode");
      } else {
        r.dropped("mermaid.frontmatter", line.span, messages().mermaid.frontMatterField(top[1]!));
      }
    } else if (!inConfig && line.text.trim() !== "") {
      r.dropped("mermaid.frontmatter", line.span, messages().mermaid.frontMatterLine);
    }
  }
  return out;
}

/**
 * Imports one Mermaid diagram from its lines. `key` names the diagram for the reporter until its
 * id is known.
 */
export function importMermaid(
  ctx: FrontContext,
  lines: readonly SourceLine[],
  key: string,
): FrontOutcome {
  const r = ctx.reporter;
  r.begin(key);
  const whole: Span = {
    start: lines[0]?.span.start ?? 0,
    end: lines[lines.length - 1]?.span.end ?? 0,
  };
  // Front matter.
  let i = 0;
  while (i < lines.length && lines[i]!.text.trim() === "") i++;
  let title: string | undefined;
  let gantt: GanttFront = {};
  let front: FrontMatter = { title: undefined, gantt: {} };
  if (lines[i]?.text.trim() === "---") {
    const open = lines[i]!;
    let j = i + 1;
    while (j < lines.length && lines[j]!.text.trim() !== "---") j++;
    if (j >= lines.length) {
      readFrontMatter(r, lines.slice(i + 1), undefined);
      r.syntax("mermaid.frontmatter", open.span, messages().mermaid.frontMatterNotClosed);
      return { failed: true, key };
    }
    front = readFrontMatter(r, lines.slice(i + 1, j), typeOf(keywordOf(lines.slice(j + 1))));
    title = front.title;
    gantt = front.gantt;
    i = j + 1;
  }
  const body = lines.slice(i);
  for (const line of body) {
    if (/^\s*%%\{/.test(line.text)) {
      r.dropped("mermaid.init", line.span, messages().mermaid.init);
    }
  }
  const keywordIndex = body.findIndex((l) => {
    const t = l.text.trim();
    return t !== "" && !t.startsWith("%%");
  });
  if (keywordIndex < 0) {
    r.add({
      code: "import.unsupported-diagram",
      severity: "error",
      message: messages().mermaid.noDiagram,
      span: whole,
      construct: "mermaid.diagram",
      status: "dropped",
      essential: true,
    });
    return { failed: true, key };
  }
  const headerLine = body[keywordIndex]!;
  const keyword = /^[A-Za-z][A-Za-z0-9-]*/.exec(headerLine.text.trim())?.[0] ?? "";
  const type = MERMAID_SUPPORTED[keyword];
  if (!type) {
    const known = MERMAID_UNSUPPORTED.includes(keyword);
    r.add({
      code: "import.unsupported-diagram",
      severity: "error",
      message: known
        ? messages().mermaid.unsupported(keyword)
        : messages().mermaid.notADiagramType(keyword || headerLine.text.trim()),
      span: headerLine.span,
      construct: `mermaid.${keyword || "unknown"}`,
      status: "dropped",
      essential: true,
      hints: [messages().mermaid.supportedHint],
    });
    return { failed: true, key };
  }
  const header: Statement = {
    text: headerLine.text.trim(),
    span: headerLine.span,
    offset: headerLine.start + (headerLine.text.length - headerLine.text.trimStart().length),
    comments: [],
  };
  const comments = commentsBefore(body.slice(0, keywordIndex));
  const rest = body.slice(keywordIndex + 1);
  let sheet: Sheet;
  let verify: ((diagram: FlowDiagram) => void) | undefined;
  let repair: ((diagram: FlowDiagram) => boolean) | undefined;
  let name = "";
  switch (type) {
    case "flowchart":
    case "swimlane": {
      const reader = new FlowchartReader(ctx, key, {
        ...(type === "swimlane" ? { swimlane: true } : {}),
        ...(front.stepDuration !== undefined ? { stepDuration: front.stepDuration } : {}),
      });
      reader.header(header);
      const { statements, trailing } = splitStatements(rest);
      for (const st of statements) reader.statement(st);
      sheet = reader.finish();
      sheet.trailing.push(...trailing);
      break;
    }
    case "agentflow": {
      const reader = new AgentflowReader(ctx, key, {
        ...(front.stepDuration !== undefined ? { stepDuration: front.stepDuration } : {}),
      });
      reader.header(header);
      const { statements, trailing } = splitStatements(rest);
      for (const st of statements) reader.statement(st);
      sheet = reader.finish();
      sheet.trailing.push(...trailing);
      break;
    }
    case "kanban": {
      const reader = new KanbanReader(ctx, key, {
        ...(front.ticketBaseUrl !== undefined ? { ticketBaseUrl: front.ticketBaseUrl } : {}),
      });
      for (const line of rest) reader.line(line);
      sheet = reader.finish();
      break;
    }
    case "usecase": {
      const reader = new UseCaseReader(ctx, key);
      const { statements, trailing } = splitStatements(rest);
      for (const st of statements) reader.statement(st);
      sheet = reader.finish();
      sheet.trailing.push(...trailing);
      break;
    }
    case "sequence": {
      const reader = new SequenceReader(ctx, key);
      const { statements, trailing } = splitStatements(rest);
      for (const st of statements) reader.statement(st);
      sheet = reader.finish();
      sheet.trailing.push(...trailing);
      break;
    }
    case "architecture": {
      const reader = new ArchitectureReader(ctx, key);
      const { statements, trailing } = splitStatements(rest, { braces: false });
      for (const st of statements) reader.statement(st);
      sheet = reader.finish();
      sheet.trailing.push(...trailing);
      break;
    }
    case "block": {
      const reader = new BlockReader(ctx, key);
      const { statements, trailing } = splitStatements(rest, { braces: false });
      for (const st of statements) reader.statement(st);
      sheet = reader.finish();
      sheet.trailing.push(...trailing);
      break;
    }
    case "gantt": {
      const reader = new GanttReader(ctx, key, {
        ...(title !== undefined ? { title } : {}),
        ...gantt,
      });
      reader.header(header);
      const { statements, trailing } = ganttStatements(rest);
      for (const st of statements) reader.statement(st);
      sheet = reader.finish();
      sheet.trailing.push(...trailing);
      verify = (diagram) => reader.verify(diagram);
      repair = (diagram) => reader.repair(diagram);
      name = reader.name;
      break;
    }
    default: {
      const { statements, trailing } = splitStatements(rest, { braces: false, semicolons: false });
      const c4: C4Statement[] = [];
      for (const st of statements) {
        if (/^title\s/.test(st.text)) {
          title = st.text.replace(/^title\s+/, "").trim();
          r.mapped("mermaid.c4.title");
        } else if (/^accTitle\s*:/.test(st.text)) {
          title ??= st.text.replace(/^accTitle\s*:/, "").trim();
          r.mapped("mermaid.accTitle");
        } else if (/^accDescr\b/.test(st.text)) {
          r.dropped("mermaid.accDescr", st.span, messages().mermaid.c4Description);
        } else c4.push(st);
      }
      sheet = readC4(ctx, c4, {
        level: C4_LEVELS[keyword] ?? null,
        dynamic: keyword === "C4Dynamic",
        ...(title !== undefined ? { title } : {}),
        span: header.span,
        construct: "mermaid.c4",
      });
      sheet.trailing.push(...trailing);
      title = undefined;
    }
  }
  if (title !== undefined && sheet.type !== "c4") sheet.title ??= title;
  const theme = themeOf(front);
  if (
    theme !== undefined &&
    (sheet.type === "flow" || sheet.type === "free" || sheet.type === "sequence")
  ) {
    sheet.theme = theme;
  }
  sheet.comments.unshift(...comments);
  return {
    sheet,
    format: "mermaid",
    kind: keyword,
    span: whole,
    key,
    ...(name !== "" ? { name } : {}),
    ...(repair ? { repair } : {}),
    ...(verify ? { verify } : {}),
  };
}

function commentsBefore(lines: readonly SourceLine[]): string[] {
  return lines
    .map((l) => l.text.trim())
    .filter((t) => t.startsWith("%%") && !t.startsWith("%%{"))
    .map((t) => t.slice(2).trim());
}
