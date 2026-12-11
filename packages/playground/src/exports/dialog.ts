import {
  MAX_PIXELS,
  VIDEO_DEFAULTS,
  exportFileName,
  produceExport,
  profileRequest,
  type DocumentAnalysis,
  type ExportContext,
  type ExportRequest,
  type WritableFormat,
} from "@meltemi/diagrams-editor";
import { LOCALES, isLocale, type Locale } from "@meltemi/diagrams-i18n";
import {
  BUILT_IN_THEMES,
  THEME_COLOR_TOKENS,
  isSafeUrl,
  type ExportProfile,
  type StoryDefinition,
} from "@meltemi/diagrams-model";
import {
  defaultMotionDuration,
  motionDuration,
  motionLoop,
  motionOptions,
  parseTime,
  planMotion,
  storyTimeline,
} from "@meltemi/diagrams-motion";
import type { FontPolicy } from "@meltemi/diagrams-render";
import { donationLink } from "../cloud/support.js";
import { LatestRun } from "../import-check.js";
import { LANGUAGE_NAMES } from "../language.js";
import { messages } from "../messages/index.js";
import type { Playground } from "../shell.js";
import { announce, download, field, h, icon, openDialog, select } from "../ui.js";
import { brandingControl } from "./branding.js";
import { downloadCatalog, stemOf } from "./files.js";
import { printPicture } from "./print.js";
import { pngOf } from "./raster.js";
import { browserStorage, readRemembered, writeRemembered } from "./remember.js";
import { VideoCancelled, recordVideo, videoSupport } from "./video.js";
import { writeZip } from "../zip.js";

const encoder = new TextEncoder();

/** A padlock and two sheets, in the canvas's 16 × 16 style. */
const LOCK = "M4.5 7.5h7v6h-7z|M6 7.5V5.5a2 2 0 0 1 4 0v2";
const COPY = "M5.5 5.5h7v8h-7z|M3.5 10.5v-8h7";

const VIDEO = new Set<WritableFormat>(["gif", "webm", "mp4"]);
const TYPES: Readonly<Record<string, string>> = {
  svg: "image/svg+xml",
  html: "text/html;charset=utf-8",
};

/**
 * What an export did: whether it was made (downloaded, or shown in the print dialog), and what to
 * tell the person. Callers decide by the flag, never by the words, which are in their language.
 */
export interface Outcome {
  readonly ok: boolean;
  readonly message: string;
}

const failed = (message: string): Outcome => ({ ok: false, message });

let playerScript: Promise<string> | undefined;

/** The player runtime written into HTML exports and video frames, fetched once. */
function player(): Promise<string> {
  playerScript ??= fetch("assets/player.js", { credentials: "same-origin" }).then((r) => {
    if (!r.ok) throw new Error(messages().exports.playerUnreadable);
    return r.text();
  });
  return playerScript;
}

/** What an export needs of the open file, with the studio's current compiler. */
function exportContext(playground: Playground, script: string): ExportContext | undefined {
  const studio = playground.studio;
  if (!studio.open.endsWith(".meltemi")) return undefined;
  const projects = studio.projects;
  const absolute = studio.absolute(studio.open);
  const workspace = projects.forFile(absolute);
  const file = workspace.file(absolute);
  if (!file) return undefined;
  return {
    file,
    workspace,
    projects,
    playerScript: () => script,
    report: () => undefined,
    printed: new Set(),
  };
}

/**
 * The language of the words exports add, as the open file's project sets it (`locale` in
 * project.json), else English: what the dialog's language starts from.
 */
function projectLocale(playground: Playground): Locale {
  const studio = playground.studio;
  return studio.projects.contentLocale(studio.projects.forFile(studio.absolute(studio.open)));
}

type Built = { request: ExportRequest; name: string } | string;

/**
 * Produces an export with every font and icon it reads, and writes it: a download, the print
 * dialog, or a recorded video.
 */
