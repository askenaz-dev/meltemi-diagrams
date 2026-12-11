// Mermaid `kanban` (`mermaid-import`, "Mermaid kanban boards" and "Kanban card details"): a board
// of column lists holding stickies, as free compositions write a kanban, under `layout auto`.

import type { Span } from "@meltemi/diagrams-language";
import type { FrontContext } from "../front.js";
import { IdMap, sanitizeId } from "../ids.js";
import { messages } from "../messages/index.js";
import type { SourceLine } from "../report.js";
import { emptyFlowSheet, type FlowSheet, type SheetElement } from "../writer.js";
import { cleanLabel } from "./common.js";
import { readFields } from "./flowchart.js";

/** An item of a board: `id[Text]`, `[Text]` or a bare word, with optional `@{ … }` metadata. */
const ITEM = /^([^\s[\]@]+)?(?:\[([^\]]*)\])?(?:@\{(.*)\})?\s*$/;

/** The details of a card kept in its description, in this order. */
const DETAILS = ["ticket", "assigned", "priority"] as const;

export interface KanbanOptions {
  /** `config.kanban.ticketBaseUrl`: a web address in which `#TICKET#` is the card's ticket. */
  readonly ticketBaseUrl?: string;
}

/** Builds the free composition of a Mermaid `kanban` from the lines after its keyword. */
export class KanbanReader {
  readonly sheet: FlowSheet;
  private readonly ids: IdMap;
  private readonly board: SheetElement;
  private column: SheetElement | null = null;
  private columnIndent: number | null = null;
  private comments: string[] = [];

  constructor(
    private readonly ctx: FrontContext,
    id: string,
    private readonly options: KanbanOptions = {},
  ) {
    this.sheet = emptyFlowSheet("free", id);
    this.sheet.preset = "board";
    this.sheet.layout = "auto";
    this.ids = new IdMap(ctx.reporter);
    this.board = {
      kind: "group",
      id: this.ids.unique("board"),
      label: "",
      classes: [],
      children: [],
      comments: [],
      list: ["layout row", "spacing 24", "align stretch"],
    };
    this.sheet.elements.push(this.board);
  }

  private get reporter() {
    return this.ctx.reporter;
  }

  /** Reads one line: a comment, a column at the least indentation, or a task deeper than it. */
  line(line: SourceLine): void {
    const text = line.text.trim();
    if (text === "") return;
    if (text.startsWith("%%")) {
      if (!text.startsWith("%%{")) this.comments.push(text.slice(2).trim());
      return;
    }
    if (/^(accTitle|title)\s*:/.test(text)) {
      this.sheet.title ??= text.replace(/^(accTitle|title)\s*:/, "").trim();
      this.reporter.mapped("mermaid.accTitle");
      return;
    }
    if (/^accDescr\s*:/.test(text)) {
      this.sheet.description = text.replace(/^accDescr\s*:/, "").trim();
      this.reporter.mapped("mermaid.accDescr");
      return;
    }
    const m = ITEM.exec(text);
    if (!m || (m[1] === undefined && m[2] === undefined)) {
      this.reporter.syntax("kanban.statement", line.span, messages().common.cannotRead(text));
      this.sheet.trailing.push(messages(this.ctx.locale).content.notImported(text));
      return;
    }
    const indent = line.text.length - line.text.trimStart().length;
    this.columnIndent ??= indent;
    if (indent <= this.columnIndent || this.column === null) this.addColumn(m, line.span);
    else this.addTask(m, line.span);
  }

  /** The id of an item: the written one, rewritten as source ids are, else one from its text. */
  private idOf(written: string | undefined, text: string, span: Span): string {
    if (written !== undefined) {
      // A written id used twice (Mermaid draws both cards) names the second one afresh.
      if (!this.ids.has(written)) return this.ids.id(written, span);
      const id = this.ids.unique(sanitizeId(written));
      this.reporter.add({
        code: "import.renamed-id",
        severity: "info",
        message: messages().kanban.duplicateId(written, id),
        span,
        construct: "id",
        status: null,
        essential: false,
      });
      return id;
    }
    return this.ids.unique(sanitizeId(text) || "item");
  }

  private labelOf(written: string | undefined, text: string | undefined, span: Span): string {
    if (text === undefined) return written!;
    return cleanLabel(text.trim(), this.reporter, span);
  }

  private addColumn(m: RegExpExecArray, span: Span): void {
    const label = this.labelOf(m[1], m[2], span);
    const id = this.idOf(m[1], label, span);
    this.column = {
      kind: "group",
      id,
      label: label === id ? null : label,
      classes: [],
      children: [],
      comments: this.comments.splice(0),
      list: ["layout column", "spacing 12"],
    };
    this.board.children.push(this.column);
    this.reporter.mapped("kanban.column");
    if (m[3] !== undefined) {
      for (const key of readFields(m[3]).keys()) {
        this.reporter.dropped("kanban.meta", span, messages().kanban.metadata(key));
      }
    }
  }

  private addTask(m: RegExpExecArray, span: Span): void {
    const label = this.labelOf(m[1], m[2], span);
    const id = this.idOf(m[1], label, span);
    const sticky: SheetElement = {
      kind: "sticky",
      id,
      label: label === id ? null : label,
      classes: [],
      children: [],
      comments: this.comments.splice(0),
    };
    this.reporter.mapped("kanban.task");
    if (m[3] !== undefined) this.details(sticky, readFields(m[3]), span);
    this.column!.children.push(sticky);
  }

  /** `ticket`, `assigned` and `priority` in the description; the ticket's address as its `url`. */
  private details(sticky: SheetElement, fields: Map<string, string>, span: Span): void {
    const kept = DETAILS.map((key) => fields.get(key)?.trim()).filter(
      (v): v is string => v !== undefined && v !== "",
    );
    if (kept.length > 0) {
      sticky.description = kept.join(" · ");
      this.reporter.approximated("kanban.details", span, messages().kanban.details);
    }
    const ticket = fields.get("ticket")?.trim();
    if (ticket && this.options.ticketBaseUrl !== undefined) {
      sticky.url = this.options.ticketBaseUrl.replace("#TICKET#", encodeURIComponent(ticket));
    }
    for (const key of fields.keys()) {
      if ((DETAILS as readonly string[]).includes(key)) continue;
      this.reporter.dropped("kanban.meta", span, messages().kanban.metadata(key));
    }
  }

  finish(): FlowSheet {
    this.sheet.trailing.push(...this.comments.splice(0));
    this.reporter.mapped("kanban.board");
    return this.sheet;
  }
}
