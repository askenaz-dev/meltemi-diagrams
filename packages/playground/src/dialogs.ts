import { getLocale } from "@meltemi/diagrams-i18n";
import { agentSetupHref, docsUrl } from "./docs.js";
import { isImagePath, isTextPath } from "./files.js";
import { markdown } from "./code/markdown.js";
import { messages } from "./messages/index.js";
import type { Playground } from "./shell.js";
import { SHARE_LIMITS, encodeShare, shareLink } from "./share.js";
import { announce, field, h, openDialog } from "./ui.js";

/** Asks a yes-or-no question; resolves true when the person confirms. */
export function confirmDialog(title: string, message: string, confirm: string): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = openDialog(
      title,
      [h("p", {}, message)],
      [
        { label: messages().dialog.cancel },
        { label: confirm, primary: true, run: () => void (answer = true) },
      ],
    );
    dialog.addEventListener("close", () => resolve(answer));
  });
}

/** Asks for a name; `check` returns why a value is refused. */
export function promptName(
  title: string,
  label: string,
  initial: string,
  check: (value: string) => string | undefined,
): Promise<string | undefined> {
  return new Promise((resolve) => {
    let answer: string | undefined;
    const input = h("input", {
      type: "text",
      value: initial,
      spellcheck: "false",
      autocomplete: "off",
    });
    const problem = h("p", { class: "field-problem", role: "alert" });
    const accept = () => {
      const reason = check(input.value.trim());
      problem.textContent = reason ?? "";
      if (reason) return false;
      answer = input.value.trim();
      return true;
    };
    const m = messages().dialog;
    const dialog = openDialog(
      title,
      [field(label, input), problem],
      [{ label: m.cancel }, { label: m.ok, primary: true, run: accept }],
    );
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (accept()) dialog.close();
      }
    });
    const dot = initial.lastIndexOf(".");
    const slash = initial.lastIndexOf("/");
    input.focus();
    input.setSelectionRange(slash + 1, dot > slash ? dot : initial.length);
    dialog.addEventListener("close", () => resolve(answer));
  });
}

// Import --------------------------------------------------------------------------------------

export { importDialog } from "./import-dialog.js";

// Share ---------------------------------------------------------------------------------------

/** Makes a link that carries the project and copies it. */
export async function shareDialog(playground: Playground): Promise<void> {
  const files: Record<string, string> = {};
  const left: string[] = [];
  for (const [path, content] of playground.files()) {
    if (typeof content === "string" && isTextPath(path)) files[path] = content;
    else left.push(path);
  }
  const value = await encodeShare({ open: playground.studio.open, files });
  const link = shareLink(playground.options.page, value);
  const m = messages().share;
  const box = h("input", {
    type: "text",
    value: link,
    readonly: true,
    class: "share-link",
    "aria-label": m.linkLabel,
  });
  const size = link.length;
  const notes = [h("p", {}, m.holds(Object.keys(files).length, size))];
  if (left.length > 0) notes.push(h("p", { class: "field-hint" }, m.images(left)));
  if (size > SHARE_LIMITS.warn) notes.push(h("p", { class: "field-problem" }, m.long));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      announce(m.copied);
      playground.status(m.copiedStatus);
    } catch {
      box.select();
      playground.status(m.selectIt);
      return false;
    }
    return true;
  };
  // A live session needs the project in an account: the way there is offered (`live-sessions`).
  const live = messages().cloud.live.anonymous;
  const session = playground.options.session;
  const toLive =
    playground.cloud !== undefined
      ? h("button", { type: "button", class: "button with-text" }, live.save)
      : session.kind !== "cookie" && session.kind !== "local"
        ? h("a", { class: "button with-text", href: session.signIn }, live.signIn)
        : undefined;
  const liveNote = h(
    "div",
    { class: "share-live-note" },
    h("p", { class: "field-hint" }, live.text),
    ...(toLive ? [toLive] : []),
  );
  const dialog = openDialog(
    m.title,
    [...notes, field(m.link, box), liveNote],
    [{ label: messages().dialog.close }, { label: m.copy, primary: true, run: copy }],
  );
  if (toLive instanceof HTMLButtonElement) {
    toLive.addEventListener("click", () => {
      dialog.close();
      // The switcher's panel saves this project to the person's account, and opens it there.
      playground.explorer.switcher.open();
    });
  }
  box.focus();
  box.select();
}

// About and continuing locally ----------------------------------------------------------------

export function aboutDialog(playground: Playground): void {
  const m = messages().about;
  const list = h("ul", { class: "notices" }, h("li", {}, m.loading));
  void fetch("notices.json", { credentials: "same-origin" })
    .then((r) => r.json() as Promise<{ name: string; version: string; license: string }[]>)
    .then((packages) =>
      list.replaceChildren(
        ...packages.map((p) =>
          h("li", {}, h("strong", {}, p.name), ` ${p.version} · ${p.license}`),
        ),
      ),
    )
    .catch(() => list.replaceChildren(h("li", {}, m.unreadable)));
  openDialog(m.title, [
    markdown(
      playground.session.kind === "local"
        ? messages().localWorkspace.about(playground.options.version)
        : m.text(playground.options.version),
    ),
    list,
    h("p", {}, h("a", { href: "NOTICES.md", target: "_blank", rel: "noopener" }, m.notices)),
    // The documentation, and the agent setup page beside the playground, in the interface's
    // language (decision 0063).
    h(
      "p",
      {},
      h("a", { href: docsUrl("overview", getLocale()), target: "_blank", rel: "noopener" }, m.docs),
    ),
    h(
      "p",
      {},
      h(
        "a",
        {
          href: agentSetupHref(playground.session.kind === "local", m.agentsPage),
          target: "_blank",
          rel: "noopener",
        },
        m.agents,
      ),
    ),
  ]);
}

export function continueDialog(playground: Playground): void {
  const m = messages().continue;
  const name = (playground.files().has("project.json") ? "project" : "diagrams").replace(
    /\W/g,
    "-",
  );
  const commands = [
    [m.install, "npm install --global @meltemi/diagrams-cli"],
    [m.validate, `meltemi-diagrams validate ${name}`],
    [m.export, `meltemi-diagrams export ${name}`],
    [m.catalog, `meltemi-diagrams build catalog ${name}`],
    [m.init, "meltemi-diagrams init my-project --template purchase"],
    [m.skill, "meltemi-diagrams skill install"],
  ];
  const download = h("button", { type: "button", class: "button primary with-text" }, m.download);
  download.addEventListener("click", () => {
    void import("./exports/files.js").then((files) => files.downloadProject(playground));
  });
  openDialog(m.title, [
    h("p", {}, m.text(name)),
    download,
    h(
      "dl",
      { class: "commands" },
      ...commands.flatMap(([label, text]) => [
        h("dt", {}, label!),
        h("dd", {}, h("code", {}, text!)),
      ]),
    ),
  ]);
}

/** Whether a file chosen by the person is one the playground opens. */
export function openable(name: string): boolean {
  return name.endsWith(".zip") || isTextPath(name) || isImagePath(name);
}
