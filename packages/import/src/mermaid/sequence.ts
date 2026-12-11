import type { Span } from "@meltemi/diagrams-language";
import type { FrontContext } from "../front.js";
import { IdMap, slugId } from "../ids.js";
import { messages } from "../messages/index.js";
import {
  emptySequenceSheet,
  type SeqEvent,
  type SeqGroup,
  type SeqParticipant,
  type SequenceSheet,
} from "../writer.js";
import { cssValue } from "../writer.js";
import { cleanLabel, type Statement } from "./common.js";
import { readFields } from "./flowchart.js";

const PARTICIPANT_TYPES: Readonly<Record<string, string>> = {
  participant: "participant",
  actor: "actor",
  boundary: "boundary",
  control: "control",
  entity: "entity",
  database: "database",
  collections: "collections",
  queue: "queue",
};

/** How a Mermaid arrow maps: its line, its kind, and the head the sheet writes. */
interface ArrowInfo {
  dashed: boolean;
  async: boolean;
  twoWay?: boolean;
  /** The head written with `arrowhead` when it is not the message's own. */
  head?: "cross" | "none";
  /** A half arrow, which is drawn with the message's own head and reported. */
  half?: boolean;
  /** A reverse half arrow: its head is at the left participant, so the message goes right to left. */
  reverse?: boolean;
}

/**
 * Mermaid arrows, longest first so that a token never matches inside a longer one, and how each
 * maps. The sixteen half arrows of Mermaid 11.13 are as its sequence lexer writes them.
 */
const ARROWS: readonly (readonly [string, ArrowInfo])[] = [
  ["<<-->>", { dashed: true, async: false, twoWay: true }],
  ["<<->>", { dashed: false, async: false, twoWay: true }],
  ["--|\\", { dashed: true, async: false, half: true }],
  ["--|/", { dashed: true, async: false, half: true }],
  ["--\\\\", { dashed: true, async: false, half: true }],
  ["--//", { dashed: true, async: false, half: true }],
  ["/|--", { dashed: true, async: false, half: true, reverse: true }],
  ["\\|--", { dashed: true, async: false, half: true, reverse: true }],
  ["//--", { dashed: true, async: false, half: true, reverse: true }],
  ["\\\\--", { dashed: true, async: false, half: true, reverse: true }],
  ["-->>", { dashed: true, async: false }],
  ["->>", { dashed: false, async: false }],
  ["-|\\", { dashed: false, async: false, half: true }],
  ["-|/", { dashed: false, async: false, half: true }],
  ["-\\\\", { dashed: false, async: false, half: true }],
  ["-//", { dashed: false, async: false, half: true }],
  ["/|-", { dashed: false, async: false, half: true, reverse: true }],
  ["\\|-", { dashed: false, async: false, half: true, reverse: true }],
  ["//-", { dashed: false, async: false, half: true, reverse: true }],
  ["\\\\-", { dashed: false, async: false, half: true, reverse: true }],
  ["--x", { dashed: true, async: false, head: "cross" }],
  ["-x", { dashed: false, async: false, head: "cross" }],
  ["--)", { dashed: true, async: true }],
  ["-)", { dashed: false, async: true }],
  ["-->", { dashed: true, async: false, head: "none" }],
  ["->", { dashed: false, async: false, head: "none" }],
];

/** A number as Mermaid's `autonumber` reads it: digits, and a point with one or two digits. */
const NUMBER = String.raw`\d+(?:\.\d{1,2})?`;

interface Frame {
  operator: string;
  id: string;
  branches: { label: string | null; events: SeqEvent[] }[];
  comments: string[];
  span: Span;
  /** `rect` frames carry a colour. */
  fill?: string;
}

/** Builds the sequence diagram of a Mermaid `sequenceDiagram`. */
export class SequenceReader {
  readonly sheet: SequenceSheet;
  private readonly ids: IdMap;
  private readonly participants = new Map<string, SeqParticipant>();
  private readonly frames: Frame[] = [];
  private box: SeqGroup | null = null;
  private readonly counters = new Map<string, number>();
  private readonly pendingDestroy = new Map<string, string[]>();
  /** How many messages were named, for `m<n>`. */
  private named = 0;

