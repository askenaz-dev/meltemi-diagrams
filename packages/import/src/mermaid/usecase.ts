// Mermaid `usecase-beta` (`mermaid-import`, "Mermaid use case diagrams" and "Use case
// relationships"): actors and use cases with the element table PlantUML use case diagrams share.

import type { Span } from "@meltemi/diagrams-language";
import type { FrontContext } from "../front.js";
import { IdMap, sanitizeId } from "../ids.js";
import { USE_CASE_ELEMENTS } from "../usecase-elements.js";
import { messages } from "../messages/index.js";
import {
  emptyFlowSheet,
  type FlowSheet,
  type Props,
  type SheetElement,
  type SheetRelation,
} from "../writer.js";
import { cleanLabel, cssProps, mergeProps, stylesOf, type Statement } from "./common.js";
import { readFields, sanitizeClass } from "./flowchart.js";

const DIRECTIONS: Readonly<Record<string, string>> = {
  TB: "TB",
  TD: "TB",
  BT: "BT",
  LR: "LR",
  RL: "RL",
};

/** An element as written: its kind in the shared table, its label, its description. */
interface UseCaseElement {
  source: string;
  kind: "actor" | "usecase" | "rectangle" | "note";
  label: string | null;
  description?: string;
  classes: string[];
  comments: string[];
  /** The boundary it was declared in, or null. */
  boundary: Boundary | null;
  order: number;
}

interface Boundary {
  source: string;
  label: string | null;
  parent: Boundary | null;
  order: number;
  span: Span;
  comments: string[];
}

/**
 * A relationship's arrow: the line, the marked end and its head. `<--` points left; `o` and `x`
 * mark the end they are written at; `--|>` is a generalisation.
 */
interface Arrow {
  readonly token: string;
  readonly reverse?: boolean;
  readonly line?: boolean;
  readonly head?: string;
  readonly tail?: string;
}

/** The relationship arrows, longest first. */
const ARROWS: readonly Arrow[] = [
  { token: "--|>", head: "triangleOutline" },
  { token: "-->", head: undefined },
  { token: "<--", reverse: true },
  { token: "--o", head: "circle" },
  { token: "--x", head: "cross" },
  { token: "o--", line: true, tail: "circle" },
  { token: "x--", line: true, tail: "cross" },
  { token: "--", line: true },
];

/** An element written as `id("text")`, `id["text"]`, `"text"` or a bare id, and its stereotype. */
const ELEMENT =
  /^([\p{L}\p{N}_-]+)?\s*(?:\(\s*("?)([^)]*?)\2\s*\)|\[\s*("?)([^\]]*?)\4\s*\]|"([^"]*)")?\s*(?:<<\s*([^>]+?)\s*>>)?\s*(?:@\{([\s\S]*)\})?\s*(?::::([\p{L}\p{N}_-]+))?\s*$/u;

/** Builds the flow diagram of a Mermaid `usecase-beta`. */
export class UseCaseReader {
  readonly sheet: FlowSheet;
  private readonly ids: IdMap;
  private readonly elements = new Map<string, UseCaseElement>();
  private readonly boundaries: Boundary[] = [];
  private readonly stack: Boundary[] = [];
  private readonly relations: (SheetRelation & { span: Span })[] = [];
  private readonly styles = new Map<string, Map<string, string>>();
  private readonly classUses: { source: string; cls: string; span: Span }[] = [];
  private order = 0;
  private notes = 0;
  /** Named relations that flow, and how fast. */
  private readonly animated = new Map<string, "fast" | "slow">();

  constructor(
    private readonly ctx: FrontContext,
    id: string,
  ) {
    this.sheet = emptyFlowSheet("flow", id);
    this.sheet.layout = "auto";
    this.ids = new IdMap(ctx.reporter);
  }

  private get reporter() {
    return this.ctx.reporter;
  }