async function run(
  playground: Playground,
  build: (context: ExportContext) => Built,
  progress?: { bar: HTMLProgressElement; text: HTMLElement; signal: AbortSignal },
): Promise<Outcome> {
  const m = messages().exports;
  const script = await player();
  const produced = await playground.studio.settled(
    ():
      | { readonly ok: false; readonly problem: string }
      | {
          readonly ok: true;
          readonly built: Exclude<Built, string>;
          readonly output: ReturnType<typeof produceExport>;
          readonly notices: readonly string[];
        } => {
      const context = exportContext(playground, script);
      if (!context) return { ok: false, problem: m.openSource };
      const built = build(context);
      if (typeof built === "string") return { ok: false, problem: built };
      // The browser's encoders have no alpha: a transparent WebM takes the theme's background
      // here, and the command line keeps the transparency.
      if (built.request.format === "webm" && built.request.background === "transparent") {
        const request = { ...built.request, background: null };
        return {
          ok: true,
          built: { ...built, request },
          output: produceExport(context, request),
          notices: [m.webmBackground],
        };
      }
      return { ok: true, built, output: produceExport(context, built.request), notices: [] };
    },
  );
  if (!produced.ok) return failed(produced.problem);
  const { built, output } = produced;
  if ("problem" in output) return failed(output.problem);
  const name = built.name;
  // What the export chose because nothing said (a duration, a background, a size) follows.
  const unbranded = built.request.branding === "none" ? [m.unbrandedNotice] : [];
  const told = (message: string) =>
    [message, ...produced.notices, ...(output.notices ?? []), ...unbranded].join(" ");
  if ("text" in output) {
    download(name, output.text, TYPES[built.request.format] ?? "text/plain");
    const stories = output.stories;
    return {
      ok: true,
      message: told(
        stories && stories.length > 1 ? m.downloadedStories(name, stories) : m.downloaded(name),
      ),
    };
  }
  if ("job" in output) {
    if (output.job.kind === "png") {
      download(name, (await pngOf(output.job)) as Uint8Array<ArrayBuffer>, "image/png");
      return { ok: true, message: told(m.downloaded(name)) };
    }
    await printPicture(output.job);
    const pages = output.job.pages?.length;
    return {
      ok: true,
      message: told(pages !== undefined ? m.printingScenes(name, pages) : m.printing(name)),
    };
  }
  const controller = progress ?? {
    bar: h("progress"),
    text: h("span"),
    signal: new AbortController().signal,
  };
  // A picture of every scene, in one archive: SVG texts at once, PNGs drawn one by one.
  if ("texts" in output || "jobs" in output) {
    const entries: { path: string; data: Uint8Array }[] = [];
    if ("texts" in output) {
      for (const still of output.texts) {
        entries.push({ path: still.name, data: encoder.encode(still.output) });
      }
    } else {
      const total = output.jobs.length;
      controller.bar.max = total;
      for (const [i, still] of output.jobs.entries()) {
        if (controller.signal.aborted) return failed(m.cancelled);
        controller.bar.value = i;
        controller.text.textContent = m.picture(i + 1, total);
        entries.push({ path: still.name, data: await pngOf(still.output) });
      }
      if (controller.signal.aborted) return failed(m.cancelled);
      controller.bar.value = total;
    }
    download(name, (await writeZip(entries)) as Uint8Array<ArrayBuffer>, "application/zip");
    return { ok: true, message: told(m.downloadedScenes(name, entries.length)) };
  }
  try {
    const video = await recordVideo(
      output.video,
      output.document,
      (done, total) => {
        controller.bar.max = total;
        controller.bar.value = done;
        controller.text.textContent = m.frame(done, total);
      },
      controller.signal,
      `Meltemi Diagrams ${playground.options.version}`,
    );
    download(name, video.data as Uint8Array<ArrayBuffer>, video.type);
    return {
      ok: true,
      message: told(
        m.downloadedVideo(name, output.video.width, output.video.height, output.video.fps),
      ),
    };
  } catch (error) {
    if (error instanceof VideoCancelled) return failed(m.cancelled);
    return failed(error instanceof Error ? error.message : String(error));
  }
}

/** Opens the HTML chooser, preselecting the timeline's story when supplied. */
export async function writePlayer(
  playground: Playground,
  story: string | undefined,
): Promise<void> {
  openExportDialog(playground, {
    format: "html",
    ...(story !== undefined ? { target: `story:${story}` } : {}),
  });
}

function baseRequest(target: ExportRequest["target"], format: WritableFormat): ExportRequest {
  return {
    target,
    format,
    theme: null,
    fonts: "embedded",
    motion: "static",
    at: null,
    scenario: undefined,
    scale: 2,
    size: null,
    background: null,
    link: null,
    embed: false,
    autoplay: false,
    loop: false,
    fps: null,
    durationMs: null,
    out: null,
  };
}

/** `1920x1080` within the capture's limits. */
function readSize(value: string): { width: number; height: number } | undefined {
  const match = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(value.trim());
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  const fits = (n: number) => n >= 16 && n <= MAX_PIXELS;
  return fits(width) && fits(height) ? { width, height } : undefined;
}

/** `transparent`, a token as `@name`, or a CSS colour. */
function readBackground(value: string): string | undefined {
  if (value === "transparent") return value;
  if ((THEME_COLOR_TOKENS as readonly string[]).includes(value)) return `@${value}`;
  return /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/-]+\)|[a-z]+)$/i.test(value) ? value : undefined;
}

/** A length as the Duration field takes it: `6s`, `2.3s`. */
const asField = (ms: number) => `${Math.round(ms / 100) / 10}s`;

/**
 * What an empty Duration field gives a video, as its placeholder: the story's length, the end of
 * finite effects, one loop of endless ones, or the second of a diagram without moving effects.
 */
function durationShown(
  story: StoryDefinition | undefined,
  view: DocumentAnalysis["diagrams"][number] | undefined,
): string {
  const m = messages().exports;
  if (story) return m.durationStory(asField(storyTimeline(story).durationMs));
  const scene = view?.layout?.scene;
  if (!view || !scene) return m.durationPlaceholder;
  const plan = planMotion(view.diagram, scene, motionOptions(view.layout!.theme));
  const finite = motionDuration(plan);
  if (finite) return m.durationFinite(asField(finite));
  const ms = defaultMotionDuration(plan);
  if (plan.effects.length === 0) return m.durationStill(asField(ms));
  return motionLoop(plan) !== null ? m.durationLoop(asField(ms)) : m.durationLongest(asField(ms));
}

/** The formats in the three groups the dialog shows them in. */
const FORMAT_GROUPS: readonly {
  readonly group: "picture" | "page" | "video";
  readonly formats: readonly WritableFormat[];
}[] = [
  { group: "picture", formats: ["svg", "png", "pdf"] },
  { group: "page", formats: ["html"] },
  { group: "video", formats: ["gif", "webm", "mp4"] },
];
const PICTURES = new Set<WritableFormat>(["svg", "png", "pdf"]);
/** The options in **More options**, closed at first. */
const MORE = ["at", "link", "size", "fps"] as const;
/** How long the preview waits after a change before it draws again. */
const PREVIEW_DELAY = 150;

let dialogs = 0;

/** The width and height an SVG text declares, as numbers. */
function svgSize(svg: string): { width: number; height: number } | undefined {
  const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  const width = Number(/\bwidth="([\d.]+)"/.exec(root)?.[1]);
  const height = Number(/\bheight="([\d.]+)"/.exec(root)?.[1]);
  return width > 0 && height > 0
    ? { width: Math.round(width), height: Math.round(height) }
    : undefined;
}

/** Whether this browser can put a picture on the clipboard. */
function canCopyImages(): boolean {
  return typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
}

