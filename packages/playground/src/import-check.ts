// What the import dialog knows before it imports (`web-playground`, "Import precheck"): the state
// of a source, the counts and findings it shows, the name and the path of the file it would add,
// and a mermaid.live link read back into its text. No DOM: the dialog draws what this says.

import {
  importText,
  stemOf,
  suggestedName,
  type ImportFinding,
  type ImportFormat,
  type ImportResult,
} from "@meltemi/diagrams-import";
import { cleanPath } from "./files.js";

/** The four states of the dialog's status region. */
export type PrecheckState = "waiting" | "complete" | "partial" | "failed";

/** How long the precheck waits after the last key before it runs. */
export const PRECHECK_DELAY = 250;

/** The longest source the dialog draws a preview of; a longer one is still prechecked. */
export const PREVIEW_LIMIT = 100_000;

/** How many findings the status region lists; the import's report has them all. */
export const LISTED_FINDINGS = 6;

/** The file extensions the dialog reads, as the file chooser's `accept`. */
export const IMPORT_ACCEPT = ".mmd,.mermaid,.md,.markdown,.puml,.plantuml,.pu,.iuml,.wsd,.txt";

/** The longest text a mermaid.live link may inflate to. */
export const LINK_LIMIT = 1024 * 1024;

/** What the precheck found in a source. */
export interface Precheck {
  readonly state: PrecheckState;
  /** The import's result; absent while waiting for a source. */
  readonly result?: ImportResult;
}

/** Runs the importer on a source as the import will, adding nothing. */
export function precheck(text: string, fileName?: string): Precheck {
  if (text.trim() === "") return { state: "waiting" };
  const result = importText(text, fileName !== undefined ? { fileName } : {});
  const state: PrecheckState =
    result.text === null ? "failed" : result.status === "partial" ? "partial" : "complete";
  return { state, result };
}

/** The name of an import format as people write it. */
export const FORMAT_NAMES: Readonly<Record<ImportFormat, string>> = {
  mermaid: "Mermaid",
  plantuml: "PlantUML",
  markdown: "Markdown",
};

/** The format and the kinds of the diagrams found, in their order and once each. */
export function describe(result: ImportResult): { format: string; kinds: string } {
  const kinds = [...new Set(result.diagrams.map((d) => d.source.kind))];
  return {
    format: result.format === null ? "" : FORMAT_NAMES[result.format],
    kinds: kinds.join(", "),
  };
}

/** The constructs of every diagram mapped, approximated and dropped, as `import --check` sums them. */
export function counts(result: ImportResult): {
  mapped: number;
  approximated: number;
  dropped: number;
} {
  let mapped = 0;
  let approximated = 0;
  let dropped = 0;
  for (const coverage of result.coverage) {
    mapped += coverage.mapped;
    approximated += coverage.approximated;
    dropped += coverage.dropped;
  }
  return { mapped, approximated, dropped };
}

/**
 * The findings the status region lists: those about a line of the source, by line, errors and
 * warnings before notes on the same line. The summary of a partial import is the state itself.
 */
export function listedFindings(result: ImportResult): ImportFinding[] {
  const rank = { error: 0, warning: 1, info: 2, hint: 3 } as Record<string, number>;
  return result.findings
    .filter((f) => f.code !== "import.partial")
    .map((f, index) => ({ f, index }))
    .sort(
      (a, b) =>
        a.f.range.start.line - b.f.range.start.line ||
        (rank[a.f.severity] ?? 3) - (rank[b.f.severity] ?? 3) ||
        a.index - b.index,
    )
    .map(({ f }) => f);
}

/** The first error of a source that cannot be imported, with its hints. */
export function reason(result: ImportResult): { message: string; hints: readonly string[] } {
  const first = result.findings.find((f) => f.severity === "error") ?? result.findings[0];
  return { message: first?.message ?? "", hints: first?.hints ?? [] };
}