  statement(st: Statement): void {
    const t = st.text;
    const direction = /^direction\s+(\S+)\s*$/.exec(t);
    if (direction) {
      const mapped = DIRECTIONS[direction[1]!];
      if (mapped) {
        this.sheet.direction = mapped;
        this.reporter.mapped("usecase.direction");
      } else {
        this.reporter.dropped(
          "usecase.direction",
          st.span,
          messages().flowchart.unknownDirection(direction[1]!),
        );
      }
      return;
    }
    if (/^systemBoundary\b/.test(t)) return this.boundary(st);
    if (/^end\s*$/.test(t)) {
      if (!this.stack.pop()) {
        this.reporter.syntax("usecase.end", st.span, messages().common.endWithoutBlock);
      }
      return;
    }
    if (/^actor\s/.test(t)) return this.actors(st);
    if (/^note\s+for\s/.test(t)) return this.note(st);
    if (/^classDef\s/.test(t)) return this.classDef(st);
    if (/^class\s/.test(t)) return this.classUse(st);
    if (/^style\s/.test(t)) return this.style(st);
    if (/^(accTitle|title)\s*:/.test(t)) {
      this.sheet.title ??= t.replace(/^(accTitle|title)\s*:/, "").trim();
      this.reporter.mapped("mermaid.accTitle");
      return;
    }
    if (/^accDescr\s*:/.test(t)) {
      this.sheet.description = t.replace(/^accDescr\s*:/, "").trim();
      this.reporter.mapped("mermaid.accDescr");
      return;
    }
    if (/^[\p{L}\p{N}_-]+\s*\{/u.test(t) || /^table\b/.test(t)) {
      this.reporter.dropped("usecase.table", st.span, messages().usecase.table);
      return;
    }
    const meta = /^([\p{L}\p{N}_-]+)@\{([\s\S]*)\}\s*$/u.exec(t);
    if (meta && this.relations.some((r) => r.id === meta[1]))
      return this.edgeMeta(st, meta[1]!, meta[2]!);
    if (this.relation(st)) return;
    if (this.declare(st, t, "usecase")) return;
    this.cannotRead(st);
  }

  private cannotRead(st: Statement): void {
    this.reporter.syntax("usecase.statement", st.span, messages().common.cannotRead(st.text));
    this.sheet.trailing.push(messages(this.ctx.locale).content.notImported(st.text));
  }

  // -------------------------------------------------------------------------------------------

  /** An element by its source id, declared on first use as a use case. */
  private element(source: string, kind: UseCaseElement["kind"] = "usecase"): UseCaseElement {
    let el = this.elements.get(source);
    if (!el) {
      el = {
        source,
        kind,
        label: null,
        classes: [],
        comments: [],
        boundary: this.stack[this.stack.length - 1] ?? null,
        order: this.order++,
      };
      this.elements.set(source, el);
    }
    return el;
  }

  /**
   * Declares an element from its written form; `kind` is what a bare form is. Returns false when
   * the text is not an element.
   */
  private declare(st: Statement, text: string, kind: UseCaseElement["kind"]): boolean {
    const m = ELEMENT.exec(text.trim());
    if (!m || (m[1] === undefined && m[6] === undefined)) return false;
    const round = m[3];
    const square = m[5];
    const quoted = m[6];
    const label = round ?? square ?? quoted;
    const source = m[1] ?? sanitizeId(quoted!);
    const el = this.element(source, kind);
    // `id[text]` is a plain node; a round or quoted form, or a bare id, is the given kind.
    el.kind = square !== undefined && kind === "usecase" ? "rectangle" : kind;
    if (label !== undefined && label.trim() !== "") {
      el.label = cleanLabel(`"${label.trim()}"`, this.reporter, st.span);
    }
    el.comments.push(...st.comments);
    if (m[7] !== undefined) {
      el.description = `«${m[7]}»`;
      this.reporter.approximated("usecase.stereotype", st.span, messages().usecase.stereotype);
    }
    if (m[8] !== undefined) {
      this.reporter.dropped("usecase.actor.meta", st.span, messages().usecase.actorMeta);
    }
    if (m[9] !== undefined) this.classUses.push({ source, cls: m[9], span: st.span });
    this.reporter.mapped(`usecase.${el.kind}`);
    return true;
  }

  private actors(st: Statement): void {
    const rest = st.text.replace(/^actor\s+/, "");
    for (const part of rest.split(/,(?![^(]*\))/)) {
      if (!this.declare(st, part, "actor")) this.cannotRead(st);
    }
  }

  private boundary(st: Statement): void {
    const rest = st.text.replace(/^systemBoundary\b/, "").trim();
    const m = /^(?:([\p{L}\p{N}_-]+)\s*)?(?:\[\s*"?([^\]"]*)"?\s*\]|"([^"]*)")?\s*$/u.exec(rest);
    if (!m || (m[1] === undefined && m[2] === undefined && m[3] === undefined)) {
      this.reporter.syntax(
        "usecase.boundary",
        st.span,
        messages().common.expected('systemBoundary "Title"'),
      );
      return;
    }
    const label = m[2] ?? m[3] ?? null;
    const source = m[1] ?? sanitizeId(label ?? "boundary");
    const boundary: Boundary = {
      source,
      label,
      parent: this.stack[this.stack.length - 1] ?? null,
      order: this.order++,
      span: st.span,
      comments: [...st.comments],
    };
    this.boundaries.push(boundary);
    this.stack.push(boundary);
    this.reporter.mapped("usecase.boundary");
  }

  private note(st: Statement): void {
    const m = /^note\s+for\s+([\p{L}\p{N}_-]+)\s+"([^"]*)"\s*$/u.exec(st.text);
    if (!m) {
      this.reporter.syntax(
        "usecase.note",
        st.span,
        messages().common.expected('note for <id> "text"'),
      );
      return;
    }
    const target = this.element(m[1]!);
    const source = `note${++this.notes}`;
    const note = this.element(source, "note");
    note.label = m[2]!;
    note.comments.push(...st.comments);
    this.relations.push({
      from: source,
      to: target.source,
      dashed: true,
      heads: "none",
      classes: [],
      comments: [],
      span: st.span,
    });
    this.reporter.mapped("usecase.note");
  }