/** The values typed in the dialog's text fields, read, or the field that is wrong and why. */
type FieldValues = {
  at?: number;
  scale?: number;
  size?: { width: number; height: number };
  background?: string;
  link?: string;
  fps?: number;
  durationMs?: number;
};
type FieldsRead =
  | { readonly ok: true; readonly values: FieldValues }
  | { readonly ok: false; readonly field: string; readonly message: string };

/**
 * Opens the export dialog on the open file: a preview of the picture beside the options, the
 * formats in three groups, the less used options in a disclosure, and the file's profiles and the
 * project's catalog in views of their own. Its language is the one of the words the exports add,
 * from the project's `locale`, else English.
 */
export function openExportDialog(
  playground: Playground,
  preset: {
    format?: WritableFormat;
    /** `story:<id>` or `diagram:<id>`, as the target list names them. */
    target?: string;
    /** Checks **One picture per scene**, as the timeline's **Export scenes** asks. */
    scenes?: boolean;
  } = {},
): void {
  const m = messages().exports;
  const analysis = playground.studio.document();
  if (!analysis) {
    playground.status(m.openSource);
    return;
  }
  const document = analysis.compilation.document;
  const diagrams = analysis.diagrams.filter((d) => d.layout?.scene);
  const stories = document.stories;
  if (diagrams.length === 0 && stories.length === 0) {
    playground.status(m.nothingToDraw);
    return;
  }
  const unique = ++dialogs;
  const storage = browserStorage();
  const remembered = readRemembered(storage);
  const current = playground.studio.session.current;
  const targets = [
    ...diagrams.map((d) => ({ value: `diagram:${d.id}`, label: m.diagram(d.id, d.title) })),
    ...stories.map((s) => ({ value: `story:${s.id}`, label: m.story(s.id, s.title) })),
    // Every story of the file in one player, as `--stories` writes it.
    ...(stories.length > 1 ? [{ value: "stories", label: m.everyStory(stories.length) }] : []),
  ];
  const what = select(
    targets,
    preset.target !== undefined && targets.some((t) => t.value === preset.target)
      ? preset.target
      : diagrams.some((d) => d.id === current)
        ? `diagram:${current}`
        : targets[0]!.value,
  );

  // The formats: one group of options in three labelled clusters, moved through with the arrows.
  let chosen: WritableFormat = preset.format ?? remembered.format ?? "svg";
  const formatLabel = h(
    "span",
    { class: "field-label", id: `export-format-label-${unique}` },
    m.format,
  );
  const formatInputs = new Map<WritableFormat, HTMLInputElement>();
  const formatOptions = new Map<WritableFormat, HTMLLabelElement>();
  const formatGroup = h("div", {
    class: "format-groups",
    role: "radiogroup",
    "aria-labelledby": formatLabel.id,
  });
  for (const { group, formats } of FORMAT_GROUPS) {
    const cluster = h("div", {
      class: "segmented",
      role: "group",
      "aria-label": m.formatGroups[group],
    });
    for (const value of formats) {
      const input = h("input", {
        type: "radio",
        name: `export-format-${unique}`,
        value,
        class: "segmented-input",
        "aria-label": m.formatNames[value],
      });
      input.checked = value === chosen;
      input.addEventListener("change", () => {
        if (!input.checked) return;
        chosen = value;
        show();
      });
      const option = h(
        "label",
        { class: "segmented-option", title: m.formats[value], "data-format": value },
        input,
        h("span", { "aria-hidden": "true" }, m.formatNames[value]),
      );
      formatInputs.set(value, input);
      formatOptions.set(value, option);
      cluster.append(option);
    }
    formatGroup.append(
      h(
        "div",
        { class: "format-cluster" },
        h("span", { class: "format-cluster-label", "aria-hidden": "true" }, m.formatGroups[group]),
        cluster,
      ),
    );
  }
  const choose = (value: WritableFormat) => {
    chosen = value;
    formatInputs.get(value)!.checked = true;
  };

  const themes = [...new Set([...BUILT_IN_THEMES, ...analysis.themes.map((t) => t.id)])];
  const theme = select(
    [{ value: "", label: m.ownTheme }, ...themes.map((t) => ({ value: t, label: t }))],
    "",
  );
  // Each language is listed by its own name.
  const language = select(
    LOCALES.map((locale) => ({ value: locale, label: LANGUAGE_NAMES[locale] })),
    projectLocale(playground),
  );
  for (const option of language.options) option.lang = option.value;
  const locale = (): Locale => (isLocale(language.value) ? language.value : "en");
  const scenario = select([{ value: "", label: m.everyMessage }]);
  const fonts = select(
    [
      { value: "embedded", label: m.fontPolicies.embedded },
      { value: "outlined", label: m.fontPolicies.outlined },
      { value: "system", label: m.fontPolicies.system },
    ],
    remembered.fonts ?? "embedded",
  );
  const motion = select(
    [
      { value: "static", label: m.motions.static },
      { value: "animated", label: m.motions.animated },
    ],
    remembered.motion ?? "static",
  );
  const at = h("input", { type: "text", placeholder: m.atPlaceholder, spellcheck: "false" });
  const scale = h("input", {
    type: "number",
    min: 1,
    max: 8,
    step: 1,
    value: remembered.scale ?? 2,
  });
  const size = h("input", { type: "text", placeholder: m.sizePlaceholder, spellcheck: "false" });
  const link = h("input", { type: "url", placeholder: "https://…", spellcheck: "false" });
  const embed = h("input", { type: "checkbox" });
  // Unchecked at each opening, unless the timeline's Export scenes opened the dialog.
  const scenes = h("input", { type: "checkbox", id: `export-scenes-${unique}` });
  scenes.checked = preset.scenes === true;
  const autoplay = h("input", { type: "checkbox" });
  const loop = h("input", { type: "checkbox" });
  const player = remembered.player;
  const playerHeading = h("input", { type: "checkbox", id: `export-player-heading-${unique}` });
  const playerSummary = h("input", { type: "checkbox", id: `export-player-summary-${unique}` });
  const playerDetails = h("input", { type: "checkbox", id: `export-player-details-${unique}` });
  const playerControls = h("input", { type: "checkbox", id: `export-player-controls-${unique}` });
  playerHeading.checked = player?.heading ?? false;
  playerSummary.checked = player?.summary ?? false;
  playerDetails.checked = player?.details ?? false;
  playerControls.checked = player?.controls ?? true;
  const fps = h("input", { type: "number", min: 1, max: 60, step: 1, placeholder: "30 (GIF 15)" });
  const duration = h("input", {
    type: "text",
    placeholder: m.durationPlaceholder,
    spellcheck: "false",
  });
  const check = (label: string, input: HTMLInputElement, hint?: string) => {
    const box = h("label", { class: "check" }, input, h("span", {}, label));
    if (!hint) return box;
    const note = h("span", { class: "field-hint", id: `${input.id}-hint` }, hint);
    input.setAttribute("aria-describedby", note.id);
    return h("div", { class: "field" }, box, note);
  };

  // The background: the theme's, transparent, or a colour or a token typed in.
  const backgroundLabel = h(
    "span",
    { class: "field-label", id: `export-background-label-${unique}` },
    m.background,
  );
  const backgroundChoices = new Map<"theme" | "transparent" | "custom", HTMLInputElement>();
  const backgroundGroup = h("div", {
    class: "segmented",
    role: "radiogroup",
    "aria-labelledby": backgroundLabel.id,
  });
  for (const value of ["theme", "transparent", "custom"] as const) {
    const input = h("input", {
      type: "radio",
      name: `export-background-${unique}`,
      value,
      class: "segmented-input",
      "aria-label": m.backgrounds[value],
    });
    input.checked = value === "theme";
    backgroundChoices.set(value, input);
    backgroundGroup.append(
      h(
        "label",
        { class: "segmented-option" },
        input,
        h("span", { "aria-hidden": "true" }, m.backgrounds[value]),
      ),
    );
  }
  const background = h("input", {
    type: "text",
    placeholder: m.customPlaceholder,
    spellcheck: "false",
    "aria-label": m.customBackground,
    hidden: true,
  });
  const backgroundChoice = () =>
    [...backgroundChoices].find(([, input]) => input.checked)?.[0] ?? "theme";

  const rows: Record<string, HTMLElement> = {
    scenario: field(m.scenario, scenario),
    fonts: field(m.fonts, fonts),
    motion: field(m.effects, motion),
    scale: field(m.scale, scale, m.scaleHint),
    duration: field(m.duration, duration),
    background: h(
      "div",
      { class: "field export-background" },
      backgroundLabel,
      backgroundGroup,
      background,
    ),
    scenes: check(m.scenes, scenes, m.scenesHint),
    embed: check(m.embed, embed),
    autoplay: check(m.autoplay, autoplay),
    loop: check(m.loop, loop),
    playerHeading: check(m.playerHeading, playerHeading),
    playerSummary: check(m.playerSummary, playerSummary),
    playerDetails: check(m.playerDetails, playerDetails, m.playerDetailsHint),
    playerControls: check(m.playerControls, playerControls),
    at: field(m.instant, at, m.instantHint),
    link: field(m.link, link, m.linkHint),
    size: field(m.size, size, m.sizeHint),
    fps: field(m.fps, fps),
  };
  /** The text field of each row, which a refused value focuses. */
  const inputs: Record<string, HTMLInputElement> = {
    at,
    scale,
    size,
    background,
    link,
    fps,
    duration,
  };
  // A problem of a field is said beside it, until it is changed.
  const problems = new Map<string, HTMLElement>();
  for (const [name, input] of Object.entries(inputs)) {
    const note = h("span", { class: "field-problem", role: "alert" });
    rows[name]!.append(note);
    problems.set(name, note);
    input.addEventListener("input", () => {
      note.textContent = "";
      countMore();
      refresh();
    });
  }
  const moreSummary = h("summary", {}, m.more);
  const more = h(
    "details",
    { class: "export-more" },
    moreSummary,
    h("div", { class: "export-options" }, ...MORE.map((name) => rows[name]!)),
  );
  more.open = remembered.more ?? false;
  /** The count of what is typed in **More options**, in its summary. */
  const countMore = () => {
    const changed = MORE.filter(
      (name) => !rows[name]!.hidden && inputs[name]!.value.trim() !== "",
    ).length;
    moreSummary.textContent = changed > 0 ? m.moreChanged(changed) : m.more;
  };

  // The side: the preview of the picture, its size, the branding and the language.
  const picture = h("img", { class: "export-picture", alt: m.previewLabel, hidden: true });
  const pictureNote = h("p", { class: "export-preview-note" });
  const previewBox = h(
    "div",
    { class: "export-preview", "data-preview": "none" },
    picture,
    pictureNote,
  );
  const sizeLine = h("p", { class: "export-size", "aria-live": "polite" });
  let pictureUrl: string | undefined;
  const session = playground.session;
  const control = brandingControl(session);
  const branding = h("input", {
    type: "checkbox",
    role: "switch",
    class: "switch-input",
    id: `export-branding-${unique}`,
  });
  branding.checked = true;
  const brandingNote = h("p", {
    class: "field-hint export-branding-note",
    id: `export-branding-note-${unique}`,
  });
  branding.setAttribute("aria-describedby", brandingNote.id);
  const brandingSwitch = h(
    "label",
    { class: "switch export-branding-switch" },
    branding,
    h("span", { class: "switch-track", "aria-hidden": "true" }),
    h("span", {}, m.branding),
  );
  if (control.kind === "open") {
    brandingNote.textContent = m.brandingHint;
  } else {
    branding.disabled = true;
    brandingSwitch.classList.add("locked");
    brandingSwitch.append(
      h("span", { class: "export-lock", "aria-hidden": "true" }, icon(LOCK)),
      h("span", { class: "sr-only" }, ` (${m.locked})`),
    );
    if (control.way === "donate") {
      // The sponsors page, in a new tab, described by what a donation does.
      const hint = h(
        "span",
        { class: "field-hint", id: `export-donation-hint-${unique}` },
        m.donateHint,
      );
      const link = donationLink({ url: control.url }, m.donate, m.newTab);
      link.setAttribute("aria-describedby", hint.id);
      brandingNote.append(link, " ", hint);
      brandingNote.dataset["donation"] = "";
    } else if (control.way === "sign-in") {
      brandingNote.append(h("a", { href: control.url, class: "export-sign-in" }, m.brandingSignIn));
    } else {
      brandingNote.textContent = m.brandingAdministrator;
    }
  }
  /** Whether the export leaves out the strip: only where the switch works and is off. */
  const unbranded = () => control.kind === "open" && !branding.checked;
  branding.addEventListener("change", () => refresh());

  const support = h("p", { class: "field-hint export-support", role: "status" });
  const problem = h("p", { class: "field-problem", role: "alert" });
  const bar = h("progress", { max: 1, value: 0, hidden: true });
  const progressText = h("span", { class: "field-hint" });
  let abort: AbortController | undefined;
  /** Why the chosen format cannot be made here, when it cannot. */
  let unavailable: string | undefined;

  const show = () => {
    // Every story goes into one HTML player: the other formats stay listed, unavailable.
    const every = what.value === "stories";
    if (every && chosen !== "html") choose("html");
    for (const [value, option] of formatOptions) {
      const off = every && value !== "html";
      option.classList.toggle("unavailable", off);
      option.title = off ? m.everyStoryOnly : m.formats[value];
    }
    const f = chosen;
    const story = what.value.startsWith("story:");
    const diagram = diagrams.find((d) => `diagram:${d.id}` === what.value);
    const visible = new Set<string>();
    if (f === "svg")
      ["fonts", "at", "background", "link", ...(story ? [] : ["motion"])].forEach((r) =>
        visible.add(r),
      );
    if (f === "png") ["at", "scale", "size", "background"].forEach((r) => visible.add(r));
    if (f === "pdf") ["at", "size", "background", "link"].forEach((r) => visible.add(r));
    if (f === "html")
      [
        "fonts",
        "embed",
        "autoplay",
        "loop",
        "playerHeading",
        "playerSummary",
        "playerDetails",
        "playerControls",
      ].forEach((r) => visible.add(r));
    if (VIDEO.has(f)) ["size", "background", "fps", "duration"].forEach((r) => visible.add(r));
    // A story's picture of every scene's final state: no instant to choose then.
    if (story && (f === "svg" || f === "png" || f === "pdf")) {
      visible.add("scenes");
      if (scenes.checked) visible.delete("at");
    }
    const scenarios = diagram?.diagram.type === "sequence" ? diagram.diagram.scenarios : [];
    if (scenarios.length > 0 && !story && f !== "html" && !VIDEO.has(f)) visible.add("scenario");
    const picked = scenario.value;
    scenario.replaceChildren(
      h("option", { value: "" }, m.everyMessage),
      ...scenarios.map((s) =>
        h("option", { value: s.id }, s.label ? `${s.id} · ${s.label}` : s.id),
      ),
    );
    if (scenarios.some((s) => s.id === picked)) scenario.value = picked;
    for (const [name, row] of Object.entries(rows)) row.hidden = !visible.has(name);
    more.hidden = MORE.every((name) => !visible.has(name));
    countMore();
    background.hidden = backgroundChoice() !== "custom";
    unavailable = every && f !== "html" ? m.everyStoryOnly : undefined;
    support.textContent = unavailable ?? "";
    if (VIDEO.has(f)) {
      const defaults = VIDEO_DEFAULTS[f as "gif" | "webm" | "mp4"];
      size.placeholder = `${defaults.width}x${defaults.height}`;
      fps.placeholder = String(defaults.fps);
      void videoSupport(f as "gif" | "webm" | "mp4").then((reason) => {
        if (chosen !== f || reason === undefined) return;
        unavailable = m.commandLine(reason, f);
        support.textContent = unavailable;
        mainButton();
      });
    } else size.placeholder = m.sizePlaceholder;
    if (f === "pdf") support.textContent = m.pdfHint;
    duration.placeholder = durationShown(
      stories.find((s) => `story:${s.id}` === what.value),
      diagram,
    );
    mainButton();
    refresh();
  };

  /** Reads the typed fields the chosen format takes, or says which is wrong. */
  const readFields = (): FieldsRead => {
    const values: FieldValues = {};
    const shown = (name: string) => !rows[name]!.hidden;
    if (shown("at") && at.value.trim()) {
      const time = parseTime(at.value.trim());
      if (time === null || time < 0)
        return { ok: false, field: "at", message: m.badInstant(at.value) };
      values.at = time;
    }
    if (shown("scale")) {
      const value = Number(scale.value || 2);
      if (!(value >= 1 && value <= 8)) return { ok: false, field: "scale", message: m.badScale };
      values.scale = value;
    }
    if (shown("size") && size.value.trim()) {
      const value = readSize(size.value);
      if (!value) return { ok: false, field: "size", message: m.badSize(MAX_PIXELS) };
      values.size = value;
    }
    if (shown("background")) {
      const choice = backgroundChoice();
      if (choice === "transparent") values.background = "transparent";
      if (choice === "custom" && background.value.trim()) {
        const value = readBackground(background.value.trim());
        if (!value) return { ok: false, field: "background", message: m.badBackground };
        values.background = value;
      }
    }
    if (shown("link") && link.value.trim()) {
      if (!isSafeUrl(link.value.trim())) return { ok: false, field: "link", message: m.badLink };
      values.link = link.value.trim();
    }
    if (shown("fps") && fps.value) {
      const value = Number(fps.value);
      if (!Number.isInteger(value) || value < 1 || value > 60)
        return { ok: false, field: "fps", message: m.badFps };
      values.fps = value;
    }
    if (shown("duration") && duration.value.trim()) {
      const value = parseTime(duration.value.trim());
      if (value === null || value <= 0 || value > 600_000)
        return { ok: false, field: "duration", message: m.badDuration };
      values.durationMs = value;
    }
    return { ok: true, values };
  };

  /** The request of the form, or why it cannot be made; `as` makes the preview's or the copy's. */
  const build = (context: ExportContext, as?: "preview" | "copy"): Built => {
    const f: WritableFormat = as === "preview" ? "svg" : as === "copy" ? "png" : chosen;
    const stem = stemOf(playground.studio.open);
    const [kind, id] = what.value.split(":") as ["diagram" | "story" | "stories", string];
    const read = readFields();
    if (!read.ok) return read.message;
    const values = read.values;
    let target: ExportRequest["target"];
    let name: string;
    const fileStories = context.file.compilation.document.stories;
    if (kind === "stories" && as === undefined) {
      target = { kind: "stories", stories: [...fileStories] };
      name = `${stem}.stories.${f}`;
    } else if (kind === "story" || kind === "stories") {
      const story = kind === "story" ? fileStories.find((s) => s.id === id) : fileStories[0];
      if (!story) return m.noStory(id);
      target = { kind: "story", story };
      name = `${stem}.${story.id}.${f}`;
    } else {
      const diagram = context.file.compilation.document.diagrams.find((d) => d.id === id);
      if (!diagram) return m.noDiagram(id);
      target = { kind: "diagram", diagram, owner: context.file };
      const scenarioChosen = rows["scenario"]!.hidden ? undefined : scenario.value || undefined;
      name = exportFileName(
        stem,
        id,
        context.file.compilation.document.diagrams.length,
        scenarioChosen,
        f,
      );
    }
    const request = {
      ...baseRequest(target, f),
      theme: theme.value || null,
      locale: locale(),
    } as {
      -readonly [K in keyof ExportRequest]: ExportRequest[K];
    };
    if (unbranded()) request.branding = "none";
    if (!rows["scenario"]!.hidden && scenario.value) request.scenario = scenario.value;
    if (values.at !== undefined) request.at = values.at;
    if (values.background !== undefined) request.background = values.background;
    if (as === "preview") {
      // The picture as it will look, drawn with its text as shapes so that an image shows it.
      request.fonts = "outlined";
      return { request, name };
    }
    if (as === "copy") {
      request.scale = values.scale ?? Number(scale.value || 2);
      if (values.size) request.size = values.size;
      return { request, name };
    }
    if (!rows["fonts"]!.hidden) request.fonts = fonts.value as FontPolicy;
    if (!rows["motion"]!.hidden) request.motion = motion.value as "static" | "animated";
    if (values.scale !== undefined) request.scale = values.scale;
    if (values.size !== undefined) request.size = values.size;
    if (values.link !== undefined) request.link = values.link;
    if (!rows["scenes"]!.hidden && scenes.checked) {
      request.scenes = true;
      // SVG and PNG: an archive of a file per scene; PDF: one file of a page per scene.
      if (f !== "pdf") name = `${stem}.${id}.scenes.zip`;
    }
    if (!rows["embed"]!.hidden) request.embed = embed.checked;
    if (!rows["autoplay"]!.hidden) request.autoplay = autoplay.checked;
    if (!rows["loop"]!.hidden) request.loop = loop.checked;
    if (f === "html")
      request.player = {
        heading: playerHeading.checked,
        description: playerHeading.checked,
        summary: playerSummary.checked,
        details: playerDetails.checked,
        controls: playerControls.checked,
      };
    if (values.fps !== undefined) request.fps = values.fps;
    if (values.durationMs !== undefined) request.durationMs = values.durationMs;
    if (request.embed && f === "html") name = name.replace(/\.html$/, ".fragment.html");
    return { request, name };
  };

  // The preview: the export's own SVG, drawn again a moment after each change.
  const previewRunner = new LatestRun(PREVIEW_DELAY);
  const refresh = () =>
    previewRunner.schedule(async (now) => {
      const drawn = await playground.studio.settled(() => {
        const context = exportContext(playground, "");
        if (!context) return { problem: m.openSource };
        const built = build(context, "preview");
        if (typeof built === "string") return { problem: built };
        const output = produceExport(context, built.request);
        return "text" in output
          ? { svg: output.text }
          : { problem: "problem" in output ? output.problem : m.openSource };
      });
      if (!now()) return;
      if ("problem" in drawn) {
        previewBox.dataset["preview"] = "none";
        picture.hidden = true;
        pictureNote.textContent = drawn.problem ?? "";
        sizeLine.textContent = "";
        return;
      }
      const url = URL.createObjectURL(new Blob([drawn.svg], { type: "image/svg+xml" }));
      const old = pictureUrl;
      pictureUrl = url;
      picture.src = url;
      picture.hidden = false;
      pictureNote.textContent = "";
      previewBox.dataset["preview"] = "picture";
      previewBox.classList.toggle("transparent", backgroundChoice() === "transparent");
      if (old) URL.revokeObjectURL(old);
      sizeLine.textContent = sizeOf(svgSize(drawn.svg));
    });

  /** The size of the output, as the line under the preview gives it. */
  const sizeOf = (drawn: { width: number; height: number } | undefined): string => {
    const read = readFields();
    const values = read.ok ? read.values : {};
    if (VIDEO.has(chosen)) {
      const defaults = VIDEO_DEFAULTS[chosen as "gif" | "webm" | "mp4"];
      const frame = values.size ?? { width: defaults.width, height: defaults.height };
      const time = duration.value.trim() || duration.placeholder.split(",")[0]!;
      return m.previewVideo(frame.width, frame.height, values.fps ?? defaults.fps, time);
    }
    if (!drawn) return "";
    if ((chosen === "png" || chosen === "pdf") && values.size) {
      return m.previewSize(values.size.width, values.size.height);
    }
    const factor = chosen === "png" ? (values.scale ?? 2) : 1;
    return m.previewSize(drawn.width * factor, drawn.height * factor);
  };

  /** The main button's words and whether it can run now. */
  const mainButton = () => {
    if (!exportButton) return;
    const name = m.formatNames[chosen];
    exportButton.textContent = VIDEO.has(chosen) ? m.recordAs(name) : m.exportAs(name);
    exportButton.setAttribute("aria-disabled", String(unavailable !== undefined));
    if (copyButton) {
      copyButton.hidden =
        !canCopyImages() || !PICTURES.has(chosen) || what.value === "stories" || tab !== "diagram";
    }
  };

  /** Says a problem beside its field, opening **More options** when it is in there. */
  const refuse = (field: string, message: string) => {
    if ((MORE as readonly string[]).includes(field)) more.open = true;
    problems.get(field)!.textContent = message;
    inputs[field]?.focus();
  };

  const remember = () =>
    writeRemembered(storage, {
      format: chosen,
      fonts: fonts.value as FontPolicy,
      scale: Number(scale.value) || 2,
      motion: motion.value as "static" | "animated",
      player: {
        heading: playerHeading.checked,
        summary: playerSummary.checked,
        details: playerDetails.checked,
        controls: playerControls.checked,
      },
      more: more.open,
    });

  const exportNow = async () => {
    problem.textContent = "";
    if (unavailable !== undefined) {
      problem.textContent = unavailable;
      return false;
    }
    const read = readFields();
    if (!read.ok) {
      refuse(read.field, read.message);
      return false;
    }
    const f = chosen;
    // Videos and the PNG of every scene are drawn picture by picture, with a progress line.
    const video = VIDEO.has(f) || (f === "png" && !rows["scenes"]!.hidden && scenes.checked);
    abort = video ? new AbortController() : undefined;
    bar.hidden = !video;
    progressText.textContent = video ? m.drawing : "";
    const outcome = await run(
      playground,
      (context) => build(context),
      video ? { bar, text: progressText, signal: abort!.signal } : undefined,
    );
    abort = undefined;
    bar.hidden = true;
    progressText.textContent = "";
    if (!outcome.ok) {
      problem.textContent = outcome.message;
      // A cancelled recording closed the dialog; the status line says what happened.
      if (!dialog.open) playground.status(outcome.message);
      return false;
    }
    remember();
    playground.status(outcome.message);
    announce(outcome.message);
    return true;
  };

  // The file's profiles, each run as `export --profile` runs it.
  const profiles = analysis.compilation.document.exports;
  const profileList = h("ul", { class: "profiles" });
  for (const profile of profiles) {
    const button = h(
      "button",
      {
        type: "button",
        class: "button with-text",
        "aria-label": m.exportProfile(profile.id),
      },
      m.export,
    );
    button.addEventListener("click", async () => {
      button.disabled = true;
      const outcome = await runProfile(playground, profile, { bar, text: progressText }, locale());
      button.disabled = false;
      playground.status(outcome.message);
      problem.textContent = outcome.ok ? "" : outcome.message;
    });
    profileList.append(
      h(
        "li",
        {},
        h(
          "span",
          { class: "profile-name" },
          h("code", {}, profile.id),
          " ",
          m.profile(profile.format ?? "?", profile.target.name),
        ),
        button,
      ),
    );
  }

  // The project's catalog, in the dialog's language and with the switch's branding.
  const catalogButton = h(
    "button",
    { type: "button", class: "button with-text", "aria-label": m.exportCatalog },
    m.export,
  );
  catalogButton.addEventListener("click", async () => {
    catalogButton.disabled = true;
    problem.textContent = "";
    try {
      await downloadCatalog(playground, locale(), unbranded() ? "none" : undefined);
    } finally {
      catalogButton.disabled = false;
    }
  });

  // The views, chosen by tabs: this diagram, the file's profiles, the project's catalog.
  type Tab = "diagram" | "profiles" | "catalog";
  const tabNames: Tab[] =
    profiles.length > 0 ? ["diagram", "profiles", "catalog"] : ["diagram", "catalog"];
  let tab: Tab = "diagram";
  const tabButtons = new Map<Tab, HTMLButtonElement>();
  const panels = new Map<Tab, HTMLElement>();
  const tablist = h("div", { class: "export-tabs", role: "tablist", "aria-label": m.tabsLabel });
  for (const name of tabNames) {
    const button = h(
      "button",
      {
        type: "button",
        role: "tab",
        class: "export-tab",
        id: `export-tab-${name}-${unique}`,
        "aria-controls": `export-panel-${name}-${unique}`,
        "aria-selected": String(name === tab),
        tabindex: name === tab ? "0" : "-1",
      },
      m.tabs[name],
    );
    button.addEventListener("click", () => showTab(name));
    tabButtons.set(name, button);
    tablist.append(button);
  }
  tablist.addEventListener("keydown", (event) => {
    const at = tabNames.indexOf(tab);
    const go = (to: number) => {
      event.preventDefault();
      const next = tabNames[(to + tabNames.length) % tabNames.length]!;
      showTab(next);
      tabButtons.get(next)!.focus();
    };
    if (event.key === "ArrowRight") go(at + 1);
    else if (event.key === "ArrowLeft") go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(tabNames.length - 1);
  });
  const panel = (name: Tab, ...children: (Node | string)[]) => {
    const element = h(
      "div",
      {
        class: `export-panel export-panel-${name}`,
        role: "tabpanel",
        id: `export-panel-${name}-${unique}`,
        "aria-labelledby": `export-tab-${name}-${unique}`,
        hidden: name !== tab,
      },
      ...children,
    );
    panels.set(name, element);
    return element;
  };
  const showTab = (name: Tab) => {
    tab = name;
    for (const [key, button] of tabButtons) {
      button.setAttribute("aria-selected", String(key === name));
      button.tabIndex = key === name ? 0 : -1;
    }
    for (const [key, element] of panels) element.hidden = key !== name;
    // Only this diagram's view has a main button; the others offer their own rows and Close.
    if (exportButton) exportButton.hidden = name !== "diagram";
    if (cancelButton)
      cancelButton.textContent =
        name === "diagram" ? messages().dialog.cancel : messages().dialog.close;
    mainButton();
  };

  const options = h(
    "div",
    { class: "export-options" },
    rows["fonts"]!,
    rows["motion"]!,
    rows["scenario"]!,
    rows["scale"]!,
    rows["duration"]!,
  );
  const checks = h(
    "div",
    { class: "export-checks" },
    rows["scenes"]!,
    rows["embed"]!,
    rows["autoplay"]!,
    rows["loop"]!,
    rows["playerHeading"]!,
    rows["playerSummary"]!,
    rows["playerDetails"]!,
    rows["playerControls"]!,
  );

  const dialog = openDialog(
    m.title,
    [
      h(
        "div",
        { class: "export-grid" },
        h(
          "div",
          { class: "export-side" },
          previewBox,
          sizeLine,
          h("div", { class: "export-branding" }, brandingSwitch, brandingNote),
          field(m.language, language, m.languageHint),
        ),
        h(
          "div",
          { class: "export-main" },
          tablist,
          panel(
            "diagram",
            h("div", { class: "export-options" }, field(m.what, what), field(m.theme, theme)),
            h("div", { class: "field" }, formatLabel, formatGroup, support),
            options,
            rows["background"]!,
            checks,
            more,
          ),
          ...(profiles.length > 0
            ? [panel("profiles", h("p", { class: "field-hint" }, m.profilesHint), profileList)]
            : []),
          panel(
            "catalog",
            h(
              "div",
              { class: "catalog-export" },
              h("span", { class: "field-hint" }, m.catalogHint),
              catalogButton,
            ),
          ),
          h("div", { class: "progress-row" }, bar, progressText),
          problem,
        ),
      ),
    ],
    [
      { label: messages().dialog.cancel, run: () => void abort?.abort() },
      { label: m.export, primary: true, run: exportNow },
    ],
    { wide: true, kind: "export" },
  );
  const actions = dialog.querySelector<HTMLElement>(".dialog-actions")!;
  const exportButton = actions.querySelector<HTMLButtonElement>(".primary");
  const cancelButton = actions.querySelector<HTMLButtonElement>(".button:not(.primary)");
  // Copying the picture, at the start of the actions, for picture formats where it can be done.
  const copyButton = h("button", { type: "button", class: "button with-text export-copy" });
  copyButton.append(icon(COPY), h("span", {}, m.copy));
  actions.prepend(copyButton);
  copyButton.addEventListener("click", async () => {
    problem.textContent = "";
    const read = readFields();
    if (!read.ok) {
      refuse(read.field, read.message);
      return;
    }
    copyButton.disabled = true;
    try {
      const made = await playground.studio.settled(() => {
        const context = exportContext(playground, "");
        if (!context) return undefined;
        const built = build(context, "copy");
        if (typeof built === "string") return undefined;
        const output = produceExport(context, built.request);
        return "job" in output && output.job.kind === "png" ? output.job : undefined;
      });
      if (!made) throw new Error("no picture");
      const png = await pngOf(made);
      await navigator.clipboard.write([
        new ClipboardItem({
          "image/png": new Blob([png as Uint8Array<ArrayBuffer>], { type: "image/png" }),
        }),
      ]);
      playground.status(m.copied);
      announce(m.copied);
    } catch {
      problem.textContent = m.copyFailed(exportButton?.textContent ?? m.export);
    } finally {
      copyButton.disabled = false;
    }
  });

  what.addEventListener("change", show);
  scenes.addEventListener("change", show);
  for (const input of backgroundChoices.values()) {
    input.addEventListener("change", () => {
      background.hidden = backgroundChoice() !== "custom";
      problems.get("background")!.textContent = "";
      if (!background.hidden) background.focus();
      refresh();
    });
  }
  for (const control of [theme, scenario, language]) control.addEventListener("change", refresh);
  more.addEventListener("toggle", countMore);
  dialog.addEventListener("close", () => {
    abort?.abort();
    previewRunner.cancel();
    if (pictureUrl) URL.revokeObjectURL(pictureUrl);
  });
  show();
  what.focus();
}

/**
 * Runs an export profile of the open file, its output named as the profile says; the words the
 * export adds are in `locale`, else the project's language.
 */
export async function runProfile(
  playground: Playground,
  profile: ExportProfile,
  progress?: { bar: HTMLProgressElement; text: HTMLElement },
  locale?: Locale,
): Promise<Outcome> {
  const m = messages().exports;
  const stem = stemOf(playground.studio.open);
  const abort = new AbortController();
  if (progress) progress.bar.hidden = !VIDEO.has(profile.format as WritableFormat);
  const outcome = await run(
    playground,
    (context) => {
      const fresh = context.file.compilation.document.exports.find((p) => p.id === profile.id);
      if (!fresh) return m.profileGone(profile.id);
      const request = profileRequest(context, fresh, stem, (name) => name);
      if (typeof request === "string") return `${profile.id}: ${request}`;
      return {
        request: locale ? { ...request, locale } : request,
        name: request.out!.slice(request.out!.lastIndexOf("/") + 1),
      };
    },
    progress ? { ...progress, signal: abort.signal } : undefined,
  );
  if (progress) progress.bar.hidden = true;
  return outcome;
}