/** The name the dialog proposes for what it found: `imported` while nothing was found. */
export function proposedName(found: Precheck, fileName?: string): string {
  if (fileName !== undefined && stemOf(fileName).trim() !== "") return stemOf(fileName);
  return found.result && found.state !== "failed" ? suggestedName(found.result) : "imported";
}

/** A name as a file stem: undefined when it holds nothing a path can keep. */
function stemFor(name: string): string | undefined {
  const stem = cleanPath(name.trim().replace(/\.meltemi$/i, ""));
  return stem === undefined || stem === "" ? undefined : stem;
}

/**
 * The path the import will write: `diagrams/<name>.meltemi`, `-2`, `-3` and so on while the
 * project has it, and the proposed name when the field holds nothing that can name a file.
 */
export function newFilePath(
  name: string,
  proposed: string,
  has: (path: string) => boolean,
): string {
  const stem = stemFor(name) ?? stemFor(proposed) ?? "imported";
  let path = `diagrams/${stem}.meltemi`;
  for (let n = 2; has(path); n++) path = `diagrams/${stem}-${n}.meltemi`;
  return path;
}

/** Where a line of a text starts and ends, for selecting it: 1-based lines. */
export function lineSpan(text: string, line: number): { start: number; end: number } {
  let start = 0;
  for (let n = 1; n < line; n++) {
    const next = text.indexOf("\n", start);
    if (next < 0) return { start: text.length, end: text.length };
    start = next + 1;
  }
  const end = text.indexOf("\n", start);
  return { start, end: end < 0 ? text.length : end };
}

const LINK = /^https:\/\/mermaid\.live\/[^\s#]*#(pako|base64):([A-Za-z0-9_\-+/=]+)$/;

/** Whether a source is a single mermaid.live address that carries a diagram. */
export function isMermaidLiveLink(text: string): boolean {
  return LINK.test(text.trim());
}

function base64Bytes(data: string): Uint8Array | undefined {
  try {
    const standard = data.replace(/-/g, "+").replace(/_/g, "/");
    const padded = standard + "=".repeat((4 - (standard.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return undefined;
  }
}

/** Inflates zlib data in the browser, refusing more than `limit` bytes of output. */
async function inflate(bytes: Uint8Array, limit: number): Promise<Uint8Array | undefined> {
  if (typeof DecompressionStream === "undefined") return undefined;
  try {
    const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"));
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return undefined;
      }
      chunks.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  } catch {
    return undefined;
  }
}

/**
 * The diagram a mermaid.live address carries: the `code` of the editor's state, written in the
 * address's fragment as `pako:` (zlib in URL-safe base64) or `base64:` (the JSON in base64), read
 * with no request. Undefined when the data does not decode to a state with a `code`, or inflates
 * past `limit` bytes.
 */
export async function mermaidLiveCode(
  link: string,
  limit: number = LINK_LIMIT,
): Promise<string | undefined> {
  const match = LINK.exec(link.trim());
  if (!match) return undefined;
  const bytes = base64Bytes(match[2]!);
  if (!bytes) return undefined;
  const json = match[1] === "pako" ? await inflate(bytes, limit) : bytes;
  if (!json || json.length > limit) return undefined;
  try {
    const state: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
    const code =
      typeof state === "object" && state !== null ? (state as { code?: unknown }).code : undefined;
    return typeof code === "string" && code.trim() !== "" ? code : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Runs the newest of a series of works: `schedule` starts one after the delay, or at once, and a
 * work can ask whether a newer one was scheduled since it began, so that an old answer never
 * replaces a new one.
 */
export class LatestRun {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private count = 0;

  constructor(private readonly delay: number) {}

  schedule(work: (current: () => boolean) => void | Promise<void>, now = false): void {
    clearTimeout(this.timer);
    const run = ++this.count;
    const current = () => run === this.count;
    const start = () => {
      this.timer = undefined;
      void work(current);
    };
    if (now) start();
    else this.timer = setTimeout(start, this.delay);
  }

  /** Drops the scheduled work and makes every running one old. */
  cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.count++;
  }
}