  /** A relationship line, or false when the text holds none. */
  private relation(st: Statement): boolean {
    const t = st.text;
    // `A ..> : include B`: an include or extend dependency, labelled with its word.
    const dependency = /^(.+?)\s*\.\.>\s*:\s*(\S+)\s+(.+?)\s*$/.exec(t);
    if (dependency) {
      const word = dependency[2]!;
      if (word !== "include" && word !== "extend") {
        this.reporter.syntax(
          "usecase.relationship",
          st.span,
          messages().usecase.relationWord(word),
        );
        this.sheet.trailing.push(messages(this.ctx.locale).content.notImported(t));
        return true;
      }
      const from = this.end(st, dependency[1]!);
      const to = this.end(st, dependency[3]!);
      if (from === null || to === null) return false;
      this.relations.push({
        from,
        to,
        dashed: true,
        label: `«${word}»`,
        classes: [],
        comments: [...st.comments],
        span: st.span,
      });
      this.reporter.mapped(`usecase.${word}`);
      return true;
    }
    for (const arrow of ARROWS) {
      // `A --> B`, or with an edge id written against the arrow: `A e1@--> B`.
      const token = arrow.token.replace(/[|.*+?^${}()[\]\\]/g, "\\$&");
      const m = new RegExp(`^(.+?)\\s+(?:([\\p{L}\\p{N}_-]+)@)?${token}\\s+(.+)$`, "u").exec(t);
      if (!m) continue;
      const left = m[1]!.trim();
      let right = m[3]!.trim();
      let label: string | undefined;
      const colon = right.indexOf(":");
      if (colon >= 0) {
        label = right.slice(colon + 1).trim();
        right = right.slice(0, colon).trim();
      }
      const id = m[2];
      const a = this.end(st, left);
      const b = this.end(st, right);
      if (a === null || b === null) return false;
      const [from, to] = arrow.reverse ? [b, a] : [a, b];
      this.relations.push({
        from,
        to,
        dashed: false,
        ...(arrow.line || arrow.tail ? { heads: "none" as const } : {}),
        ...(label !== undefined && label !== "" ? { label } : {}),
        ...(id !== undefined ? { id } : {}),
        classes: [],
        comments: [...st.comments],
        span: st.span,
        ...(arrow.head || arrow.tail
          ? {
              block: [],
              head: arrow.head,
              tail: arrow.tail,
            }
          : {}),
      } as SheetRelation & { span: Span });
      this.reporter.mapped("usecase.relationship");
      return true;
    }
    return false;
  }

  /** The source id of a relationship's end, declaring it when it is written with a label. */
  private end(st: Statement, text: string): string | null {
    const trimmed = text.trim();
    if (/^[\p{L}\p{N}_-]+$/u.test(trimmed)) return this.element(trimmed).source;
    const before = this.elements.size;
    if (!this.declare(st, trimmed, "usecase")) return null;
    const m = ELEMENT.exec(trimmed);
    return m?.[1] ?? (this.elements.size > before ? [...this.elements.keys()].at(-1)! : null);
  }

  /** `e1@{ animate: true }` and `animation: fast|slow` on a named relation, as in flowcharts. */
  private edgeMeta(st: Statement, id: string, body: string): void {
    for (const [key, value] of readFields(body)) {
      if (key === "animate" && value === "true") this.animated.set(id, "fast");
      else if (key === "animation") this.animated.set(id, value === "slow" ? "slow" : "fast");
      else if (key !== "animate") {
        this.reporter.dropped(
          "usecase.link.attribute",
          st.span,
          messages().flowchart.linkAttribute(key),
        );
        continue;
      }
      this.reporter.mapped("usecase.link.animation");
    }
  }

  private classDef(st: Statement): void {
    const m = /^classDef\s+(\S+)\s+([\s\S]*)$/.exec(st.text);
    if (!m) return this.cannotRead(st);
    const { props, dropped } = cssProps(m[2]!, "element");
    if (dropped.length > 0) {
      this.reporter.dropped("usecase.style", st.span, messages().common.css(dropped.join(", ")));
    }
    for (const name of m[1]!.split(",").filter((n) => n !== "")) {
      this.sheet.classDefs.push({ id: sanitizeClass(name), props });
    }
    this.reporter.mapped("usecase.classDef");
  }

