// The import dialog (`web-playground`, "Importing Mermaid and PlantUML" and "Import precheck"): a
// source beside what the import would do with it, its picture and the file it would add. The
// precheck is the import itself, run without adding anything; `import-check.ts` says what it found.

import { importText, stemOf, type ImportResult } from "@meltemi/diagrams-import";
import {
  IMPORT_ACCEPT,
  LISTED_FINDINGS,
  LatestRun,
  PRECHECK_DELAY,
  PREVIEW_LIMIT,
  counts,
  describe,
  isMermaidLiveLink,
  lineSpan,
  listedFindings,
  mermaidLiveCode,
  newFilePath,
  precheck,
  proposedName,
  reason,
  type Precheck,
  type PrecheckState,
} from "./import-check.js";
import { messages } from "./messages/index.js";
import type { Playground } from "./shell.js";
import { announce, chooseFiles, download, field, h, icon, ICONS, openDialog } from "./ui.js";

/** The glyph of each state of the status region, in the canvas's 16 × 16 style. */
const STATE_ICONS: Readonly<Record<PrecheckState, string>> = {
  waiting: ICONS.import,
  complete: "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z|M5.4 8.2l1.8 1.8 3.4-3.8",
  partial: ICONS.problems,
  failed: "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z|M6 6l4 4|M10 6l-4 4",
};

/**
 * The Markdown report of an import, as the CLI's `--report` prints it, in the interface language;
 * the importer's values (formats, statuses, codes) and findings stay as it gives them.
 */
function importReport(name: string, result: ImportResult): string {
  const m = messages().import.report;
  const lines = [m.title(name), "", m.format(result.format, result.status), ""];
  for (const diagram of result.diagrams) {
    const coverage = result.coverage.find((c) => c.diagram === diagram.id);
    lines.push(m.diagram(diagram.id, diagram.type, diagram.source.kind, coverage));
  }
  if (result.findings.length > 0) {
    lines.push("", m.findings, "");
    for (const f of result.findings) {
      lines.push(m.finding(f.range.start.line, f.severity, f.code, f.message));
    }
  }
  return `${lines.join("\n")}\n`;
}

function reportFindings(result: ImportResult): HTMLUListElement {
  const m = messages().import;
  return h(
    "ul",
    { class: "import-findings" },
    ...result.findings
      .slice(0, 50)
      .map((f) =>
        h("li", { class: `is-${f.severity}` }, m.finding(f.range.start.line, f.message, f.code)),
      ),
  );
}

function showImportReport(name: string, path: string, result: ImportResult): void {
  const m = messages().import;
  const button = h("button", { type: "button", class: "button with-text" }, m.downloadReport);
  button.addEventListener("click", () => {
    download(`${name}.import.md`, importReport(name, result), "text/markdown");
  });
  openDialog(
    m.viewReport,
    [h("p", {}, m.importedInto(path, result.status)), reportFindings(result), button],
    [{ label: messages().dialog.close }],
    { wide: true },
  );
}

/** What an import asked of the dialog did: the path it added, or why it added nothing. */
export type ImportOutcome =
  | { readonly added: string; readonly result: ImportResult }
  | { readonly refused: "read-only" | "empty" }
  | { readonly refused: "nothing"; readonly result: ImportResult };

/**
 * Imports a source into a new file of the project and opens it: the path the name gives, or the
 * name proposed for the source as it is now when there is no name or it holds nothing a path can
 * keep; the importer is told the file's name when there is a file, and the dialog's name
 * otherwise. Adds nothing on a read-only page.
 */
export function importSource(
  playground: Playground,
  request: { readonly text: string; readonly name?: string; readonly fileName?: string },
): ImportOutcome {
  if (playground.studio.readOnly) return { refused: "read-only" };
  if (request.text.trim() === "") return { refused: "empty" };
  const proposed = proposedName(precheck(request.text, request.fileName), request.fileName);
  const path = newFilePath(request.name ?? "", proposed, (p) => playground.studio.host.has(p));
  const result = importText(request.text, {
    ...(request.fileName !== undefined ? { fileName: request.fileName } : {}),
    name: stemOf(path),
  });
  if (result.text === null) return { refused: "nothing", result };
  playground.studio.addFiles([[path, result.text]], path);
  playground.keepNow();
  const m = messages().import;
  const reportName = stemOf(path);
  playground.status(
    m.imported(String(result.format), path, result.status, result.findings.length),
    result.findings.length > 0
      ? { label: m.viewReport, run: () => showImportReport(reportName, path, result) }
      : undefined,
  );
  return { added: path, result };
}