  constructor(
    private readonly ctx: FrontContext,
    id: string,
  ) {
    this.sheet = emptySequenceSheet(id);
    this.ids = new IdMap(ctx.reporter);
  }

  private get reporter() {
    return this.ctx.reporter;
  }

  private get events(): SeqEvent[] {
    const frame = this.frames[this.frames.length - 1];
    return frame ? frame.branches[frame.branches.length - 1]!.events : this.sheet.events;
  }

  statement(st: Statement): void {
    const t = st.text;
    const word = /^[A-Za-z]+/.exec(t)?.[0] ?? "";
    switch (word) {
      case "participant":
      case "actor":
        return this.declare(st, word);
      case "create":
        return this.create(st);
      case "destroy":
        return this.lifecycle(st, "destroy");
      case "activate":
      case "deactivate":
        return this.lifecycle(st, word);
      case "box":
        return this.openBox(st);
      case "autonumber":
        return this.autonumber(st);
      case "title":
        if (/^title\s*:?\s/.test(t)) {
          this.sheet.title = t.replace(/^title\s*:?\s*/, "").trim();
          this.reporter.mapped("sequence.title");
          return;
        }
        break;
      case "accTitle":
        this.sheet.title ??= t.replace(/^accTitle\s*:/, "").trim();
        this.reporter.mapped("mermaid.accTitle");
        return;
      case "accDescr":
        this.sheet.description = t
          .replace(/^accDescr\s*[:{]/, "")
          .replace(/\}\s*$/, "")
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l !== "")
          .join("\n");
        this.reporter.mapped("mermaid.accDescr");
        return;
      case "Note":
      case "note":
        return this.note(st);
      case "loop":
      case "alt":
      case "opt":
      case "par":
      case "critical":
      case "break":
      case "rect":
        if (/^[A-Za-z]+(\s|$)/.test(t)) return this.openFrame(st, word);
        break;
      case "else":
      case "and":
      case "option":
        if (/^[A-Za-z]+(\s|$)/.test(t)) return this.branch(st, word);
        break;
      case "end":
        if (t === "end") return this.end(st);
        break;
      case "link":
      case "links":
        this.reporter.dropped("sequence.links", st.span, messages().sequence.links);
        return;
      case "properties":
      case "details":
        this.reporter.dropped("sequence.properties", st.span, messages().sequence.properties);
        return;
    }
    if (this.message(st)) return;
    this.reporter.syntax("sequence.statement", st.span, messages().common.cannotRead(t));
    this.sheet.trailing.push(messages(this.ctx.locale).content.notImported(t));
  }

  // -------------------------------------------------------------------------------------------

  private participant(source: string, span: Span, kind = "participant"): SeqParticipant {
    let p = this.participants.get(source);
    if (!p) {
      const id = this.ids.id(source, span);
      p = { type: "participant", kind, id, label: null, comments: [] };
      this.participants.set(source, p);
      if (this.box) this.box.members.push(p);
      else this.sheet.participants.push(p);
    }
    return p;
  }

  private declare(st: Statement, word: string, created = false): void {
    const m = /^(participant|actor)\s+(.+?)(?:\s+as\s+(.+))?\s*$/.exec(st.text);
    if (!m) {
      this.reporter.syntax(
        "sequence.participant",
        st.span,
        messages().common.expected("participant <id> [as <label>]"),
      );
      return;
    }
    let source = m[2]!.trim();
    let kind = word;
    let alias: string | undefined;
    const meta = /^(.+?)@\{([\s\S]*)\}$/.exec(source);
    if (meta) {
      source = meta[1]!.trim();
      const fields = readFields(meta[2]!.replace(/"(\w+)"\s*:/g, "$1:"));
      alias = fields.get("alias");
      if (alias !== undefined) this.reporter.mapped("sequence.participant.alias");
      const type = fields.get("type");
      if (type !== undefined) {
        const mapped = PARTICIPANT_TYPES[type];
        if (mapped) kind = mapped;
        else
          this.reporter.approximated(
            "sequence.participant.type",
            st.span,
            messages().sequence.participantType(type),
          );
      }
    }
    const existing = this.participants.has(source);
    const p = this.participant(source, st.span, kind);
    if (!existing || kind !== "participant") p.kind = kind;
    p.comments.push(...st.comments);
    // `as` names the participant first, then the inline alias, then the source's own id.
    const written = m[3] ?? alias;
    if (written !== undefined && written.trim() !== "") {
      const label = cleanLabel(written, this.reporter, st.span);
      p.label = label === p.id ? null : label;
    } else if (p.id !== source) p.label = source;
    this.reporter.mapped(`sequence.${kind}`);
    if (created) {
      this.events.push({ type: "create", target: p.id, comments: [] });
      this.reporter.mapped("sequence.create");
    }
  }

  private create(st: Statement): void {
    const rest = st.text.replace(/^create\s+/, "");
    const word = /^(participant|actor)\b/.exec(rest)?.[1];
    if (!word) {
      this.reporter.syntax(
        "sequence.create",
        st.span,
        messages().common.expected("create participant <id>"),
      );
      return;
    }
    this.declare({ ...st, text: rest, offset: -1 }, word, true);
  }

  private lifecycle(st: Statement, type: "activate" | "deactivate" | "destroy"): void {
    const m = /^\w+\s+(.+?)\s*$/.exec(st.text);
    if (!m) {
      this.reporter.syntax(
        `sequence.${type}`,
        st.span,
        messages().common.expected(`${type} <participant>`),
      );
      return;
    }
    const p = this.participant(m[1]!, st.span);
    this.reporter.mapped(`sequence.${type}`);
    if (type === "destroy") {
      // Mermaid writes `destroy` before the message that destroys; it follows that message here.
      this.pendingDestroy.set(p.id, [...st.comments]);
      return;
    }
    this.events.push({ type, target: p.id, comments: [...st.comments] });
  }

  private openBox(st: Statement): void {
    if (this.box) {
      this.reporter.syntax("sequence.box", st.span, messages().common.nestedBoxes);
      return;
    }
    const rest = st.text.replace(/^box\b\s*/, "");
    const colour =
      /^(transparent|rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-fA-F]{3,8}|aqua|black|blue|fuchsia|gray|grey|green|lime|maroon|navy|olive|orange|purple|red|silver|teal|white|yellow|[A-Za-z]+(?=\s))\s*/.exec(
        rest,
      );
    let label = rest;
    if (colour && rest.length > colour[0].length) label = rest.slice(colour[0].length);
    else if (colour && /^(transparent|rgba?\(|hsla?\(|#)/.test(rest)) label = "";
    const id = this.ids.unique(slugId(label, "box"));
    this.box = {
      type: "group",
      id,
      label: label.trim() === "" ? null : label.trim(),
      members: [],
      comments: [...st.comments],
    };
    this.sheet.participants.push(this.box);
    this.reporter.mapped("sequence.box");
    if (colour && colour[1] !== "transparent") {
      this.reporter.dropped("sequence.box.colour", st.span, messages().sequence.boxColour);
    }
  }

  private autonumber(st: Statement): void {
    const m = new RegExp(`^autonumber(?:\\s+(${NUMBER}))?(?:\\s+(${NUMBER}))?\\s*$`).exec(st.text);
    if (/^autonumber\s+off\s*$/.test(st.text)) {
      this.reporter.dropped("sequence.autonumber.off", st.span, messages().sequence.autonumberOff);
      return;
    }
    if (!m) {
      this.reporter.syntax(
        "sequence.autonumber",
        st.span,
        messages().common.expected("autonumber [start] [step]"),
      );
      return;
    }
    // The language counts from a whole number by one: the whole part of the start is kept.
    this.sheet.autonumber = m[1] !== undefined ? Math.floor(Number(m[1])) : 1;
    this.reporter.mapped("sequence.autonumber");
    const decimal = m[1] !== undefined && Number(m[1]) !== Math.floor(Number(m[1]));
    if (decimal || (m[2] !== undefined && Number(m[2]) !== 1)) {
      this.reporter.approximated(
        "sequence.autonumber.step",
        st.span,
        messages().sequence.autonumberStep,
      );
    }
  }

  private note(st: Statement): void {
    const m = /^[Nn]ote\s+(left of|right of|over)\s+([^:]+?)\s*:\s*([\s\S]*)$/.exec(st.text);
    if (!m) {
      this.reporter.syntax(
        "sequence.note",
        st.span,
        messages().common.expected("Note left of|right of|over <participants>: <text>"),
      );
      return;
    }
    const targets = m[2]!.split(",").map((s) => this.participant(s.trim(), st.span).id);
    const position = m[1] as "over" | "left of" | "right of";
    const text = cleanLabel(m[3]!, this.reporter, st.span);
    this.events.push({
      type: "note",
      position,
      targets: position === "over" ? targets : targets.slice(0, 1),
      text,
      comments: [...st.comments],
    });
    this.reporter.mapped("sequence.note");
    if (position !== "over" && targets.length > 1) {
      this.reporter.approximated("sequence.note", st.span, messages().sequence.sideNote);
    }
  }

  private nextId(operator: string): string {
    const base = operator === "rect" ? "region" : operator;
    for (;;) {
      const n = (this.counters.get(base) ?? 0) + 1;
      this.counters.set(base, n);
      const id = `${base}${n}`;
      if (this.ids.reserve(id)) return id;
    }
  }

  private openFrame(st: Statement, word: string): void {
    const label = st.text.slice(word.length).trim();
    const operator = word === "rect" ? "region" : word;
    const frame: Frame = {
      operator,
      id: this.nextId(word),
      branches: [
        {
          label: word === "rect" || label === "" ? null : cleanLabel(label, this.reporter, st.span),
          events: [],
        },
      ],
      comments: [...st.comments],
      span: st.span,
    };
    if (word === "rect" && label !== "") frame.fill = label;
    this.frames.push(frame);
    this.reporter.mapped(`sequence.${word}`);
  }

  private branch(st: Statement, word: string): void {
    const frame = this.frames[this.frames.length - 1];
    const expected = frame
      ? { alt: "else", par: "and", critical: "option" }[frame.operator]
      : undefined;
    if (!frame || expected !== word) {
      this.reporter.syntax(`sequence.${word}`, st.span, messages().sequence.branchOutside(word));
      return;
    }
    const label = st.text.slice(word.length).trim();
    frame.branches.push({
      label: label === "" ? null : cleanLabel(label, this.reporter, st.span),
      events: [],
    });
    this.reporter.mapped(`sequence.${word}`);
  }

  private end(st: Statement): void {
    if (this.frames.length > 0) return this.closeFrame();
    if (this.box) {
      this.box = null;
      return;
    }
    this.reporter.syntax("sequence.end", st.span, messages().common.endWithoutBlock);
  }

  private closeFrame(): void {
    const frame = this.frames.pop();
    if (frame) {
      this.events.push({
        type: "fragment",
        operator: frame.operator,
        id: frame.id,
        branches: frame.branches,
        comments: frame.comments,
      });
      if (frame.fill !== undefined) {
        this.sheet.styles.push({ targets: [frame.id], props: [["fill", cssValue(frame.fill)]] });
      }
    }
  }

  private message(st: Statement): boolean {
    const t = st.text;
    const colon = indexOfColon(t);
    const head = colon < 0 ? t : t.slice(0, colon);
    const label = colon < 0 ? "" : t.slice(colon + 1);
    // Arrows ending in `>` or `)` first, so `order-xyz->>b` is not read as a `-x` message.
    let found: { index: number; arrow: string; info: ArrowInfo } | null = null;
    for (const pass of [false, true]) {
      for (const [arrow, info] of ARROWS) {
        if (arrow.endsWith("x") !== pass) continue;
        const index = head.indexOf(arrow);
        if (index > 0 && (found === null || index < found.index)) found = { index, arrow, info };
      }
      if (found) break;
    }
    if (!found) return false;
    let from = head.slice(0, found.index).trim();
    let to = head.slice(found.index + found.arrow.length).trim();
    // `()` beside the arrow is a central connection at that end, never part of a name.
    let fromCentral = false;
    let toCentral = false;
    if (from.endsWith("()")) {
      fromCentral = true;
      from = from.slice(0, -2).trim();
    }
    if (to.startsWith("()")) {
      toCentral = true;
      to = to.slice(2).trim();
    }
    let activate = false;
    let deactivate = false;
    if (to.startsWith("+")) {
      activate = true;
      to = to.slice(1).trim();
    } else if (to.startsWith("-")) {
      deactivate = true;
      to = to.slice(1).trim();
    }
    if (!toCentral && to.startsWith("()")) {
      toCentral = true;
      to = to.slice(2).trim();
    }
    if (from === "" || to === "" || /\s/.test(from) || /\s/.test(to)) return false;
    from = from.replace(/^\+|^-/, "");
    const info = found.info;
    // A reverse half arrow has its head at the left participant: the message goes right to left.
    const left = this.participant(from, st.span);
    const right = this.participant(to, st.span);
    const [a, b] = info.reverse ? [right, left] : [left, right];
    const text = cleanLabel(label, this.reporter, st.span);
    // The heads the language writes as styles: a circle at a central connection, else the arrow's.
    const props: [string, string][] = [];
    const end = (info.reverse ? fromCentral : toCentral) ? "circle" : info.head;
    const start = (info.reverse ? toCentral : fromCentral) ? "circle" : undefined;
    if (start !== undefined) props.push(["arrowtail", start]);
    if (end !== undefined) props.push(["arrowhead", end]);
    let id: string | undefined;
    if (props.length > 0) {
      for (;;) {
        const name = `m${++this.named}`;
        if (this.ids.reserve(name)) {
          id = name;
          break;
        }
      }
      this.sheet.styles.push({ targets: [id], props });
    }
    this.events.push({
      type: "message",
      from: a.id,
      to: b.id,
      dashed: info.dashed,
      ...(info.twoWay ? { twoWay: true } : {}),
      async: info.async,
      ...(text !== "" ? { label: text } : {}),
      ...(id !== undefined ? { id } : {}),
      comments: [...st.comments],
    });
    if (info.half) {
      this.reporter.approximated("sequence.message.half", st.span, messages().sequence.halfArrow);
    } else this.reporter.mapped(`sequence.message.${found.arrow}`);
    if (fromCentral || toCentral) {
      this.reporter.approximated("sequence.message.central", st.span, messages().sequence.central);
    }
    if (activate) {
      this.events.push({ type: "activate", target: right.id, comments: [] });
      this.reporter.mapped("sequence.activation.shorthand");
    }
    if (deactivate) {
      this.events.push({ type: "deactivate", target: left.id, comments: [] });
      this.reporter.mapped("sequence.activation.shorthand");
    }
    for (const id of [a.id, b.id]) {
      const comments = this.pendingDestroy.get(id);
      if (comments === undefined) continue;
      this.pendingDestroy.delete(id);
      this.events.push({ type: "destroy", target: id, comments });
    }
    return true;
  }

  finish(): SequenceSheet {
    for (const [id, comments] of this.pendingDestroy)
      this.events.push({ type: "destroy", target: id, comments });
    this.pendingDestroy.clear();
    while (this.frames.length > 0) {
      const frame = this.frames[this.frames.length - 1]!;
      this.reporter.syntax(
        `sequence.${frame.operator}`,
        frame.span,
        messages().common.blockNotClosed,
      );
      this.closeFrame();
    }
    return this.sheet;
  }
}

function indexOfColon(text: string): number {
  return text.indexOf(":");
}