  private classUse(st: Statement): void {
    const m = /^class\s+([^\s]+)\s+(\S+)\s*$/.exec(st.text);
    if (!m) return this.cannotRead(st);
    for (const source of m[1]!.split(",")) {
      this.classUses.push({ source, cls: m[2]!, span: st.span });
    }
  }

  private style(st: Statement): void {
    const m = /^style\s+(\S+)\s+([\s\S]*)$/.exec(st.text);
    if (!m) return this.cannotRead(st);
    const { props, dropped } = cssProps(m[2]!, "element");
    if (dropped.length > 0) {
      this.reporter.dropped("usecase.style", st.span, messages().common.css(dropped.join(", ")));
    }
    mergeProps(this.styles, m[1]!, props);
    this.reporter.mapped("usecase.style");
  }

  // -------------------------------------------------------------------------------------------

  finish(): FlowSheet {
    for (const boundary of this.stack.splice(0)) {
      this.reporter.syntax("usecase.boundary", boundary.span, messages().common.blockNotClosed);
    }
    const all = [...this.elements.values(), ...this.boundaries].sort((a, b) => a.order - b.order);
    for (const item of all) this.ids.id(item.source);
    const shapes = new Map<string, Map<string, string>>();
    const groups = new Map<Boundary, SheetElement>();
    for (const boundary of this.boundaries) {
      groups.set(boundary, {
        kind: "group",
        id: this.ids.id(boundary.source),
        label: boundary.label,
        classes: [],
        children: [],
        comments: boundary.comments,
      });
    }
    const roots: { order: number; el: SheetElement }[] = [];
    const children = new Map<Boundary, { order: number; el: SheetElement }[]>();
    const place = (parent: Boundary | null, order: number, el: SheetElement) => {
      if (!parent) roots.push({ order, el });
      else children.set(parent, [...(children.get(parent) ?? []), { order, el }]);
    };
    const elementIds = new Map<string, SheetElement>();
    for (const el of this.elements.values()) {
      const id = this.ids.id(el.source);
      const table = el.kind === "note" ? undefined : USE_CASE_ELEMENTS[el.kind];
      const element: SheetElement = {
        kind: el.kind === "note" ? "note" : (table?.kind ?? "node"),
        id,
        label: el.label === null || el.label === id ? null : el.label,
        ...(el.description !== undefined ? { description: el.description } : {}),
        classes: el.classes,
        children: [],
        comments: el.comments,
      };
      if (table?.shape) mergeProps(shapes, id, [["shape", table.shape]]);
      elementIds.set(el.source, element);
      place(el.boundary, el.order, element);
    }
    for (const boundary of this.boundaries)
      place(boundary.parent, boundary.order, groups.get(boundary)!);
    for (const [boundary, list] of children) {
      groups.get(boundary)!.children = list.sort((a, b) => a.order - b.order).map((x) => x.el);
    }
    this.sheet.elements = roots.sort((a, b) => a.order - b.order).map((x) => x.el);

    for (const use of this.classUses) {
      const el = elementIds.get(use.source);
      if (el && !el.classes.includes(sanitizeClass(use.cls)))
        el.classes.push(sanitizeClass(use.cls));
    }
    const relationStyles = new Map<string, Map<string, string>>();
    this.sheet.relations = this.relations.map((rel) => {
      const marked = rel as SheetRelation & { head?: string; tail?: string };
      const named =
        rel.id !== undefined
          ? this.ids.id(rel.id)
          : marked.head || marked.tail
            ? this.ids.fresh("e")
            : undefined;
      const props: Props = [];
      if (marked.tail) props.push(["arrowtail", marked.tail]);
      if (marked.head) props.push(["arrowhead", marked.head]);
      if (named !== undefined && props.length > 0) mergeProps(relationStyles, named, props);
      return {
        from: this.ids.id(rel.from),
        to: this.ids.id(rel.to),
        dashed: rel.dashed,
        ...(rel.heads ? { heads: rel.heads } : {}),
        ...(rel.label !== undefined ? { label: rel.label } : {}),
        ...(named !== undefined ? { id: named } : {}),
        classes: [],
        comments: rel.comments,
      };
    });
    for (const [source, props] of this.styles) {
      const id = elementIds.get(source)?.id;
      if (id !== undefined) mergeProps(shapes, id, [...props.entries()]);
    }
    this.sheet.styles = [...stylesOf(shapes), ...stylesOf(relationStyles)];
    for (const [source, speed] of this.animated) {
      this.sheet.animates.push({
        targets: [this.ids.id(source)],
        props: [
          ["effect", "flow"],
          ["duration", speed === "slow" ? "2s" : "1s"],
          ["repeat", "forever"],
        ],
      });
    }
    return this.sheet;
  }
}