/** Imports Mermaid, PlantUML or Markdown text into a new `.meltemi` file of the project. */
export function importDialog(playground: Playground): void {
  const m = messages().import;
  const source = h("textarea", {
    class: "import-source",
    rows: 12,
    spellcheck: "false",
    placeholder: m.placeholder,
  });
  const name = h("input", {
    type: "text",
    value: "imported",
    spellcheck: "false",
    autocomplete: "off",
  });
  const path = h("code", {}, "diagrams/imported.meltemi");
  const pathLine = h(
    "p",
    { class: "import-path", id: `import-path-${Math.random().toString(36).slice(2)}` },
    h("span", { class: "sr-only" }, `${m.newFile}: `),
    path,
  );
  name.setAttribute("aria-describedby", pathLine.id);

  // The status region: a state's glyph and words, the counts, and the findings by line. Focus
  // comes here when an import cannot be made, so it can be read at once.
  const stateIcon = h("span", { class: "import-state-icon" });
  const title = h("strong", { class: "import-state-title" });
  const detail = h("p", { class: "import-state-detail" });
  const list = h("ul", { class: "import-state-findings" });
  const status = h(
    "div",
    { class: "import-status", tabindex: "-1", "data-state": "waiting" },
    h("div", { class: "import-state-head" }, stateIcon, title),
    detail,
    list,
  );

  // The picture of what the import draws, in a frame that keeps its size.
  const image = h("img", { class: "import-picture", alt: "", hidden: true });
  const caption = h("span", { class: "import-preview-note" });
  const preview = h("div", { class: "import-preview", "data-preview": "none" }, image, caption);
  let pictureUrl: string | undefined;

  const chooseFile = h("button", { type: "button", class: "button with-text" }, m.chooseFile);
  let fileName: string | undefined;
  let nameTouched = false;
  let shown: PrecheckState | undefined;
  let found: Precheck = { state: "waiting" };
  const runner = new LatestRun(PRECHECK_DELAY);

  const has = (p: string) => playground.studio.host.has(p);
  const updatePath = () => {
    path.textContent = newFilePath(name.value, proposedName(found, fileName), has);
  };

  const selectLine = (line: number) => {
    const span = lineSpan(source.value, line);
    source.focus();
    source.setSelectionRange(span.start, span.end);
    const height = parseFloat(getComputedStyle(source).lineHeight) || 18;
    source.scrollTop = Math.max(0, (line - 3) * height);
  };

  /** Draws a state in the status region; says it once when it changes. */
  const showState = (state: PrecheckState, words: string, more: string, items: Node[] = []) => {
    status.dataset["state"] = state;
    stateIcon.replaceChildren(icon(STATE_ICONS[state]));
    title.textContent = words;
    detail.textContent = more;
    list.replaceChildren(...items);
    if (state !== shown) {
      if (shown !== undefined) announce(more ? `${words}. ${more}` : words);
      shown = state;
    }
    const unavailable = state === "waiting" || state === "failed" || playground.studio.readOnly;
    importButton?.setAttribute("aria-disabled", String(unavailable));
  };

  const findingItems = (result: ImportResult): Node[] => {
    const all = listedFindings(result);
    const items: Node[] = all.slice(0, LISTED_FINDINGS).map((f) => {
      const entry = h(
        "button",
        { type: "button", class: `import-finding is-${f.severity}`, title: f.code },
        m.line(f.range.start.line, f.message),
      );
      entry.addEventListener("click", () => selectLine(f.range.start.line));
      return h("li", {}, entry);
    });
    if (all.length > LISTED_FINDINGS) {
      items.push(h("li", { class: "import-more" }, m.more(all.length - LISTED_FINDINGS)));
    }
    return items;
  };

  const render = (next: Precheck) => {
    found = next;
    const result = next.result;
    if (next.state === "waiting" || !result) {
      showState("waiting", m.waiting, "");
    } else if (next.state === "failed") {
      const why = reason(result);
      showState("failed", m.failed, [why.message, ...why.hints].join(" "));
    } else {
      const { format, kinds } = describe(result);
      const { mapped, approximated, dropped } = counts(result);
      showState(
        next.state,
        next.state === "complete" ? m.complete(format, kinds) : m.partial(format, kinds),
        m.counts(mapped, approximated, dropped),
        findingItems(result),
      );
    }
    if (!nameTouched) name.value = proposedName(next, fileName);
    updatePath();
  };

  const showPreview = (state: "none" | "picture", note: string) => {
    preview.dataset["preview"] = state;
    caption.textContent = note;
    if (state === "none") {
      image.hidden = true;
      image.removeAttribute("src");
      image.alt = "";
      if (pictureUrl) URL.revokeObjectURL(pictureUrl);
      pictureUrl = undefined;
    }
  };

  const drawPreview = async (text: string, current: () => boolean) => {
    const sheet = found.result?.text;
    if (found.state === "waiting" || found.state === "failed" || !sheet) {
      showPreview("none", found.state === "waiting" ? "" : m.noPreview);
      return;
    }
    if (text.length > PREVIEW_LIMIT) {
      showPreview("none", m.previewSkipped);
      return;
    }
    const drawn = await playground.studio.previewSheet(sheet).catch(() => undefined);
    if (!current()) return;
    if (!drawn) {
      showPreview("none", m.noPreview);
      return;
    }
    const url = URL.createObjectURL(new Blob([drawn.svg], { type: "image/svg+xml" }));
    const old = pictureUrl;
    pictureUrl = url;
    image.src = url;
    image.alt = m.preview(drawn.id);
    image.hidden = false;
    if (old) URL.revokeObjectURL(old);
    showPreview("picture", drawn.diagrams > 1 ? m.previewMore(drawn.diagrams - 1) : "");
  };

  /** Prechecks the source as it is: at once after a paste, a drop or a file, else after typing. */
  const check = (now: boolean) =>
    runner.schedule(async (current) => {
      let text = source.value;
      if (isMermaidLiveLink(text)) {
        const code = await mermaidLiveCode(text);
        if (!current()) return;
        if (code === undefined) {
          found = { state: "failed" };
          showState("failed", m.failed, m.linkUnreadable);
          showPreview("none", m.noPreview);
          updatePath();
          return;
        }
        source.value = code;
        fileName = undefined;
        text = code;
      }
      render(precheck(text, fileName));
      await drawPreview(text, current);
    }, now);

  /** Reads a chosen or dropped file into the source, or says which files the dialog reads. */
  const readFile = async (file: File) => {
    const extensions = IMPORT_ACCEPT.split(",");
    const dot = file.name.lastIndexOf(".");
    const extension = dot >= 0 ? file.name.slice(dot).toLowerCase() : "";
    if (!extensions.includes(extension)) {
      runner.cancel();
      found = { state: "failed" };
      showState("failed", m.failed, m.readsOnly(extensions.join(", ")));
      showPreview("none", m.noPreview);
      return;
    }
    source.value = await file.text();
    fileName = file.name;
    check(true);
  };

  chooseFile.addEventListener("click", async () => {
    const [file] = await chooseFiles(IMPORT_ACCEPT, false);
    if (file) await readFile(file);
  });
  source.addEventListener("input", (e) => {
    const kind = (e as InputEvent).inputType;
    const whole = kind === "insertFromPaste" || kind === "insertFromDrop";
    // A pasted source is not the chosen file any more.
    if (kind === "insertFromPaste" || source.value === "") fileName = undefined;
    check(whole || source.value.trim() === "");
  });
  name.addEventListener("input", () => {
    nameTouched = true;
    updatePath();
  });

  let added = false;
  const run = () => {
    if (added) return true;
    // A name the person did not type follows the source as it is now, checked or not yet.
    const outcome = importSource(playground, {
      text: source.value,
      ...(nameTouched ? { name: name.value } : {}),
      ...(fileName !== undefined ? { fileName } : {}),
    });
    if ("added" in outcome) {
      added = true;
      return true;
    }
    // Nothing added: the status region says why, and takes focus so that it is read.
    runner.cancel();
    if (outcome.refused === "read-only") {
      showState("failed", m.failed, messages().viewing.readOnly);
    } else if (outcome.refused === "empty") {
      showState("waiting", m.waiting, m.empty);
    } else if ("result" in outcome) {
      render({ state: "failed", result: outcome.result });
      showPreview("none", m.noPreview);
    }
    status.focus();
    return false;
  };

  const dialog = openDialog(
    m.title,
    [
      h(
        "div",
        { class: "import-grid" },
        h(
          "div",
          { class: "import-input" },
          field(m.source, source, m.sourceHint),
          h("div", { class: "row" }, chooseFile),
        ),
        h("div", { class: "import-check" }, status, preview, field(m.name, name), pathLine),
      ),
    ],
    [{ label: messages().dialog.close }, { label: m.import, primary: true, run }],
    { wide: true, kind: "import" },
  );
  const importButton = dialog.querySelector<HTMLButtonElement>(".dialog-actions .primary");
  showState("waiting", m.waiting, "");

  // A file dropped anywhere on the dialog is read as a chosen one.
  dialog.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types.includes("Files")) {
      e.preventDefault();
      dialog.classList.add("dropping");
    }
  });
  dialog.addEventListener("dragleave", (e) => {
    if (e.target === dialog) dialog.classList.remove("dropping");
  });
  dialog.addEventListener("drop", (e) => {
    const file = e.dataTransfer?.files[0];
    dialog.classList.remove("dropping");
    if (!file) return;
    e.preventDefault();
    void readFile(file);
  });
  dialog.addEventListener("close", () => {
    runner.cancel();
    if (pictureUrl) URL.revokeObjectURL(pictureUrl);
  });
  source.focus();
}
