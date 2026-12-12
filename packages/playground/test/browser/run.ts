/**
 * The playground in a headless Edge or Chrome, served from its built site on the loopback
 * interface: templates, the code pane and its services, the canvas both ways, undo, import,
 * share links, kept work, every export (checked with FFmpeg when it is installed), keyboard
 * access, narrow screens, the interface and exported content in Spanish, the account (sign-in as
 * a link on a static server, an answer the page cannot read, a person signed in with API tokens;
 * the account's requests are answered by the test, at the page's own origin) and no request
 * outside the page's origin. Tests run in an English browser unless they say otherwise.
 * Usage: pnpm playground:test-browser (builds the site first). PLAYGROUND_TEST_FILTER=text runs
 * only the tests whose name holds the text, or one of several texts separated by `|`.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  chromium,
  type Browser,
  type BrowserContext,
  type CDPSession,
  type Locator,
  type Page,
  type Request,
  type Route,
} from "playwright-core";
import { findFfmpeg } from "../../../capture/src/index.js";
import { en as canvasEn } from "../../../canvas/src/messages/en.js";
import { es as canvasEs } from "../../../canvas/src/messages/es.js";
import { run as cli } from "../../../cli/src/index.js";
import { ProjectSessions, produceExport } from "../../../editor/src/node.js";
import { browserPath } from "../../../vscode/scripts/browser.mjs";
import { en } from "../../src/messages/en.js";
import { es } from "../../src/messages/es.js";
import { encodeShare, SHARE_LIMITS } from "../../src/share.js";
import { readZip, writeZip } from "../../src/zip.js";
import { BROKEN_STORY, FLOWS_SOURCE, PURCHASE_SOURCE } from "../../../../test-support/flows.js";
import { contextActionTests } from "./context-actions.js";
import { diagramStarterTests } from "./diagram-starters.js";
import { exportDialogTests } from "./export-dialog.js";
import { importDialogTests } from "./import-dialog.js";
import { storyLifecycleTests } from "./story-lifecycle.js";
import { connectorSelectionTests, importedConnectorEditingTest } from "./connector-selection.js";
import { storyReorderTests } from "./story-reorder.js";
import { storyPlayerExportTests } from "./story-player-export.js";
import { storyWorkspaceTests } from "./story-workspace.js";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "..", "dist");
const output = join(here, "..", "..", ".test-output");
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

const ffmpeg = findFfmpeg();
const ffprobePath = ffmpeg
  ? join(dirname(ffmpeg), process.platform === "win32" ? "ffprobe.exe" : "ffprobe")
  : null;
const ffprobe = ffprobePath && existsSync(ffprobePath) ? ffprobePath : null;

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".md": "text/markdown; charset=utf-8",
  ".map": "application/json",
};

/** Serves the built site on 127.0.0.1, as any static server would. */
function serve(): Promise<{ server: Server; origin: string }> {
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    const file = normalize(join(dist, path.endsWith("/") ? `${path}index.html` : path));
    if (!file.startsWith(dist + sep) || !existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    response.end(readFileSync(file));
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address() as { port: number };
      resolve({ server, origin: `http://127.0.0.1:${address.port}` });
    }),
  );
}

interface Templates {
  readonly templates: readonly {
    name: string;
    title: string;
    files: Record<string, string>;
    thumbnails: { light: string; dark: string };
  }[];
}
const templates = (JSON.parse(readFileSync(join(dist, "templates.json"), "utf8")) as Templates)
  .templates;

interface Context {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly url: string;
}

interface Test {
  readonly name: string;
  /** Serve built files through intercepted requests at this actual product origin, without networking. */
  readonly hostedOrigin?: "https://staging.diagrams.meltemi.dev";
  /** Only these exact main-frame destinations may leave the product; tests fulfil them locally. */
  readonly expectedNavigations?: readonly string[];
  readonly viewport?: { width: number; height: number };
  /** A phone: a touch screen (`hasTouch`) and a mobile browser (`isMobile`). */
  readonly touch?: boolean;
  readonly dark?: boolean;
  /** The browser's language: `en-US` unless a test says otherwise, so the page speaks English. */
  readonly locale?: string;
  /** Runs in the page before its scripts, to take away what a browser may lack. */
  readonly init?: () => void;
  /**
   * Runs before the page opens: answers some of its requests differently, or listens from the
   * first moment. `origin` is the page's own.
   */
  readonly setup?: (t: { page: Page; context: BrowserContext; origin: string }) => Promise<void>;
  /**
   * Console errors the test provokes on purpose, such as the browser's own note that a request was
   * refused with a 413. Any other error still fails the test.
   */
  readonly allowedErrors?: readonly RegExp[];
  readonly run: (t: Context) => Promise<void>;
}

/** Waits for the page and its first drawing. */
async function ready(page: Page): Promise<void> {
  await page.waitForFunction(
    () => "meltemiPlayground" in window && document.querySelector("#app .content svg") !== null,
    undefined,
    { timeout: 30_000 },
  );
}

const code = (page: Page) => page.locator(".code-input").inputValue();

/** Waits until the analysis has caught up with the text. */
async function analysed(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const playground = (
      window as unknown as { meltemiPlayground: { studio: { analysis?: { text: string } } } }
    ).meltemiPlayground;
    const text = (document.querySelector(".code-input") as HTMLTextAreaElement).value;
    return playground.studio.analysis?.text === text;
  });
  await page.waitForTimeout(50);
}

/** Waits for a condition, naming it when it does not come. */
async function until<A>(
  page: Page,
  label: string,
  test: (arg: A) => boolean,
  arg?: A,
): Promise<void> {
  try {
    await page.waitForFunction(test as (arg: unknown) => boolean, arg, { timeout: 20_000 });
  } catch {
    throw new Error(`Timed out waiting: ${label}`);
  }
}

/** A finger down on the screen: its touch id and where it is. */
interface Finger {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/** The browser's input of each page and the fingers down on it, kept from one `touch` to the next. */
const screens = new WeakMap<Page, { input: Promise<CDPSession>; down: readonly Finger[] }>();

/**
 * Touches the page as a phone's screen does, through the browser's own input (pointer events of
 * type `touch`): each step lists the fingers down and where they are, a finger missing from a step
 * is lifted (a `touchEnd` that names it: a move without it keeps it down), and an empty step lifts
 * the last ones. Needs a test with `touch`.
 */
async function touch(page: Page, steps: readonly (readonly Finger[])[]): Promise<void> {
  const screen = screens.get(page) ?? { input: page.context().newCDPSession(page), down: [] };
  screens.set(page, screen);
  const input = await screen.input;
  const points = (fingers: readonly Finger[]) => fingers.map(({ id, x, y }) => ({ id, x, y }));
  for (const fingers of steps) {
    const lifted = screen.down.filter((f) => !fingers.some((g) => g.id === f.id));
    if (lifted.length > 0) {
      await input.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: points(lifted),
      });
    }
    if (fingers.length > 0) {
      const pressed = fingers.some((f) => !screen.down.some((g) => g.id === f.id));
      await input.send("Input.dispatchTouchEvent", {
        type: pressed ? "touchStart" : "touchMove",
        touchPoints: points(fingers),
      });
    }
    screen.down = fingers;
  }
  // The browser hands moves to the page at its frames: the last ones are in after two.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
}

/** One finger from a point by `dx`, `dy` in `count` moves, then lifted. */
function slide(from: { x: number; y: number }, dx: number, dy: number, count = 8): Finger[][] {
  const steps: Finger[][] = [];
  for (let i = 0; i <= count; i++) {
    steps.push([{ id: 1, x: from.x + (dx * i) / count, y: from.y + (dy * i) / count }]);
  }
  return [...steps, []];
}

/** The canvas's zoom, and where the origin of its view is on the page. */
async function canvasView(page: Page): Promise<{ x: number; y: number; zoom: number }> {
  return page.locator("#app .content").evaluate((content: HTMLElement) => {
    const m = new DOMMatrix(getComputedStyle(content).transform);
    const stage = content.closest(".stage")!.getBoundingClientRect();
    return { x: stage.left + m.e, y: stage.top + m.f, zoom: m.a };
  });
}

/**
 * A point of the canvas where nothing is drawn and no control lies, at least `margin` pixels
 * inside the stage, for the fingers around it.
 */
async function emptyCanvasPoint(page: Page, margin = 24): Promise<{ x: number; y: number }> {
  const found = await page.evaluate((margin) => {
    const stage = document.querySelector("#app .stage")!.getBoundingClientRect();
    for (let y = stage.bottom - margin; y > stage.top + margin; y -= 16) {
      for (let x = stage.left + margin; x < stage.right - margin; x += 16) {
        const el = document.elementFromPoint(x, y);
        if (
          el?.closest("#app .stage") &&
          !el.closest("[data-role], [data-handle], .minimap, .banner, .status, .list-adds")
        )
          return { x, y };
      }
    }
    return null;
  }, margin);
  assert.ok(found, "an empty point on the canvas");
  return found;
}

/** Selects the first match of `text` in the code. */
async function selectText(page: Page, text: string): Promise<void> {
  await page.locator(".code-input").evaluate((area: HTMLTextAreaElement, needle) => {
    const at = area.value.indexOf(needle);
    if (at < 0) throw new Error(`"${needle}" is not in the code`);
    area.focus();
    area.setSelectionRange(at, at + needle.length);
  }, text);
}

/** Puts the caret after the first match of `text` in the code. */
async function caretAfter(page: Page, text: string, before = false): Promise<void> {
  await page.locator(".code-input").evaluate(
    (area: HTMLTextAreaElement, [needle, start]) => {
      const at = area.value.indexOf(needle as string);
      if (at < 0) throw new Error(`"${needle}" is not in the code`);
      const offset = start ? at : at + (needle as string).length;
      area.focus();
      area.setSelectionRange(offset, offset);
    },
    [text, before] as const,
  );
}

/** Opens the panel of the explorer's switcher: the projects and what is done with them. */
async function projectsPanel(page: Page) {
  if ((await page.locator(".switcher-panel").count()) === 0) {
    await page.locator(".switcher-button").click();
  }
  const panel = page.locator(".switcher-panel:not(.leaving)");
  await panel.waitFor();
  return panel;
}

/** Makes the project of this browser a template's, from its card in New project. */
async function openTemplate(page: Page, name: string): Promise<void> {
  const title = templates.find((t) => t.name === name)!.title;
  await page.evaluate(() => {
    document.querySelector(".status-text")!.textContent = "";
  });
  await (await projectsPanel(page)).getByRole("button", { name: "New project…" }).click();
  const dialog = page.locator("dialog.new-project");
  await dialog.locator(`[data-template="${name}"]`).click();
  await dialog.getByRole("button", { name: "Create the project" }).click();
  // Work that differs from every template is asked about first.
  await until(
    page,
    `the ${name} template opened or asked about`,
    () =>
      (document.querySelector(".status-text")?.textContent ?? "").startsWith("Created ") ||
      [...document.querySelectorAll("dialog[open] button")].some(
        (b) => b.textContent === "Open the template",
      ),
  );
  const confirm = page.locator("dialog[open]").getByRole("button", { name: "Open the template" });
  if ((await confirm.count()) > 0) await confirm.click();
  await until(
    page,
    `the ${name} template opened`,
    (t) => document.querySelector(".status-text")?.textContent === `Created ${t}.`,
    title,
  );
  await analysed(page);
  // The canvas fits the new drawing.
  await page.waitForTimeout(300);
}

/** Waits until the explorer marks a file as the open one. */
async function expectOpen(page: Page, path: string): Promise<void> {
  await until(
    page,
    `the explorer marks ${path} open`,
    (p) => document.querySelector(".tree li.current")?.getAttribute("data-key") === `f:${p}`,
    path,
  );
}

/** Opens a file from the explorer, opening the folders that hold it first. */
async function openFile(page: Page, path: string): Promise<void> {
  const parts = path.split("/");
  for (let i = 1; i < parts.length; i++) {
    const folder = page.locator(`.tree li[data-key="d:${parts.slice(0, i).join("/")}"]`);
    if ((await folder.getAttribute("aria-expanded")) === "false") {
      await folder.locator(":scope > .tree-row").click();
    }
  }
  await page.locator(`.tree li[data-key="f:${path}"] > .tree-row .tree-name`).click();
  await expectOpen(page, path);
  await analysed(page);
}

/** Saves the file a click downloads. */
async function download(page: Page, action: () => Promise<unknown>): Promise<string> {
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 120_000 }), action()]);
  const path = join(output, file.suggestedFilename());
  await file.saveAs(path);
  return path;
}

/** Opens **More options** of the export dialog, where Instant, Link, Size and the rate are. */
async function openMore(dialog: Locator): Promise<void> {
  await dialog
    .locator("details.export-more")
    .evaluate((details) => void ((details as HTMLDetailsElement).open = true));
}

/** Exports from the dialog with the given choices. */
async function exportWith(
  page: Page,
  choices: { what?: string; format: string; fields?: Record<string, string> },
): Promise<string> {
  await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
  const dialog = page.locator("dialog[open]");
  if (choices.what) await dialog.getByLabel("What").selectOption(choices.what);
  await dialog.locator(`.format-groups input[value="${choices.format}"]`).check();
  await openMore(dialog);
  for (const [label, value] of Object.entries(choices.fields ?? {})) {
    // The background is a choice of three, the third a colour typed in.
    if (label === "Background") {
      const choice = value === "transparent" ? "Transparent" : "Custom";
      await dialog.getByRole("radio", { name: choice, exact: true }).check();
      if (choice === "Custom") await dialog.getByLabel("Custom background").fill(value);
      continue;
    }
    await dialog.getByLabel(label, { exact: true }).fill(value);
  }
  return download(page, () => dialog.locator(".dialog-actions .primary").click());
}

function probe(path: string, entries: string): Record<string, string | number> {
  const out = execFileSync(
    ffprobe!,
    [
      "-v",
      "error",
      "-count_frames",
      "-select_streams",
      "v:0",
      "-show_entries",
      entries,
      "-of",
      "json",
      path,
    ],
    { encoding: "utf8" },
  );
  return (JSON.parse(out) as { streams: Record<string, string | number>[] }).streams[0]!;
}

/** A diagram whose effects repeat forever: a flow (1.2 s) and a pulse (1 s), one loop in 6 s. */
const ENDLESS = `language "0.2"

diagram checkout: flow {
  layout manual
  web["Web"]
  api["API"]
  web -> api: "Pay" as pay
  animate pay { effect flow }
  animate api { effect pulse }
  placement {
    place web at (120, 100)
    place api at (420, 100)
  }
}
`;

/** The hashes of the frames FFmpeg decodes from a video, in order. */
function frameHashes(path: string): string[] {
  const folder = `${path}.frames`;
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  execFileSync(ffmpeg!, ["-v", "error", "-i", path, join(folder, "%03d.png")]);
  return readdirSync(folder)
    .sort()
    .map((name) =>
      createHash("sha1")
        .update(readFileSync(join(folder, name)))
        .digest("hex"),
    );
}

/** The SVG the CLI's export writes for a template's file, with embedded fonts. */
function cliSvg(template: string, file: string): string {
  const folder = join(tmpdir(), `pg-cli-${template}-${process.pid}`);
  rmSync(folder, { recursive: true, force: true });
  for (const [path, text] of Object.entries(templates.find((t) => t.name === template)!.files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  const projects = new ProjectSessions({ toolVersion: "1.0.0" });
  const absolute = join(folder, file).split(sep).join("/");
  const workspace = projects.forFile(absolute);
  const compiled = workspace.file(absolute)!;
  const diagram = compiled.compilation.document.diagrams[0]!;
  const output = produceExport(
    {
      file: compiled,
      workspace,
      projects,
      playerScript: () => "",
      report: () => undefined,
      printed: new Set(),
    },
    {
      target: { kind: "diagram", diagram, owner: compiled },
      format: "svg",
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
    },
  );
  rmSync(folder, { recursive: true, force: true });
  assert.ok("text" in output, "the CLI exports the SVG");
  return output.text;
}

/** A story of six scenes over the purchase file's `checkout`, for a long export. */
const SIX_SCENES = `
story six for checkout {
${[1, 2, 3, 4, 5, 6].map((n) => `  scene s${n} {\n    hold ${n}00ms\n  }\n`).join("\n")}}
`;

/** The player document of an exported page. */
function playerDocument(html: string): { stories: { id: string }[] } {
  const json = /<script type="application\/json">(.*?)<\/script>/s.exec(html)![1]!;
  return JSON.parse(json.replace(/\\u003c/g, "<")) as { stories: { id: string }[] };
}

/**
 * The SVG of every scene of a story as `meltemi-diagrams export --story <id> --scenes` writes it,
 * for the flow template's `diagrams/overview.meltemi` holding `source`, by file name.
 */
function cliScenes(source: string, story: string): Record<string, string> {
  const folder = join(tmpdir(), `pg-cli-scenes-${process.pid}`);
  rmSync(folder, { recursive: true, force: true });
  for (const [path, text] of Object.entries(templates.find((t) => t.name === "flow")!.files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  writeFileSync(join(folder, "diagrams", "overview.meltemi"), source);
  let said = "";
  const status = cli(
    ["export", "diagrams/overview.meltemi", "--story", story, "--scenes", "--out", "scenes"],
    { stdout: (t) => (said += t), stderr: (t) => (said += t), cwd: folder },
  );
  assert.equal(status, 0, said);
  const files: Record<string, string> = {};
  for (const name of readdirSync(join(folder, "scenes"))) {
    files[name] = readFileSync(join(folder, "scenes", name), "utf8");
  }
  rmSync(folder, { recursive: true, force: true });
  return files;
}

// The account ----------------------------------------------------------------------------------------
// A static server has no API: it answers `api/session` with the file the build wrote, nobody signed
// in. These helpers let a test answer the account's requests itself, still at the page's own origin,
// to see the page with a person signed in or with an answer it cannot read.

/** Everything the page logs from the first moment, whatever the level, and its uncaught errors. */
function recordLogs(page: Page): string[] {
  const logged: string[] = [];
  page.on("console", (message) => logged.push(`${message.type()}: ${message.text()}`));
  page.on("pageerror", (error) => logged.push(`uncaught: ${error.message}`));
  return logged;
}

/** The link the page builds to sign in when the server gives none: the address it was built with. */
const signInHref = (pageUrl: string): string =>
  `https://id.meltemi.dev/login?return_to=${encodeURIComponent(pageUrl)}`;

/** The sponsors page of the service in the tests' answers. */
const SPONSORS_PAGE = "https://github.com/sponsors/askenaz";

/** Ana on a service that says where to donate: not entitled unless `entitlements` says so. */
function donorAnswer(
  origin: string,
  entitlements: { unbranded: boolean; unbrandedBy: string | null } = {
    unbranded: false,
    unbrandedBy: null,
  },
): Record<string, unknown> {
  return {
    ...(cookieAnswer(origin, { entitlements }) as Record<string, unknown>),
    support: { url: SPONSORS_PAGE },
  };
}

/** What the Worker answers a browser that carries a session; the picture is under the page's origin. */
function cookieAnswer(origin: string, user: Record<string, unknown> = {}): unknown {
  return {
    user: { sub: "u-ana", name: "Ana", picture: `${origin}/favicon.svg`, handle: null, ...user },
    // The identity service's account page is another site; a file of this one stands in for it.
    account: `${origin}/NOTICES.md`,
    signOut: "https://id.meltemi.dev/logout",
  };
}

/** Read the departed product origin's real storage, even after a same-tab central navigation. */
async function assertBrowserProjectKept(
  context: BrowserContext,
  origin: string,
  marker: string,
): Promise<void> {
  const state = await context.storageState();
  const raw = state.origins
    .find((entry) => entry.origin === origin)
    ?.localStorage.find((entry) => entry.name === "meltemi-playground:project:v1")?.value;
  assert.ok(raw, "the browser project exists after navigation");
  const project = JSON.parse(raw) as { files: Record<string, string> };
  assert.ok(
    Object.values(project.files).some((source) => source.includes(marker)),
    "the newest source edit was kept before leaving",
  );
}

interface HeldToken {
  id: string;
  name: string;
  created_at: string;
  last_used_at: string | null;
}

/** The tokens the service holds for Ana at the start of a test. */
const ANAS_TOKENS = (): HeldToken[] => [
  {
    id: "t1",
    name: "laptop",
    created_at: "2026-10-01T10:00:00.000Z",
    last_used_at: "2026-10-12T08:30:00.000Z",
  },
  { id: "t2", name: "CI", created_at: "2026-10-05T09:00:00.000Z", last_used_at: null },
];

/** What the page sent to the tokens API. */
interface Sent {
  readonly method: string;
  readonly path: string;
  readonly type: string | undefined;
  readonly body: unknown;
}

/** The tokens API in memory, answered from the test, the way the Worker answers it. */
class TokensDouble {
  readonly requests: Sent[] = [];
  /** Whether the account already holds the most tokens: a creation then answers 413. */
  quotaReached = false;
  private made = 0;

  constructor(readonly rows: HeldToken[]) {}

  /** The token a creation shows, once. */
  secret(id: string): string {
    return `mdg_FAKE-SECRET-${id}`;
  }

  /** The requests of a method, in order. */
  sent(method: string): Sent[] {
    return this.requests.filter((request) => request.method === method);
  }

  readonly handle = async (route: Route): Promise<void> => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    let body: unknown;
    try {
      body = request.postDataJSON();
    } catch {
      body = undefined;
    }
    this.requests.push({ method, path: pathname, type: request.headers()["content-type"], body });
    const json = (status: number, answer: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(answer) });
    if (pathname === "/api/tokens" && method === "GET") return json(200, { tokens: this.rows });
    if (pathname === "/api/tokens" && method === "POST") {
      if (this.quotaReached) {
        return json(413, { code: "quota.tokens", message: "You hold the most tokens." });
      }
      const row = {
        id: `t${10 + ++this.made}`,
        name: (body as { name: string }).name,
        created_at: new Date().toISOString(),
        last_used_at: null,
      };
      this.rows.unshift(row);
      return json(201, { id: row.id, name: row.name, token: this.secret(row.id) });
    }
    const target = /^\/api\/tokens\/([^/]+)$/.exec(pathname);
    if (target && method === "DELETE") {
      const index = this.rows.findIndex((row) => row.id === decodeURIComponent(target[1]!));
      if (index < 0) return json(404, { code: "not-found", message: "There is no such token." });
      this.rows.splice(index, 1);
      return route.fulfill({ status: 204 });
    }
    return json(404, { code: "not-found", message: "Not found." });
  };
}

/** What the account has used: 3 projects of 100 and 5.2 MiB of 200 MiB. */
const ANAS_USAGE = {
  projects: 3,
  storageBytes: 5_453_333,
  limits: { projects: 100, storageBytes: 209_715_200, files: 2000 },
};

/** The usage API in memory: how many times the page asked, and what it is answered. */
class UsageDouble {
  requests = 0;

  constructor(
    public answer: { status: number; body: unknown } = { status: 200, body: ANAS_USAGE },
  ) {}

  readonly handle = async (route: Route): Promise<void> => {
    this.requests++;
    await route.fulfill({
      status: this.answer.status,
      contentType: "application/json",
      body: JSON.stringify(this.answer.body),
    });
  };
}

/** A connected app as `api/account/apps` lists it. */
interface HeldApp {
  id: string;
  client: { name: string; uri: string };
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

/** The apps Ana approved at the start of a test: Codex, on this computer, with every scope. */
const ANAS_APPS = (): HeldApp[] => [
  {
    id: "gCodexAAAAAAAAAA",
    client: { name: "Codex", uri: "http://127.0.0.1:1455" },
    scopes: ["projects:read", "projects:write", "sharing", "live", "publish", "offline_access"],
    createdAt: "2026-11-01T10:00:00.000Z",
    lastUsedAt: "2026-11-02T08:30:00.000Z",
  },
];

/** Connected apps in memory (`api/account/apps`), answered from the test the way the Worker answers it. */
class AppsDouble {
  readonly requests: { method: string; path: string }[] = [];

  constructor(public rows: HeldApp[]) {}

  readonly handle = async (route: Route): Promise<void> => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    this.requests.push({ method, path: pathname });
    const json = (status: number, answer: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(answer) });
    if (pathname === "/api/account/apps" && method === "GET")
      return json(200, { grants: this.rows });
    const target = /^\/api\/account\/apps\/([^/]+)$/.exec(pathname);
    if (target && method === "DELETE") {
      const index = this.rows.findIndex((row) => row.id === decodeURIComponent(target[1]!));
      if (index < 0)
        return json(404, { code: "not-found", message: "There is no such connected app." });
      this.rows.splice(index, 1);
      return route.fulfill({ status: 204 });
    }
    return json(404, { code: "not-found", message: "Not found." });
  };
}

/** What the identity service holds about Ana, as the Worker passes it on. */
const ANAS_IDENTITY = () => ({
  user: { id: "u-ana", name: "Ana", picture: "" },
  identities: [
    {
      provider: "github",
      email: "ana@example.com",
      emailVerified: true,
      handle: "ana-dev",
      linkedAt: "2026-10-01T10:00:00.000Z",
    },
  ],
  sessions: [
    {
      sid: "sid-phone",
      label: "Firefox on Android",
      createdAt: "2026-10-10T07:15:00.000Z",
      lastSeen: "2026-10-12T09:00:00.000Z",
      expiresAt: "2026-11-09T07:15:00.000Z",
      current: false,
    },
    {
      sid: "sid-here",
      label: "Edge on Windows",
      createdAt: "2026-10-01T10:00:00.000Z",
      lastSeen: "2026-10-14T12:00:00.000Z",
      expiresAt: "2026-10-31T10:00:00.000Z",
      current: true,
    },
  ],
  canUnlink: false,
});

/**
 * The identity data the Worker reads on Ana's behalf (`/api/account/identity…`), and the handle
 * (`PATCH /api/account`), answered from the test the way the Worker answers them.
 */
class AccountDouble {
  readonly requests: Sent[] = [];
  /** The view the identity data answers; `claimed` says the Worker claimed a donation as it read it. */
  view: ReturnType<typeof ANAS_IDENTITY> & { claimed?: boolean } = ANAS_IDENTITY();
  /** When set, the identity data answers this status and code instead (`identity.unavailable`, say). */
  failure: { status: number; code: string } | undefined;
  /** The handles already taken by someone else. */
  taken = new Set<string>(["taken"]);

  readonly handle = async (route: Route): Promise<void> => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    let body: unknown;
    try {
      body = request.postDataJSON();
    } catch {
      body = undefined;
    }
    this.requests.push({ method, path: pathname, type: request.headers()["content-type"], body });
    const json = (status: number, answer: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(answer) });
    if (pathname === "/api/account" && method === "PATCH") {
      const handle = (body as { handle?: string } | undefined)?.handle ?? "";
      if (this.taken.has(handle)) {
        return json(409, { code: "handle.taken", message: "Another account has that handle." });
      }
      return json(200, { handle });
    }
    if (this.failure) {
      return json(this.failure.status, { code: this.failure.code, message: "Refused." });
    }
    if (pathname === "/api/account/identity" && method === "GET") return json(200, this.view);
    if (pathname === "/api/account/identity/sessions/revoke-others" && method === "POST") {
      this.view = { ...this.view, sessions: this.view.sessions.filter((s) => s.current) };
      return json(200, this.view);
    }
    const one = /^\/api\/account\/identity\/sessions\/([^/]+)\/revoke$/.exec(pathname);
    if (one && method === "POST") {
      const sid = decodeURIComponent(one[1]!);
      this.view = { ...this.view, sessions: this.view.sessions.filter((s) => s.sid !== sid) };
      return json(200, this.view);
    }
    return json(404, { code: "not-found", message: "Not found." });
  };

  /** The requests of a method, in order. */
  sent(method: string): Sent[] {
    return this.requests.filter((request) => request.method === method);
  }
}

interface SignedIn extends Context {
  readonly origin: string;
  readonly tokens: TokensDouble;
  readonly usage: UsageDouble;
  readonly account: AccountDouble;
  readonly apps: AppsDouble;
}

/**
 * A test with a person signed in: the session, the tokens API and the usage API are answered by the
 * test.
 */
function signedIn(options: {
  name: string;
  hostedOrigin?: Test["hostedOrigin"];
  expectedNavigations?: readonly string[];
  locale?: string;
  viewport?: { width: number; height: number };
  dark?: boolean;
  /** What `api/session` answers; by default Ana, signed in with a cookie. */
  answer?: (origin: string) => unknown;
  held?: HeldToken[];
  /** The apps `api/account/apps` lists; by default Ana's Codex. */
  apps?: HeldApp[];
  /** What `api/account/usage` answers; by default Ana's numbers. */
  usage?: { status: number; body: unknown };
  allowedErrors?: readonly RegExp[];
  run: (t: SignedIn) => Promise<void>;
}): Test {
  const tokens = new TokensDouble(options.held ?? ANAS_TOKENS());
  const usage = new UsageDouble(options.usage);
  const account = new AccountDouble();
  const apps = new AppsDouble(options.apps ?? ANAS_APPS());
  return {
    name: options.name,
    hostedOrigin: options.hostedOrigin,
    expectedNavigations: options.expectedNavigations,
    locale: options.locale,
    viewport: options.viewport,
    dark: options.dark,
    allowedErrors: options.allowedErrors,
    async setup({ context, origin }) {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
      await context.route("**/api/session", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify((options.answer ?? cookieAnswer)(origin)),
        }),
      );
      await context.route(/\/api\/tokens(\/[^/?]*)?(\?.*)?$/, tokens.handle);
      await context.route(/\/api\/account\/usage(\?.*)?$/, usage.handle);
      await context.route(/\/api\/account(\/identity(\/[^?]*)?)?(\?.*)?$/, account.handle);
      await context.route(/\/api\/account\/apps(\/[^/?]*)?(\?.*)?$/, apps.handle);
    },
    run: (t) => options.run({ ...t, origin: new URL(t.url).origin, tokens, usage, account, apps }),
  };
}

/** Lets the page's motion end (a panel that opens, a section that fades in) before a screenshot. */
const settled = (page: Page) => page.waitForTimeout(400);

/** What has the focus: its label (or its text) and whether it is in a dialog. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    return {
      label: element?.getAttribute("aria-label") ?? element?.textContent?.trim() ?? "",
      tag: element?.tagName ?? "",
      inDialog: element?.closest("dialog") != null,
    };
  });

/** Whether a text is anywhere in the page: in its markup or in the value of a field. */
const pageHolds = (page: Page, text: string) =>
  page.evaluate(
    (needle) =>
      document.documentElement.outerHTML.includes(needle) ||
      [...document.querySelectorAll("input, textarea")].some((field) =>
        (field as HTMLInputElement).value.includes(needle),
      ),
    text,
  );

/** Whether the header, the account control included, stays inside the screen at each width. */
async function headerFits(page: Page, widths: readonly number[]): Promise<void> {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    // The page changes its layout when the window is resized.
    await page.waitForTimeout(150);
    const state = await page.evaluate(() => {
      const bar = document.querySelector(".topbar")!;
      const account = bar.querySelector(".account-button, .sign-in")!.getBoundingClientRect();
      return {
        width: window.innerWidth,
        sideways: document.documentElement.scrollWidth > window.innerWidth,
        clipped: bar.scrollWidth > bar.clientWidth,
        inside: account.left >= 0 && account.right <= window.innerWidth,
      };
    });
    assert.deepEqual(
      state,
      { width, sideways: false, clipped: false, inside: true },
      `the header at ${width}px`,
    );
  }
}

const WIDTHS = [320, 360, 375, 480, 600, 767, 768, 900, 1024, 1280, 1440];

/** A test whose server answers `api/session` with something the page cannot use. */
function unreadableSession(label: string, body: string, type: string): Test {
  let logged: string[] = [];
  let asked = 0;
  return {
    name: `not JSON, ${label} from api/session: the header still offers sign-in, nothing is logged, the page works`,
    async setup({ page, context }) {
      logged = recordLogs(page);
      await context.route("**/api/session", (route) => {
        asked++;
        return route.fulfill({ status: 200, contentType: type, body });
      });
    },
    async run({ page, url }) {
      assert.equal(asked, 1, "api/session was asked once");
      const signIn = page.locator(".topbar").getByRole("link", { name: "Sign in" });
      assert.equal(await signIn.count(), 1);
      assert.equal(await signIn.getAttribute("href"), signInHref(url));
      assert.equal(await page.locator(".topbar .account-button").count(), 0);
      // The page works as it always has: a template opens, and the canvas draws it.
      await openTemplate(page, "c4");
      assert.ok((await page.locator('#app .content g[data-role="element"]').count()) >= 3);
      assert.deepEqual(logged, [], "nothing was logged");
    },
  };
}

/**
 * Ana signed in, from the header to a revoked token, in the words of a language: the menu and its
 * keys, the sign-out form, the tokens dialog (a token is shown once and gone when the dialog
 * closes; a revocation asks first) and the quota.
 */
async function accountFlow(t: SignedIn, m: typeof en, shot: string): Promise<void> {
  const { page, context, origin, tokens, usage } = t;
  const a = m.account;
  const k = m.tokens;
  const topbar = page.locator(".topbar");
  /** The words a sentence puts before its parameter. */
  const lead = (sentence: (when: string) => string) => sentence("\u0001").split("\u0001")[0]!;

  // The header: the person, not the sign-in link.
  assert.equal(await topbar.getByRole("link", { name: a.signIn }).count(), 0, "no sign-in link");
  const button = topbar.getByRole("button", { name: a.button("Ana") });
  assert.equal(await button.count(), 1);
  assert.equal(await button.getAttribute("aria-haspopup"), "menu");
  assert.equal(await button.getAttribute("aria-expanded"), "false");
  assert.equal(await button.locator(".account-name").textContent(), "Ana");
  const avatar = button.locator("img.account-avatar");
  assert.equal(await avatar.getAttribute("src"), `${origin}/favicon.svg`);
  assert.equal(await avatar.getAttribute("alt"), "", "the name is beside the picture");
  assert.equal(await avatar.getAttribute("referrerpolicy"), "no-referrer");
  const drawn = await avatar.evaluate((image) =>
    (image as HTMLImageElement).decode().then(
      () => true,
      () => false,
    ),
  );
  assert.equal(drawn, true, "the picture loads");

  // The menu: central account first, product settings, tokens and sign-out, with menu keys.
  const menu = page.locator("#menu-account");
  assert.equal(await menu.isVisible(), false);
  assert.equal(usage.requests, 0, "nothing asks what the account holds before the menu opens");
  await button.click();
  assert.equal(await menu.isVisible(), true);
  assert.equal(await button.getAttribute("aria-expanded"), "true");
  assert.deepEqual(await menu.getByRole("menuitem").allTextContents(), [
    a.meltemiAccount,
    a.account,
    a.tokens,
    a.signOut,
  ]);
  assert.equal((await focused(page)).label, a.meltemiAccount, "the first entry has the focus");
  const personal = menu.getByRole("menuitem", { name: a.meltemiAccount, exact: true });
  assert.equal(
    await personal.getAttribute("href"),
    `${origin}/account/profile?lang=${shot}&environment=production`,
  );
  assert.equal(await personal.getAttribute("target"), null, "central account uses this tab");

  // What the account holds: words under the entries, and two thin meters that are for the eye only.
  // It was asked for as the menu opened, and arrives without moving the focus.
  const held = page.locator(".account-usage");
  await held.waitFor();
  assert.equal(usage.requests, 1);
  assert.equal(await held.getAttribute("role"), "group");
  assert.equal(await held.getAttribute("aria-label"), m.cloud.usage.label);
  const mebibytes = shot === "es" ? "5,2 MiB" : "5.2 MiB";
  assert.deepEqual(await held.locator(".usage-text").allTextContents(), [
    m.cloud.projects.count(3, 100),
    m.cloud.usage.storage(mebibytes, "200 MiB"),
  ]);
  assert.deepEqual(
    await held
      .locator("meter")
      .evaluateAll((meters) =>
        meters.map((meter) => [
          (meter as HTMLMeterElement).value,
          (meter as HTMLMeterElement).max,
          meter.getAttribute("aria-hidden"),
        ]),
      ),
    [
      [3, 100, "true"],
      [5_453_333, 209_715_200, "true"],
    ],
  );
  assert.equal(
    await menu.locator(".account-usage").count(),
    0,
    "the menu proper holds entries only",
  );
  assert.equal(await menu.getAttribute("role"), "menu");
  assert.equal((await focused(page)).label, a.meltemiAccount, "the numbers do not take the focus");
  await page.screenshot({ path: join(output, `account-menu-${shot}.png`) });
  const press = async (key: string) => {
    await page.keyboard.press(key);
    return (await focused(page)).label;
  };
  assert.equal(await press("ArrowDown"), a.account);
  assert.equal(await press("ArrowDown"), a.tokens);
  assert.equal(await press("ArrowDown"), a.signOut);
  assert.equal(await press("ArrowDown"), a.meltemiAccount, "the arrow keys go round");
  assert.equal(await press("ArrowUp"), a.signOut);
  assert.equal(await press("Home"), a.meltemiAccount);
  assert.equal(await press("End"), a.signOut);
  await page.keyboard.press("Escape");
  assert.equal(await menu.isVisible(), false);
  assert.equal((await focused(page)).label, a.button("Ana"), "Escape gives the focus back");
  // From the button, the arrow keys open the menu: Up on its last entry.
  assert.equal(await press("ArrowUp"), a.signOut);
  assert.equal(await menu.isVisible(), true);
  // A click elsewhere closes it.
  await page.locator(".brand").click();
  assert.equal(await menu.isVisible(), false);
  assert.equal(await button.getAttribute("aria-expanded"), "false");

  // "Diagrams settings" opens the product panel at Profile, in this page: no tab, no frame.
  await button.click();
  const account = menu.getByRole("menuitem", { name: a.account, exact: true });
  assert.equal(await account.getAttribute("href"), null, "Account is no link to another site");
  const pagesBefore = context.pages().length;
  await account.click();
  const panel = page.locator("dialog.settings[open]");
  await panel.waitFor();
  assert.equal(context.pages().length, pagesBefore, "no tab was opened");
  assert.equal(await page.locator("iframe").count(), 0, "no frame was opened");
  assert.equal(await panel.locator("h2").first().textContent(), m.accountPanel.title);
  const profileTab = panel.getByRole("tab", { name: m.accountPanel.sections.profile });
  assert.equal(await profileTab.getAttribute("aria-selected"), "true");
  assert.equal(
    (await focused(page)).label,
    m.accountPanel.sections.profile,
    "the tab has the focus",
  );
  assert.equal(await menu.isVisible(), false, "choosing an entry closes the menu");
  await page.keyboard.press("Escape");
  await until(page, "the panel to close", () => document.querySelector("dialog") === null);
  assert.equal((await focused(page)).label, a.button("Ana"), "the focus comes back to the button");

  // "Sign out" is a form that posts to the identity service with the page as return address. It is
  // watched, not sent: the service is another site.
  await button.click();
  const form = menu.locator("form");
  assert.equal(await form.getAttribute("method"), "post");
  assert.equal(await form.getAttribute("action"), "https://id.meltemi.dev/logout");
  assert.equal(await form.locator('input[type="hidden"][name="return_to"]').count(), 1);
  await page.evaluate(() => {
    // The address has a query and a fragment: only the page and its query come back.
    history.replaceState(null, "", "?x=1#frag");
    localStorage.clear();
    document.addEventListener("submit", (event) => {
      event.preventDefault();
      const sent = event.target as HTMLFormElement;
      (window as unknown as { signedOut: unknown }).signedOut = {
        action: sent.action,
        method: sent.method,
        fields: [...new FormData(sent).entries()],
      };
    });
  });
  await form.getByRole("menuitem", { name: a.signOut }).click();
  const signedOut = await page.evaluate(
    () => (window as unknown as { signedOut: unknown }).signedOut,
  );
  assert.deepEqual(signedOut, {
    action: "https://id.meltemi.dev/logout",
    method: "post",
    fields: [["return_to", `${origin}/index.html?x=1`]],
  });
  const kept = await page.evaluate(
    () => localStorage.getItem("meltemi-playground:project:v1") !== null,
  );
  assert.equal(kept, true, "the work is kept before the page is left");
  await page.keyboard.press("Escape");

  // "API tokens" opens the panel at that section, with its tab focused and the tokens listed.
  await button.click();
  await menu.getByRole("menuitem", { name: a.tokens, exact: true }).click();
  const dialog = page.locator("dialog[open]");
  assert.equal(await dialog.locator("h2").first().textContent(), m.accountPanel.title);
  assert.equal(
    await dialog
      .getByRole("tab", { name: m.accountPanel.sections.tokens })
      .getAttribute("aria-selected"),
    "true",
  );
  assert.equal(await menu.isVisible(), false);
  assert.equal(
    (await focused(page)).label,
    m.accountPanel.sections.tokens,
    "the tab has the focus",
  );
  const rows = dialog.locator(".token-row");
  await rows.first().waitFor();
  assert.deepEqual(await rows.locator(".token-name").allTextContents(), ["laptop", "CI"]);
  const meta = await rows.locator(".token-meta").allTextContents();
  assert.ok(
    meta[0]!.startsWith(lead(k.createdAt)) && meta[0]!.includes(` · ${lead(k.lastUsedAt)}`),
    meta[0],
  );
  assert.ok(
    meta[1]!.startsWith(lead(k.createdAt)) && meta[1]!.endsWith(` · ${k.neverUsed}`),
    meta[1],
  );
  assert.equal(await dialog.locator(".token-count").textContent(), k.count(2, 20));
  assert.equal(await dialog.getByRole("button", { name: k.revokeToken("laptop") }).count(), 1);

  // A name is needed, and a refused name never reaches the service.
  const nameField = dialog.getByLabel(k.name, { exact: true });
  await dialog.getByRole("button", { name: k.create, exact: true }).click();
  assert.equal(await dialog.locator(".tokens-section .field-problem").textContent(), k.needName);
  assert.equal(tokens.sent("POST").length, 0);
  assert.equal((await focused(page)).tag, "INPUT", "the name field has the focus again");

  // A token is made with its name, shown once, and the list catches up.
  await nameField.fill("ci build");
  await page.keyboard.press("Enter");
  await until(page, "the new token", () => document.querySelector(".token-value") !== null);
  const secret = tokens.secret("t11");
  const field = dialog.locator(".token-value");
  assert.equal(await field.inputValue(), secret);
  assert.equal(await field.getAttribute("readonly"), "");
  assert.equal(await dialog.locator(".token-status").textContent(), k.made("ci build"));
  assert.equal(
    await dialog.locator(".token-reveal p").first().textContent(),
    k.copyNow("ci build"),
  );
  assert.equal(await nameField.inputValue(), "", "the name field is empty again");
  assert.deepEqual(await focused(page), { label: k.copy, tag: "BUTTON", inDialog: true });
  await until(
    page,
    "the list to hold three tokens",
    () => document.querySelectorAll("dialog[open] .token-row").length === 3,
  );
  assert.deepEqual(await rows.locator(".token-name").allTextContents(), [
    "ci build",
    "laptop",
    "CI",
  ]);
  assert.equal(await dialog.locator(".token-count").textContent(), k.count(3, 20));
  assert.deepEqual(tokens.sent("POST"), [
    { method: "POST", path: "/api/tokens", type: "application/json", body: { name: "ci build" } },
  ]);
  await dialog.getByRole("button", { name: k.copy }).click();
  await until(
    page,
    "the token to be copied",
    (text) => document.querySelector(".token-reveal .field-hint")?.textContent === text,
    k.copied,
  );
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), secret);
  await page.screenshot({ path: join(output, `tokens-${shot}.png`) });

  // Closing the panel drops the token from the page, and the focus returns to the button.
  await dialog.getByRole("button", { name: m.dialog.close, exact: true }).last().click();
  await until(page, "the dialog to close", () => document.querySelector("dialog") === null);
  assert.equal(await pageHolds(page, secret), false, "the token is nowhere once the dialog closes");
  assert.equal(await page.locator(".token-value").count(), 0);
  assert.equal((await focused(page)).label, a.button("Ana"));
  await button.click();
  await menu.getByRole("menuitem", { name: a.tokens, exact: true }).click();
  await rows.first().waitFor();
  assert.equal(await dialog.locator(".token-reveal").isVisible(), false);
  assert.equal(await pageHolds(page, secret), false, "reopened, the dialog does not show it again");
  assert.equal(await rows.count(), 3);

  // A revocation asks first; Cancel revokes nothing.
  const revoke = dialog.getByRole("button", { name: k.revokeToken("ci build") });
  await revoke.click();
  const confirm = page.locator("dialog[open]").last();
  assert.equal(await confirm.locator("h2").textContent(), k.revokeTitle);
  assert.equal(await confirm.locator(".dialog-body p").textContent(), k.revokeMessage("ci build"));
  await confirm.getByRole("button", { name: m.dialog.cancel, exact: true }).click();
  await until(
    page,
    "the question to close",
    () => document.querySelectorAll("dialog[open]").length === 1,
  );
  assert.equal(tokens.sent("DELETE").length, 0, "Cancel revokes nothing");
  assert.equal(await rows.count(), 3);
  await revoke.click();
  await page
    .locator("dialog[open]")
    .last()
    .getByRole("button", { name: k.revokeConfirm, exact: true })
    .click();
  await until(
    page,
    "the token to go",
    () => document.querySelectorAll("dialog[open] .token-row").length === 2,
  );
  assert.deepEqual(
    tokens.sent("DELETE").map((request) => request.path),
    ["/api/tokens/t11"],
  );
  assert.equal(await dialog.locator(".token-status").textContent(), k.revoked("ci build"));
  assert.deepEqual(await rows.locator(".token-name").allTextContents(), ["laptop", "CI"]);
  assert.deepEqual(await focused(page), {
    label: k.revokeToken("laptop"),
    tag: "BUTTON",
    inDialog: true,
  });

  // At the quota the service refuses, and the page says so in its language.
  tokens.quotaReached = true;
  await nameField.fill("one more");
  await page.keyboard.press("Enter");
  await until(
    page,
    "the quota to be explained",
    (text) =>
      document.querySelector("dialog[open] .tokens-section .field-problem")?.textContent === text,
    k.quota(20),
  );
  assert.equal(await dialog.locator(".token-reveal").isVisible(), false);
  await page.keyboard.press("Escape");
  await until(page, "the dialog to close", () => document.querySelector("dialog") === null);
}

/** The browser host preserves tab state, drafts and source edits through its real render cycle. */
async function inspectorTabsFlow(
  page: Page,
  words: typeof canvasEn.inspector,
  language: string,
): Promise<void> {
  await analysed(page);
  const api = page.locator('#app .content g[data-id="api"][data-role="element"]').first();
  await api.click();
  const aside = page.locator("#mdg-inspector");
  await aside.getByRole("heading", { level: 2, name: /\bapi$/i }).waitFor();
  const keys = ["style", "text", "layout", "effects", "details"] as const;
  const tab = (key: (typeof keys)[number]) => aside.locator(`#mdg-inspector-tab-${key}`);
  assert.equal(
    await aside.getByRole("tablist", { name: words.categories, exact: true }).count(),
    1,
  );
  assert.deepEqual(
    await aside.getByRole("tab").allTextContents(),
    keys.map((key) => words.tabs[key]),
  );

  const active = async (key: (typeof keys)[number]) => {
    const state = await aside.evaluate((root) =>
      [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')].map((button) => {
        const panel = document.getElementById(button.getAttribute("aria-controls") ?? "");
        return {
          id: button.id,
          selected: button.getAttribute("aria-selected"),
          tabIndex: button.tabIndex,
          controls: panel?.id,
          labelledBy: panel?.getAttribute("aria-labelledby"),
          hidden: panel?.hidden,
        };
      }),
    );
    assert.deepEqual(
      state,
      keys.map((item) => ({
        id: `mdg-inspector-tab-${item}`,
        selected: String(item === key),
        tabIndex: item === key ? 0 : -1,
        controls: `mdg-inspector-panel-${item}`,
        labelledBy: `mdg-inspector-tab-${item}`,
        hidden: item !== key,
      })),
      "one exposed panel, roving focus and reciprocal tab/panel labels",
    );
    assert.equal(await aside.getByRole("tabpanel").count(), 1);
  };

  await active("style");
  const fill = aside.locator('[data-field="style.fill"]');
  const size = aside.locator("#mdg-field-style-fontSize");
  assert.equal(await fill.isVisible(), true);
  assert.equal(await size.count(), 1, "the hidden text control remains mounted");
  assert.equal(await size.isVisible(), false);
  await tab("style").focus();
  await page.keyboard.press("ArrowRight");
  await active("text");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "mdg-inspector-tab-text");
  assert.equal(await fill.isVisible(), false);
  assert.equal(await size.isVisible(), true);
  await page.keyboard.press("End");
  await active("details");
  await page.keyboard.press("Home");
  await active("style");
  await page.keyboard.press("ArrowLeft");
  await active("details");
  await page.keyboard.press("ArrowRight");
  await active("style");

  await tab("text").click();
  const before = await code(page);
  await size.fill("23x");
  await tab("style").click();
  await tab("text").click();
  assert.equal(await size.inputValue(), "23x", "switching tabs preserves an invalid draft");
  assert.notEqual(await size.getAttribute("aria-invalid"), null);
  assert.equal(await code(page), before, "an invalid draft never modifies the source");
  await size.fill("23");
  await size.press("Enter");
  await analysed(page);
  assert.match(await code(page), /style api \{[^}]*fontSize 23/);
  await active("text");
  assert.equal(await size.inputValue(), "23");
  await page.locator('#app .content g[data-id="db"][data-role="element"]').first().click();
  await aside.getByRole("heading", { level: 2, name: /\bdb$/i }).waitFor();
  await active("text");
  assert.equal(await size.inputValue(), "", "the database inherits its text size");
  await api.click();
  await aside.getByRole("heading", { level: 2, name: /\bapi$/i }).waitFor();
  await active("text");
  assert.equal(await size.inputValue(), "23", "the edit survives selection changes");
  await page.screenshot({ path: join(output, `inspector-tabs-${language}.png`) });
}

/** What the page reports of a sea it showed (`window.meltemiSea`, src/sea.ts). */
interface SeaSeen {
  readonly renderer: string;
  readonly frames: number;
  readonly requested: number;
  readonly rested: boolean;
  readonly progress: number;
  readonly links: number;
  readonly boats: number;
  readonly shown: boolean;
}

/** The last sea of a moment the page showed, as it is now, or null when it showed none. */
function seaSeen(page: Page, moment: "boot" | "empty"): Promise<SeaSeen | null> {
  return page.evaluate((m) => {
    const seas = (window as unknown as { meltemiSea?: Record<string, SeaSeen | undefined> })
      .meltemiSea;
    const sea = seas?.[m];
    return sea ? { ...sea } : null;
  }, moment);
}

/** When the page started and when the load screen's sea dissolved, from the page's first moment. */
interface StartTimes {
  start?: number;
  leaving?: number;
  gone?: number;
  /** The load screen's sea when the page started. */
  sea?: SeaSeen | null;
}

/** Runs in the page before its scripts: records `StartTimes` as `window.startTimes`. */
function recordStart(): void {
  const times: StartTimes = {};
  (window as unknown as { startTimes: StartTimes }).startTimes = times;
  let seen = false;
  new MutationObserver(() => {
    const now = performance.now();
    const root = document.getElementById("playground");
    if (times.start === undefined && root && !root.classList.contains("loading")) {
      times.start = now;
      const sea = (window as unknown as { meltemiSea?: { boot?: SeaSeen } }).meltemiSea?.boot;
      times.sea = sea ? { ...sea } : null;
    }
    const layer = document.querySelector(".boot-sea");
    if (layer) seen = true;
    if (times.leaving === undefined && layer?.classList.contains("leaving")) times.leaving = now;
    if (seen && times.gone === undefined && !layer) times.gone = now;
  }).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class"],
  });
}

const startTimes = (page: Page) =>
  page.evaluate(() => (window as unknown as { startTimes: StartTimes }).startTimes);

/** Holds the page's templates back, so the load screen shows for that long. */
async function slowStart(page: Page, ms: number): Promise<void> {
  await page.route(/\/templates\.json$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.continue();
  });
}

/** Whether a layer of the page changes what is on the screen: shown against hidden. */
async function drawsSomething(page: Page, selector: string): Promise<boolean> {
  const layer = page.locator(selector).first();
  const clip = (await layer.boundingBox())!;
  const shown = await page.screenshot({ clip });
  await layer.evaluate((element) => ((element as HTMLElement).style.visibility = "hidden"));
  const hidden = await page.screenshot({ clip });
  await layer.evaluate((element) => ((element as HTMLElement).style.visibility = ""));
  return !shown.equals(hidden);
}

/** Empties the page's project: the canvas has nothing to draw, and its sea has drawn. */
async function emptyProject(page: Page): Promise<void> {
  await page.evaluate(() =>
    (
      window as unknown as {
        meltemiPlayground: { replaceProject(files: [string, string][], open?: string): void };
      }
    ).meltemiPlayground.replaceProject([]),
  );
  await until(page, "the empty canvas's sea", () => {
    const sea = (window as unknown as { meltemiSea?: { empty?: SeaSeen } }).meltemiSea?.empty;
    return sea?.shown === true && sea.frames > 0;
  });
}

const tests: Test[] = [
  ...(["en", "es"] as const).map((language): Test => ({
    name: `local workspace: ${language} has no account or sharing controls and preserves browser work`,
    locale: language === "es" ? "es-CL" : "en-US",
    async setup({ page, origin }) {
      const id = "abcdefghij0123456789";
      await page.route("**/api/session", (route) =>
        route.fulfill({
          json: {
            mode: "local-single-user",
            user: { sub: "local-owner", name: "Local workspace", picture: "" },
            defaultProject: { id, url: `${origin}/?project=${id}` },
          },
        }),
      );
      const flow = templates.find((template) => template.name === "flow")!;
      await page.addInitScript((files) => {
        localStorage.setItem(
          "meltemi-playground:project:v1",
          JSON.stringify({
            v: 1,
            files,
            open: Object.keys(files).find((path) => path.endsWith(".meltemi")),
          }),
        );
      }, flow.files);
    },
    async run({ page, url }) {
      await page.goto(new URL("?account=administration&environment=staging", url).href);
      await ready(page);
      const words = language === "es" ? es : en;
      assert.equal(new URL(page.url()).searchParams.has("account"), false);
      assert.equal(
        await page.locator('a[href*="/admin/"], a[href*="/account/profile"]').count(),
        0,
      );
      assert.equal(
        await page.locator(".local-workspace-label").textContent(),
        words.localWorkspace.label,
      );
      assert.equal(await page.locator(".sign-in, .account-button, .account-menu").count(), 0);
      assert.equal(
        await page
          .locator(".topbar")
          .getByRole("button", { name: words.header.share, exact: true })
          .count(),
        0,
      );
      assert.equal(await page.locator(".live-chip").count(), 0);
      assert.equal(
        await page.evaluate(() =>
          document.querySelector("#playground")?.getAttribute("data-cloud"),
        ),
        null,
      );
      await page
        .getByRole("button", { name: words.localWorkspace.setUpAgent, exact: true })
        .click();
      assert.equal(
        await page.locator(".status-text").textContent(),
        words.localWorkspace.openProject,
      );
      assert.equal(await page.locator("dialog[open]").count(), 0);
      assert.equal(await page.evaluate(() => document.cookie), "");
    },
  })),
  {
    name: "central account navigation: an anonymous administration address stays usable without gaining account access",
    async run({ page, context, url }) {
      const administration: string[] = [];
      await context.route(/\/api\/admin(?:\/|\?|$)/, (route) => {
        administration.push(route.request().url());
        return route.fulfill({ status: 404, json: { code: "not-found" } });
      });
      await page.goto(new URL("?account=administration&environment=staging", url).href);
      await ready(page);
      assert.equal(new URL(page.url()).searchParams.has("account"), false);
      assert.equal(await page.locator(".topbar .sign-in").count(), 1);
      assert.equal(await page.locator(".account-button, dialog.settings[open]").count(), 0);
      assert.equal(
        await page.locator('a[href*="/admin/"], a[href*="/account/profile"]').count(),
        0,
      );
      assert.deepEqual(administration, []);
    },
  },
  {
    name: "properties: focused tabs in English preserve drafts, keyboard access and source edits",
    run: ({ page }) => inspectorTabsFlow(page, canvasEn.inspector, "en"),
  },
  {
    name: "properties: focused tabs in Spanish preserve drafts, keyboard access and source edits",
    locale: "es-CL",
    run: ({ page }) => inspectorTabsFlow(page, canvasEs.inspector, "es"),
  },
  {
    name: "fonts: the font picker's rows swap to their faces as the files arrive",
    async run({ page }) {
      await analysed(page);
      const api = page.locator('#app .content g[data-id="api"][data-role="element"]');
      await api.click();
      await page.locator("#mdg-inspector-tab-text").click();
      const button = page.locator('#app .strip [data-field="style.font"] button.font-button');
      await button.click();
      const picker = page.getByRole("dialog", { name: "Fonts" });
      await picker.waitFor({ state: "visible" });
      // Every row is there at once, at one height, drawn in its face once its files arrive. The
      // layout height, which the popover's opening scale does not change.
      await picker.locator('[data-family="Caveat"]').waitFor();
      const heights = await picker
        .locator(".font-option[data-family]")
        .evaluateAll((rows) => [...new Set(rows.map((r) => (r as HTMLElement).offsetHeight))]);
      assert.equal(heights.length, 1, `one row height: ${heights.join(", ")}`);
      await until(
        page,
        "Caveat's row in its face",
        () => document.querySelector('.font-picker [data-family="Caveat"]:not(.waiting)') !== null,
      );
      await page.waitForFunction(() => document.fonts.check('14px "mdg-font Caveat"'));
      await page.keyboard.type("cav");
      await page.keyboard.press("Enter");
      await analysed(page);
      assert.match(await code(page), /style api \{ font "Caveat" \}/);
      // The button shows the family once the strip is drawn for it; Caveat's files, fetched for the
      // label it now measures, draw the inspector again when they arrive, so the picture is taken
      // after the page has nothing left to fetch, and again if a late drawing replaced the strip.
      await page
        .locator('#app .strip [data-field="style.font"] button.font-button[data-family="Caveat"]')
        .waitFor();
      await until(page, "nothing left to fetch", () => {
        const studio = (
          window as unknown as {
            meltemiPlayground: { studio: { environment: { fonts: { busy: boolean } } } };
          }
        ).meltemiPlayground.studio;
        return !studio.environment.fonts.busy;
      });
      for (let attempt = 1; ; attempt++) {
        try {
          await page
            .locator("#mdg-inspector-panel-text .strip")
            .screenshot({ path: join(output, "font-strip.png") });
          break;
        } catch (error) {
          if (attempt === 3) throw error;
          await page.waitForTimeout(200);
        }
      }
    },
  },
  {
    name: "fonts: a family named in the code is fetched then, and the startup set stays the templates'",
    async setup({ context }) {
      const fonts: string[] = [];
      (globalThis as { __fontRequests?: string[] }).__fontRequests = fonts;
      context.on("request", (request) => {
        const match = /\/assets\/fonts\/(.+)$/.exec(new URL(request.url()).pathname);
        if (match) fonts.push(decodeURIComponent(match[1]!));
      });
    },
    async run({ page }) {
      const fonts = (globalThis as { __fontRequests?: string[] }).__fontRequests!;
      await analysed(page);
      const fresh = [
        "roboto",
        "open-sans",
        "lato",
        "montserrat",
        "poppins",
        "nunito",
        "merriweather",
        "lora",
        "playfair-display",
        "roboto-mono",
        "source-code-pro",
        "caveat",
        "comic-neue",
      ];
      const ofFresh = (paths: readonly string[]) =>
        paths.filter((p) => fresh.some((name) => p.startsWith(`@fontsource/${name}/`)));
      assert.deepEqual(ofFresh(fonts), [], "no new family before a text names it");
      const before = fonts.length;
      await caretAfter(page, '  db[("Database")]');
      await page.keyboard.type('\n  style api { font "Roboto" }');
      await analysed(page);
      await until(page, "api drawn in Roboto", () =>
        [
          ...document.querySelectorAll('#app .content g[data-id="api"][data-role="element"] text'),
        ].some((t) => (t.getAttribute("font-family") ?? "").startsWith("Roboto")),
      );
      const asked = fonts.slice(before);
      assert.ok(
        asked.some((p) => p.startsWith("@fontsource/roboto/files/roboto-latin-")),
        `a Roboto subset was fetched: ${asked.join(", ")}`,
      );
      assert.deepEqual(
        ofFresh(asked).filter((p) => !p.startsWith("@fontsource/roboto/")),
        [],
        "only Roboto",
      );
    },
  },
  {
    name: "fonts: a family whose files are missing is measured with the fallback, and the page works",
    async setup({ context }) {
      await context.route(/\/assets\/fonts\/@fontsource\/caveat\//, (route) =>
        route.fulfill({ status: 404, body: "" }),
      );
    },
    allowedErrors: [/404/],
    async run({ page }) {
      await analysed(page);
      await caretAfter(page, '  db[("Database")]');
      await page.keyboard.type('\n  style db { font "Caveat" }');
      await analysed(page);
      await until(page, "db drawn naming Caveat", () =>
        [
          ...document.querySelectorAll('#app .content g[data-id="db"][data-role="element"] text'),
        ].some((t) => (t.getAttribute("font-family") ?? "").startsWith("Caveat")),
      );
      // The rest of the page goes on: the problems list and the other boxes.
      assert.ok((await page.locator('#app .content g[data-role="element"]').count()) >= 3);
      assert.equal(await page.locator("#problems-title").textContent(), "No problems");
    },
  },
  {
    name: "opens the flow template with its code, the canvas and no problem",
    async run({ page }) {
      await expectOpen(page, "diagrams/overview.meltemi");
      assert.match(await code(page), /diagram overview: flow/);
      assert.equal(await page.locator("#problems-title").textContent(), "No problems");
      assert.ok((await page.locator('#app .content g[data-role="element"]').count()) >= 3);
      assert.ok(
        (await page.locator(".code-highlight .hl-keyword").count()) > 3,
        "keywords are coloured",
      );
      assert.ok(
        (await page.locator(".code-highlight .hl-variable").count()) > 3,
        "ids are coloured",
      );
      for (const button of await page.locator(".topbar button").all()) {
        const name = (await button.getAttribute("aria-label")) ?? (await button.textContent());
        assert.ok(name?.trim(), "every button of the header has a name");
      }
      await page.screenshot({ path: join(output, "flow.png") });
    },
  },
  {
    name: "ships _headers for the Worker's assets, a plain file to a static server",
    async run({ page }) {
      const headers = await page.request.get(new URL("_headers", page.url()).href);
      assert.equal(headers.status(), 200);
      const text = await headers.text();
      assert.match(text, /^\/\*\n {2}Content-Security-Policy: frame-ancestors 'self'\n/);
      assert.match(text, /X-Content-Type-Options: nosniff/);
      assert.ok(existsSync(join(dist, "_headers")));
    },
  },
  {
    name: "draws again after typing, underlines problems and lists them with their lines",
    async run({ page }) {
      await caretAfter(page, 'db[("Database")]');
      await page.keyboard.press("Enter");
      await page.keyboard.type('style missing { fill "#fff" }');
      await analysed(page);
      assert.match((await page.locator("#problems-title").textContent()) ?? "", /1 error/);
      assert.match(
        (await page.locator(".problem-list").first().textContent()) ?? "",
        /ref\.unknown-element · line 12/,
      );
      assert.equal(await page.locator(".code-marks .mark-error").textContent(), "missing");
      assert.equal(await page.locator(".code-line.has-error").count(), 1);
      await page.keyboard.press("Control+a");
      await page.keyboard.press("Backspace");
      await page.keyboard.type('diagram d: flow {\nshop["Shop"]\norders["Orders"]\nshop -> orders');
      // Enter would accept the suggestion for the word just typed, as in VS Code.
      await page.keyboard.press("Escape");
      await page.keyboard.type("\n}");
      await analysed(page);
      await until(
        page,
        "two elements drawn",
        () => document.querySelectorAll('#app .content g[data-role="element"]').length === 2,
      );
      assert.equal(
        await code(page),
        'diagram d: flow {\n  shop["Shop"]\n  orders["Orders"]\n  shop -> orders\n  }',
        "Enter indents after { and keeps the indentation",
      );
    },
  },
  {
    name: "completes, explains on hover, fixes, formats, renames and goes to definitions",
    async run({ page }) {
      await caretAfter(page, 'db[("Database")]');
      await page.keyboard.press("Enter");
      await page.keyboard.type("style db { shape ");
      await analysed(page);
      await page.keyboard.press("Control+Space");
      await page.locator("#code-completion").waitFor();
      const options = await page.locator("#code-completion [role=option]").allTextContents();
      for (const shape of ["cylinder", "hexagon", "cloud", "person"]) {
        assert.ok(
          options.some((o) => o.startsWith(shape)),
          `${shape} among the shapes: ${options.join(", ")}`,
        );
      }
      await page.keyboard.type("cyl");
      await page.keyboard.press("Enter");
      await page.keyboard.type(" }");
      assert.match(await code(page), /style db \{ shape cylinder \}/);
      await analysed(page);

      // Hover a keyword.
      const area = await page.locator(".code-input").boundingBox();
      await page.mouse.move(area!.x + 30, area!.y + 8 + 3 * 20 + 10);
      await page.locator(".code-tooltip").waitFor({ state: "visible" });
      assert.match((await page.locator(".code-tooltip").textContent()) ?? "", /diagram/i);
      await page.mouse.move(area!.x + area!.width - 10, area!.y + area!.height - 10);

      // A quick fix for a misspelt property.
      await selectText(page, 'title "Overview"');
      await page.keyboard.type('titel "Overview"');
      await analysed(page);
      assert.match(
        (await page.locator(".problem-list").first().textContent()) ?? "",
        /prop\.unknown/,
      );
      await caretAfter(page, "titel", true);
      await page.keyboard.press("Control+.");
      await page.locator("#code-completion").waitFor();
      await page.keyboard.press("Enter");
      await analysed(page);
      assert.match(await code(page), /\n {2}title "Overview"/);

      // Formatting.
      await caretAfter(page, "direction LR", true);
      await page.keyboard.type("      ");
      await page.keyboard.press("Shift+Alt+F");
      await analysed(page);
      assert.match(await code(page), /\n {2}direction LR/);

      // Rename across the file.
      await caretAfter(page, 'api["API"]', true);
      await page.keyboard.press("F2");
      await page.locator(".code-rename").waitFor();
      await page.keyboard.press("Control+a");
      await page.keyboard.type("gateway");
      await page.keyboard.press("Enter");
      await analysed(page);
      const text = await code(page);
      assert.equal((text.match(/\bapi\b/g) ?? []).length, 0, text);
      assert.ok((text.match(/\bgateway\b/g) ?? []).length >= 3);

      // Definition: from a relation's end to the element.
      await caretAfter(page, "client -> gateway", false);
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("F12");
      const selected = await page
        .locator(".code-input")
        .evaluate((a: HTMLTextAreaElement) => a.value.slice(a.selectionStart, a.selectionEnd));
      assert.equal(selected, "gateway");
    },
  },
  {
    name: "writes canvas edits into the code, selects from the caret and undoes both as one history",
    async run({ page }) {
      await openTemplate(page, "free");
      const element = page
        .locator('#app .content g[data-id="browser"][data-role="element"]')
        .first();
      const box = (await element.boundingBox())!;
      const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const placement = /place browser at \((-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)\)/;
      const before = placement.exec(await code(page));
      assert.ok(before);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x + 30, start.y + 10, { steps: 4 });
      await page.mouse.move(start.x + 60, start.y + 20, { steps: 4 });
      await page.mouse.up();
      await until(
        page,
        "the drag written into the code",
        (old) =>
          !(document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(old),
        before[0],
      );
      const after = placement.exec(await code(page));
      assert.ok(after);
      assert.ok(Number(after[1]) > Number(before[1]), "moved right in the code");

      await caretAfter(page, "box db", false);
      await page.keyboard.press("ArrowLeft");
      await until(
        page,
        "db highlighted from the caret",
        () => document.querySelectorAll('#app .overlay .highlight[data-target="db"]').length === 1,
      );

      await page.keyboard.press("Control+z");
      await until(
        page,
        "the drag undone",
        (old) => (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(old),
        before[0],
      );
      await page.keyboard.press("Control+Shift+z");
      await until(
        page,
        "the drag redone",
        (moved) =>
          (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(moved),
        after[0],
      );
    },
  },
  {
    name: "creates a hexagon from the canvas's grid of shapes with F, typing and Enter",
    async run({ page }) {
      await page.locator("#app .stage").focus();
      await page.keyboard.press("f");
      const grid = page.locator("#app").getByRole("dialog", { name: "Shapes" });
      await grid.waitFor({ state: "visible" });
      assert.equal(await grid.getByRole("radio").count(), 24);
      await page.keyboard.type("hex");
      assert.equal(await grid.getByRole("radio").count(), 1);
      await page.keyboard.press("Enter");
      await until(page, "the hexagon written into the code", () =>
        /\n {2}style node1 \{ shape hexagon \}\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      // The grid fades out as it closes.
      await grid.waitFor({ state: "hidden", timeout: 1000 });
      assert.equal(
        await page.locator('#app .toolbar button[data-tool="node"]').getAttribute("data-shape"),
        "hexagon",
      );
    },
  },
  {
    name: "creates an empty shape from the canvas and adds its text in place with a double click",
    async run({ page }) {
      await page.locator("#app .stage").focus();
      await page.keyboard.press("f");
      await page.keyboard.type("agen");
      await page.keyboard.press("Enter");
      await until(page, "the empty agent written into the code", () =>
        /\n {2}node1\[""\]\n {2}style node1 \{ shape agent \}\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      // An empty shape opens no editor; a double click on it does.
      assert.equal(await page.locator("#app .inline").count(), 0);
      const node = page.locator('#app .content g[data-id="node1"][data-role="element"]').first();
      await node.waitFor();
      const box = (await node.boundingBox())!;
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height * 0.7);
      const inline = page.locator("#app textarea.inline");
      assert.equal(await inline.isVisible(), true);
      assert.equal(await inline.getAttribute("autocomplete"), "off");
      assert.equal(await inline.getAttribute("spellcheck"), "false");
      await page.keyboard.type("Planner");
      await page.keyboard.press("Shift+Enter");
      await page.keyboard.type("agent");
      await page.screenshot({ path: join(output, "inline-agent.png") });
      await page.keyboard.press("Enter");
      await until(page, "the two-line label written into the code", () =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(
          'node1["Planner\\nagent"]',
        ),
      );
      assert.equal(await page.locator("#app .inline").count(), 0);
    },
  },
  {
    name: "writes Participant spacing on a sequence diagram from the inspector",
    async run({ page }) {
      await page
        .locator(".code-input")
        .fill(
          'language "0.2"\n\ndiagram s: sequence {\n  participant a "A"\n  participant b "B"\n  a -> b: "Ask"\n}\n',
        );
      await analysed(page);
      await page.locator('#app .content g[data-id="b"][data-role="element"]').first().waitFor();
      await page.locator("#app .stage").focus();
      await page.keyboard.press("Escape");
      await page.locator("#mdg-inspector-tab-layout").click();
      const spacing = page.locator("#app #mdg-field-spacing");
      assert.equal(await spacing.getAttribute("placeholder"), "40");
      await spacing.fill("56");
      await spacing.press("Enter");
      await until(page, "the spacing written into the code", () =>
        /\n {2}spacing 56\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
    },
  },
  {
    name: "sequence: Activate on the toolbar writes the pair, and T writes a tag on the message",
    async run({ page }) {
      await page
        .locator(".code-input")
        .fill(
          'language "0.2"\n\ndiagram s: sequence {\n  participant a "A"\n  participant b "B"\n  a -> b: "Ask" as ask\n  b --> a: "OK" as ok\n}\n',
        );
      await analysed(page);
      // The message's group: its arrow alone is a line with no height, which never counts as shown.
      await page.locator('#app .content g[data-id="ask"][data-role="relation"]').first().waitFor();
      const arrow = page
        .locator('#app .content g[data-id="ask"][data-role="relation"] polyline')
        .first();
      const press = async () => {
        const box = (await arrow.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      };
      const activate = page.locator('#app .toolbar button[aria-label="Activate the receiver"]');
      assert.equal(await activate.getAttribute("title"), "Activate the receiver (Alt+A)");
      assert.equal(await activate.isDisabled(), true);
      await press();
      await until(page, "Activate enabled by the selected message", () => {
        const button = document.querySelector(
          '#app .toolbar button[aria-label="Activate the receiver"]',
        );
        return button instanceof HTMLButtonElement && !button.disabled;
      });
      await activate.click();
      await until(page, "the activation pair written into the code", () =>
        /as ask\n {2}activate b\n {2}b --> a: "OK" as ok\n {2}deactivate b\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      assert.equal(await activate.getAttribute("aria-pressed"), "true");
      // T on the selected message adds a tag and opens its pill's editor.
      await press();
      await page.keyboard.press("t");
      const editor = page.locator("#app textarea.inline");
      await editor.waitFor();
      assert.equal(await editor.inputValue(), "Tag");
      await page.keyboard.type("PKCE");
      await page.keyboard.press("Enter");
      await until(page, "the tag written into the code", () =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(
          'a -> b: "Ask" as ask { tag "PKCE" }',
        ),
      );
      await page
        .locator('#app .content g[data-id="ask"][data-role="tag"][data-tag="0"]')
        .first()
        .waitFor();
    },
  },
  {
    name: "draws a free line with the arrow tool and selects it",
    async run({ page }) {
      await page
        .locator(".code-input")
        .fill(
          'language "0.2"\n\ndiagram s: free {\n  layout manual\n  box a "A"\n  placement {\n    place a at (126, 112)\n  }\n}\n',
        );
      await analysed(page);
      const a = page.locator('#app .content g[data-id="a"][data-role="element"]').first();
      await a.waitFor();
      const box = (await a.boundingBox())!;
      await page.locator("#app .stage").focus();
      await page.keyboard.press("r");
      // Below the box, on empty canvas: a press, a drag past the threshold and a release.
      const from = { x: box.x + 10, y: box.y + box.height + 120 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 100, from.y, { steps: 4 });
      await page.mouse.move(from.x + 220, from.y, { steps: 4 });
      assert.equal(await page.locator("#app .overlay .line-ghost").count(), 1);
      await page.mouse.up();
      await until(page, "the line written into the code", () =>
        /\n {2}line line1 from \(\d+, \d+\) to \(\d+, \d+\)\n {2}style line1 \{ arrowhead triangle \}\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      // Selected: its outline and the handles of its points, no frame.
      await until(
        page,
        "the line's handles",
        () => document.querySelectorAll('#app .overlay [data-handle^="linePoint:"]').length === 2,
      );
      assert.equal(await page.locator('#app .overlay [data-handle^="resize:"]').count(), 0);
      assert.match((await page.locator("#app .inspector h2").textContent()) ?? "", /line1/i);
      await page.screenshot({ path: join(output, "line-drawn.png") });
    },
  },
  {
    name: "points with K on the canvas: a trail is drawn, nothing is selected and the code is untouched",
    async run({ page }) {
      const code = () =>
        page.locator(".code-input").evaluate((area: HTMLTextAreaElement) => area.value);
      const before = await code();
      const api = page.locator('#app .content g[data-id="api"][data-role="element"]').first();
      await api.waitFor();
      const box = (await api.boundingBox())!;
      await page.locator("#app .stage").focus();
      await page.keyboard.press("k");
      assert.equal(
        await page
          .locator('#app .toolbar button[aria-label="Pointer"]')
          .getAttribute("aria-pressed"),
        "true",
      );
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 + 20, { steps: 8 });
      await until(page, "a trail drawn on the presence canvas", () => {
        const canvas = document.querySelector<HTMLCanvasElement>("#app .presence-trails");
        const data = canvas?.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height);
        return data !== undefined && data.data.some((value, i) => i % 4 === 3 && value > 0);
      });
      await page.screenshot({ path: join(output, "pointer-playground.png") });
      await page.mouse.up();
      // Nothing was pressed: no selection, no inspector for an element, the code as it was.
      assert.match((await page.locator("#app .inspector h2").textContent()) ?? "", /Diagram/i);
      assert.equal(await code(), before);
      await page.keyboard.press("Escape");
      assert.equal(
        await page
          .locator('#app .toolbar button[aria-label="Pointer"]')
          .getAttribute("aria-pressed"),
        "false",
      );
    },
  },
  {
    name: "creates a note with O on a free diagram, and attaches it by dropping the tool on a box",
    async run({ page }) {
      await page
        .locator(".code-input")
        .fill(
          'language "0.2"\n\ndiagram s: free {\n  layout manual\n  box a "A"\n  placement {\n    place a at (126, 112)\n  }\n}\n',
        );
      await analysed(page);
      const a = page.locator('#app .content g[data-id="a"][data-role="element"]').first();
      await a.waitFor();
      await page.locator("#app .stage").focus();
      await page.keyboard.press("o");
      await until(page, "the note written into the code", () =>
        /\n {2}note note1 "Note"\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      assert.equal(await page.locator("#app textarea.inline").inputValue(), "Note");
      await page.keyboard.press("Escape");
      // Dropping the palette's note tool on the box attaches the new note to it.
      const tool = (await page.locator('#app .toolbar button[data-tool="note"]').boundingBox())!;
      const box = (await a.boundingBox())!;
      await page.mouse.move(tool.x + tool.width / 2, tool.y + tool.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
      await page.mouse.up();
      await until(page, "the attached note written into the code", () =>
        /\n {2}note note2 "Note" on a\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      await until(
        page,
        "the leader drawn",
        () => document.querySelectorAll("#app .content polyline.leader").length === 1,
      );
      await page.screenshot({ path: join(output, "note-playground.png") });
    },
  },
  {
    name: "whiteboard: P draws a stroke on a free diagram: the code gains a pen, nothing is selected, the pen stays armed for a second one and Escape puts it away",
    async run({ page }) {
      await page
        .locator(".code-input")
        .fill(
          'language "0.2"\n\ndiagram s: free {\n  layout manual\n  box a "A"\n  placement {\n    place a at (126, 112)\n  }\n}\n',
        );
      await analysed(page);
      const a = page.locator('#app .content g[data-id="a"][data-role="element"]').first();
      await a.waitFor();
      const box = (await a.boundingBox())!;
      const pen = page.locator('#app .toolbar [data-split="pen"] > button.pen-button');
      const stroke = page.locator("#app .overlay path.pen-stroke");
      const selected = () =>
        page.evaluate(
          () =>
            (
              window as unknown as {
                meltemiPlayground: { studio: { session: { selected: readonly string[] } } };
              }
            ).meltemiPlayground.studio.session.selected,
        );
      /** The points written in `pen <id> [...]`. */
      const pointsOf = (text: string, id: string) => {
        const found = new RegExp(`\\n {2}pen ${id} \\[([^\\]]*)\\]`).exec(text);
        assert.ok(found, `no pen ${id} in\n${text}`);
        return [...found[1]!.matchAll(/\((-?[\d.]+), (-?[\d.]+)\)/g)].map((m) => ({
          x: Number(m[1]),
          y: Number(m[2]),
        }));
      };
      /** A press, a wave through three points 40 px apart and a release; `during` before the last leg. */
      const draw = async (from: { x: number; y: number }, during?: () => Promise<void>) => {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(from.x + 40, from.y - 14, { steps: 6 });
        await page.mouse.move(from.x + 80, from.y + 10, { steps: 6 });
        await during?.();
        await page.mouse.move(from.x + 120, from.y, { steps: 6 });
        await page.mouse.up();
      };
      await page.locator("#app .stage").focus();
      await page.keyboard.press("p");
      assert.equal(await pen.getAttribute("aria-pressed"), "true");
      assert.match((await page.locator("#app .status").textContent()) ?? "", /^Pen: drag/);
      // Below the box, on empty canvas.
      const before = await code(page);
      const from = { x: box.x + 10, y: box.y + box.height + 120 };
      await draw(from, async () => {
        // While the button is down: one path on the overlay, as the layout will draw it, and
        // nothing written.
        assert.equal(await stroke.count(), 1);
        assert.match(
          (await stroke.getAttribute("d")) ?? "",
          /^M [\d.-]+ [\d.-]+( Q [\d.-]+ [\d.-]+ [\d.-]+ [\d.-]+)+ L /,
        );
        assert.equal(await code(page), before, "nothing is written before the release");
      });
      await until(page, "the stroke written into the code", () =>
        /\n {2}box a "A"\n {2}pen pen1 \[[^\]]+\]\n {2}placement \{/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      const text = await code(page);
      assert.doesNotMatch(text, /style pen1/, "a stroke of the defaults writes no style");
      const points = pointsOf(text, "pen1");
      assert.ok(points.length >= 3 && points.length <= 10, `${points.length} points`);
      for (const p of points) {
        assert.equal(Math.round(p.x * 10) / 10, p.x, "a tenth at most");
        assert.equal(Math.round(p.y * 10) / 10, p.y, "a tenth at most");
      }
      // Nothing is selected, the pen stays in the hand and the status line counts the points.
      assert.deepEqual(await selected(), []);
      assert.equal(await pen.getAttribute("aria-pressed"), "true", "the pen stays armed");
      assert.equal(
        await page.locator("#app .status").textContent(),
        `Drew a stroke of ${points.length} points.`,
      );
      // The overlay's stroke gave way to the drawing's pen, where it was drawn.
      const drawn = page.locator('#app .content g[data-id="pen1"][data-role="element"]').first();
      await drawn.waitFor();
      await until(
        page,
        "the overlay's stroke gone",
        () => document.querySelectorAll("#app .overlay path.pen-stroke").length === 0,
      );
      // Its box holds the stroke and half its width (and the wider path it is hit by) each side.
      const line = (await drawn.boundingBox())!;
      assert.ok(
        Math.abs(line.x + line.width / 2 - (from.x + 60)) <= 4 &&
          line.width >= 118 &&
          line.width <= 140,
        `drawn at ${line.x}, ${line.width} wide, from ${from.x} to ${from.x + 120}`,
      );
      // A second stroke right away: pen2 after pen1, the pen still armed.
      await draw({ x: from.x, y: from.y + 60 });
      await until(page, "the second stroke written into the code", () =>
        /\n {2}pen pen1 \[[^\]]+\]\n {2}pen pen2 \[[^\]]+\]\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      await page.locator('#app .content g[data-id="pen2"][data-role="element"]').first().waitFor();
      assert.deepEqual(await selected(), []);
      assert.equal(await pen.getAttribute("aria-pressed"), "true");
      await page.screenshot({ path: join(output, "pen-playground.png") });
      // Escape puts the pen away.
      await page.keyboard.press("Escape");
      assert.equal(await pen.getAttribute("aria-pressed"), "false");
      assert.equal(await page.locator("#app .stage.drawing").count(), 0);
    },
  },
  {
    name: "whiteboard: S adds a sticky note on a free diagram with its editor open, and a long sentence typed and entered wraps on the card",
    async run({ page }) {
      await page
        .locator(".code-input")
        .fill(
          'language "0.2"\n\ndiagram s: free {\n  layout manual\n  box a "A"\n  placement {\n    place a at (126, 112)\n  }\n}\n',
        );
      await analysed(page);
      await page.locator('#app .content g[data-id="a"][data-role="element"]').first().waitFor();
      await page.locator("#app .stage").focus();
      await page.keyboard.press("s");
      await until(page, "the sticky note written into the code", () =>
        /\n {2}sticky sticky1 "Sticky"\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      assert.doesNotMatch(await code(page), /style sticky1/, "the theme's colour writes no fill");
      // Its editor is open on the card, the default words selected, wrapping as the card will.
      const inline = page.locator("#app textarea.inline");
      await inline.waitFor();
      assert.equal(await inline.inputValue(), "Sticky");
      assert.equal(
        await inline.evaluate((area: HTMLTextAreaElement) => getComputedStyle(area).whiteSpace),
        "pre-wrap",
      );
      const lines = () =>
        inline.evaluate((area: HTMLTextAreaElement) =>
          Math.round(area.scrollHeight / parseFloat(getComputedStyle(area).lineHeight)),
        );
      assert.equal(await lines(), 1);
      const sentence = "Cache the catalogue so that every product page opens at once";
      await page.keyboard.type(sentence);
      assert.ok((await lines()) >= 3, `the editor wraps the sentence: ${await lines()} lines`);
      await page.keyboard.press("Enter");
      await until(
        page,
        "the sentence written into the code",
        (words) =>
          (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(
            `\n  sticky sticky1 "${words}"\n`,
          ),
        sentence,
      );
      assert.doesNotMatch(await code(page), /style sticky1/);
      assert.equal(await page.locator("#app textarea.inline").count(), 0);
      // The card draws the words on several lines, each inside it.
      await until(
        page,
        "the sentence drawn wrapped on the card",
        (words) => {
          const texts = [
            ...document.querySelectorAll(
              '#app .content g[data-id="sticky1"][data-role="element"] > text',
            ),
          ];
          return texts.length >= 3 && texts.map((t) => t.textContent).join(" ") === words;
        },
        sentence,
      );
      const card = page.locator('#app .content g[data-id="sticky1"][data-role="element"]').first();
      const outline = (await card.boundingBox())!;
      for (const line of await card.locator(":scope > text").all()) {
        const drawn = (await line.boundingBox())!;
        assert.ok(
          drawn.x >= outline.x && drawn.x + drawn.width <= outline.x + outline.width,
          `a line inside the card: ${JSON.stringify(drawn)} in ${JSON.stringify(outline)}`,
        );
      }
      // The whole drawing in view for the picture.
      await page.keyboard.press("Shift+Digit1");
      await settled(page);
      await page.screenshot({ path: join(output, "sticky-playground.png") });
    },
  },
  {
    name: "aligns a box's text to the top left with the strip's alignment picker",
    async run({ page }) {
      await page
        .locator(".code-input")
        .fill(
          'language "0.2"\n\ndiagram s: free {\n  layout manual\n  box a "A"\n  placement {\n    place a at (126, 112)\n    size a (200, 120)\n  }\n}\n',
        );
      await analysed(page);
      const a = page.locator('#app .content g[data-id="a"][data-role="element"]').first();
      await a.waitFor();
      const box = (await a.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.locator("#mdg-inspector-tab-text").click();
      const cell = page.locator(
        '#app .strip [data-field="style.textAlign"] [data-across="left"][data-down="top"]',
      );
      await cell.waitFor();
      await cell.click();
      await until(page, "both alignments written into the code", () =>
        /\n {2}style a \{ textAlign left; verticalAlign top \}\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      // The label is drawn in the top band, near the box's top-left corner.
      await until(page, "the label at the top", () => {
        const g = document.querySelector('#app .content g[data-id="a"][data-role="element"]');
        const text = g?.querySelector("text")?.getBoundingClientRect();
        const outline = g?.getBoundingClientRect();
        return !!text && !!outline && text.top - outline.top < outline.height / 3;
      });
      await page
        .locator("#mdg-inspector-panel-text .strip")
        .screenshot({ path: join(output, "alignment-picker.png") });
    },
  },
  {
    name: "starts a diagram in an emptied file from the canvas's button, and adds another from New diagram",
    async run({ page }) {
      const app = page.locator("#app");
      await page.locator(".code-input").focus();
      await page.keyboard.press("Control+a");
      await page.keyboard.press("Backspace");
      await analysed(page);
      const empty = app.locator(".empty");
      await empty.waitFor({ state: "visible" });
      // Nothing of the template's diagram is left on the canvas.
      const picker = app.locator('.toolbar select[aria-label="Diagram"]');
      assert.equal(await picker.locator("option").count(), 0);
      assert.equal(await app.locator(".inspector h2").count(), 0);
      assert.equal(await app.locator(".minimap").isVisible(), false);
      assert.equal(await app.locator(".toolbar .badge").isVisible(), false);
      await page.screenshot({ path: join(output, "empty-file.png") });
      await empty
        .getByRole("group", { name: "Create a diagram" })
        .getByRole("button", { name: "Flow diagram" })
        .click();
      await until(
        page,
        "the flow diagram written into the code",
        () =>
          (document.querySelector(".code-input") as HTMLTextAreaElement).value ===
          'language "0.2"\n\ndiagram diagram1: flow {\n}\n',
      );
      await until(page, "the new diagram drawn", () => {
        const shown = document.querySelector("#app .empty") as HTMLElement | null;
        return document.querySelector("#app .content svg") !== null && shown?.hidden === true;
      });
      assert.equal(await picker.inputValue(), "diagram1");
      // New diagram › Free composition: appended after it, and shown.
      await app.locator(".toolbar button.new-diagram").click();
      await app.locator('.menu [data-create="free"]').click();
      await until(page, "the free composition written into the code", () =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.endsWith(
          "}\n\ndiagram diagram2: free {\n}\n",
        ),
      );
      await until(
        page,
        "the free composition shown",
        () =>
          (
            document.querySelector(
              '#app .toolbar select[aria-label="Diagram"]',
            ) as HTMLSelectElement
          )?.value === "diagram2",
      );
      assert.equal(await app.locator('.toolbar button[data-tool="box"]').isVisible(), true);
    },
  },
  {
    name: "draws the connectors of a dragged box before the release, and Escape gives the drawing back",
    async run({ page }) {
      const lines = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('#app .content g[data-role="relation"]')].map((g) => {
            const r = g.getBoundingClientRect();
            return Math.round(r.height);
          }),
        );
      // The canvas may draw again once the project's assets arrive: wait for a box that stays. It is
      // measured in one evaluation: Playwright's boundingBox() can fail inside when a redraw
      // replaces the element while it measures.
      let api: { x: number; y: number; width: number; height: number } | null = null;
      for (let tries = 0; tries < 40; tries++) {
        const box = await page.evaluate(() => {
          const g = document.querySelector('#app .content g[data-id="api"][data-role="element"]');
          if (!g) return null;
          const r = g.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        });
        if (box && api && box.x === api.x && box.y === api.y) break;
        api = box;
        await page.waitForTimeout(100);
      }
      assert.ok(api, "the api box is drawn");
      const before = await lines();
      const text = await code(page);
      const start = { x: api.x + api.width / 2, y: api.y + api.height / 2 };
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x + 20, start.y + 80, { steps: 4 });
      await page.mouse.move(start.x + 40, start.y + 160, { steps: 4 });
      await until(
        page,
        "a connector drawn to the dragged box",
        (heights) =>
          [...document.querySelectorAll('#app .content g[data-role="relation"]')].some(
            (g, i) => g.getBoundingClientRect().height > (heights as number[])[i]! + 60,
          ),
        before,
      );
      assert.equal(await code(page), text, "nothing is written before the release");
      await page.keyboard.press("Escape");
      await until(
        page,
        "the drawing given back",
        (heights) =>
          [...document.querySelectorAll('#app .content g[data-role="relation"]')].every(
            (g, i) => Math.abs(g.getBoundingClientRect().height - (heights as number[])[i]!) <= 1,
          ),
        before,
      );
      await page.mouse.up();
      await page.waitForTimeout(200);
      assert.equal(await code(page), text, "nothing is written after Escape");
      assert.deepEqual(await lines(), before);
    },
  },
  {
    name: "opens every template without problems, with its files",
    async run({ page }) {
      for (const template of templates) {
        await openTemplate(page, template.name);
        // The explorer lists the diagrams; project.json waits for Show all files.
        const listed = await page
          .locator('.tree li[data-key^="f:"]')
          .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-key")!.slice(2)));
        assert.deepEqual(
          listed.sort(),
          Object.keys(template.files)
            .filter((path) => path.endsWith(".meltemi"))
            .sort(),
          template.name,
        );
        assert.equal(
          await page.locator("#problems-title").textContent(),
          "No problems",
          template.name,
        );
        await until(
          page,
          `${template.name} drawn`,
          () => document.querySelector("#app .content svg") !== null,
        );
      }
      // The purchase story plays on the canvas.
      await openFile(page, "stories/purchase.meltemi");
      const story = page.locator("#app").getByRole("combobox", { name: "Story" });
      await until(page, "the story offered", () => {
        const select = document.querySelector(
          '#app select[aria-label="Story"]',
        ) as HTMLSelectElement | null;
        return select !== null && !select.hidden && select.options.length > 1;
      });
      await story.selectOption({ index: 1 });
      await until(
        page,
        "the story's timeline",
        () => (document.querySelector("#app .timeline") as HTMLElement | null)?.hidden === false,
      );
      await page.screenshot({ path: join(output, "purchase-story.png") });
      assert.equal(await page.locator(".others li").count(), 0, "no other file has problems");
    },
  },
  {
    name: "gantt: New diagram… offers a Gantt chart that is drawn with its axis, and the roadmap template draws its sections, bars, milestone and marker (roadmap-template.png)",
    async run({ page }) {
      const bar = page.locator(".explorer-bar");
      await bar.getByRole("button", { name: "New diagram…" }).click();
      const dialog = page.locator("dialog[open]");
      // The radio is hidden under its card's icon: the card is what is pressed.
      await dialog.getByRole("radio", { name: "Gantt chart", exact: true }).check();
      assert.equal(await dialog.getByRole("radio", { name: "Gantt chart" }).isChecked(), true);
      await dialog.getByLabel("Name").fill("plan");
      await dialog.getByRole("button", { name: "Create" }).click();
      await expectOpen(page, "diagrams/plan.meltemi");
      await analysed(page);
      assert.match(await code(page), /diagram plan: gantt \{\n {2}title "plan"/);
      assert.equal(await page.locator("#problems-title").textContent(), "No problems");
      await until(
        page,
        "the empty chart drawn with its axis",
        () => document.querySelector('#app .content g[data-role="axis"]') !== null,
      );

      // The roadmap template: its three sections, a bar of each kind of work, the milestone and the
      // marker, with no problem.
      await openTemplate(page, "roadmap");
      assert.equal(await page.locator("#problems-title").textContent(), "No problems");
      await until(page, "the roadmap's rows drawn", () =>
        ["discovery", "build", "launch", "research", "design", "qa", "go_live", "freeze"].every(
          (id) =>
            document.querySelector(`#app .content g[data-id="${id}"][data-role="element"]`) !==
            null,
        ),
      );
      assert.equal(
        await page.locator('#app .content g[data-role="relation"]').count(),
        10,
        "an arrow for each `after`",
      );
      await page.screenshot({ path: join(output, "roadmap-template.png") });
    },
  },
  {
    name: "gantt: a bar dragged on the canvas writes `from` into the code, and one undo takes it back",
    async run({ page }) {
      await openTemplate(page, "roadmap");
      await analysed(page);
      const box = async (id: string) =>
        (await page
          .locator(`#app .content g[data-id="${id}"][data-role="element"] > :is(rect, path)`)
          .first()
          .boundingBox())!;
      await until(
        page,
        "the roadmap's bars drawn",
        () =>
          document.querySelector('#app .content g[data-id="research"][data-role="element"]') !==
          null,
      );
      // `interviews` starts two days after `research`, which says how many pixels a day takes.
      const research = await box("research");
      const interviews = await box("interviews");
      const day = (interviews.x - research.x) / 2;
      const from = { x: research.x + research.width / 2, y: research.y + research.height / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 2 * day, from.y, { steps: 4 });
      await page.mouse.move(from.x + 7 * day, from.y, { steps: 6 });
      await page.mouse.up();
      await until(
        page,
        "the drag written into the code",
        (needle) =>
          (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(needle),
        'task research "User research" from 2026-06-08 for 5d done',
      );
      // The tasks after it moved with it, and the code has no error.
      assert.match(
        (await page.locator("#problems-title").textContent()) ?? "",
        /^(No problems|Problems: 0 errors)/,
      );
      await page.keyboard.press("Control+z");
      await until(
        page,
        "the drag undone",
        (needle) =>
          (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(needle),
        'task research "User research" from 2026-06-01 for 5d done',
      );
    },
  },
  {
    name: "makes, renames and deletes a diagram in the explorer, and imports a project archive",
    async run({ page }) {
      const bar = page.locator(".explorer-bar");
      await bar.getByRole("button", { name: "New diagram…" }).click();
      let dialog = page.locator("dialog[open]");
      assert.equal(await dialog.locator(".dialog-where").textContent(), "In diagrams");
      await dialog.getByLabel("Name").fill("second");
      await dialog.getByRole("button", { name: "Create" }).click();
      await expectOpen(page, "diagrams/second.meltemi");
      await analysed(page);
      assert.match(await code(page), /diagram second: flow \{\n {2}title "second"/);
      // The row it made has the focus: F2 renames it in place.
      await until(
        page,
        "the new row focused",
        () => document.activeElement?.getAttribute("data-key") === "f:diagrams/second.meltemi",
      );
      await page.keyboard.press("F2");
      await page.locator(".tree-rename").fill("third");
      await page.keyboard.press("Enter");
      await expectOpen(page, "diagrams/third.meltemi");
      // A name that is taken keeps the box open and says why.
      await page.keyboard.press("F2");
      await page.locator(".tree-rename").fill("overview");
      await page.keyboard.press("Enter");
      assert.equal(
        await page.locator(".tree-rename-problem").textContent(),
        "diagrams/overview.meltemi exists.",
      );
      await page.keyboard.press("Escape");
      await page.keyboard.press("Delete");
      dialog = page.locator("dialog[open]");
      assert.match((await dialog.textContent()) ?? "", /diagrams\/third\.meltemi is removed/);
      await dialog.getByRole("button", { name: "Delete" }).click();
      await expectOpen(page, "diagrams/overview.meltemi");

      // A project archive: downloaded, then opened again.
      const zip = await download(page, async () => {
        await page.getByRole("button", { name: "Download" }).click();
        await page.getByRole("menuitem", { name: /Project/ }).click();
      });
      await caretAfter(page, "direction LR");
      await page.keyboard.type(" // changed");
      await analysed(page);
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: "Open", exact: true }).click();
      await (await chooser).setFiles(zip);
      // An archive asks where it goes; nobody signed in, this browser is the choice.
      const where = page.locator("dialog[open]");
      assert.match((await where.textContent()) ?? "", /flow\.zip: the project flow, 2 files\./);
      assert.equal(await where.getByRole("radio", { name: /This browser/ }).isChecked(), true);
      assert.equal(
        await where.getByRole("radio", { name: /new project in your account/ }).count(),
        0,
      );
      await where.getByRole("button", { name: "Import" }).click();
      await page.waitForFunction(
        () =>
          !(document.querySelector(".code-input") as HTMLTextAreaElement).value.includes("changed"),
      );
    },
  },
  {
    name: "imports Mermaid into a new file with the importer's status",
    async run({ page }) {
      await page.getByRole("button", { name: "Import" }).click();
      const dialog = page.locator("dialog[open]");
      await dialog
        .getByLabel("Source")
        .fill("flowchart LR\n  a[Shop] --> b[(Orders)]\n  b --> c{Paid?}\n");
      await dialog.getByLabel("Name of the new file").fill("shop");
      await dialog.getByRole("button", { name: "Import", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
      await analysed(page);
      await expectOpen(page, "diagrams/shop.meltemi");
      assert.match(await code(page), /diagram shop: flow/);
      assert.match(
        (await page.locator(".status-text").textContent()) ?? "",
        /Imported mermaid into diagrams\/shop\.meltemi: complete/,
      );
      assert.equal(await page.locator("#problems-title").textContent(), "No problems");
    },
  },
  {
    name: "closes a partial Mermaid import and keeps its findings available after a failed attempt",
    async run({ page }) {
      await page.getByRole("button", { name: "Import", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Import Mermaid or PlantUML" });
      const source = dialog.getByLabel("Source");
      const submit = dialog.getByRole("button", { name: "Import", exact: true });
      await source.fill("classDiagram\n  A <|-- B\n");
      // The button looks unavailable but still answers a press, with the reason.
      await submit.evaluate((button: HTMLButtonElement) => button.click());
      await dialog
        .locator(".import-status[data-state=failed]")
        .getByText("Cannot be imported")
        .waitFor();
      assert.match(
        (await dialog.locator(".import-status").textContent()) ?? "",
        /`classDiagram` diagrams are not imported/,
      );
      await expectOpen(page, "diagrams/overview.meltemi");

      await source.fill("flowchart LR\n  a --> b\n  A --=> B\n");
      await submit.evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
      });
      await dialog.waitFor({ state: "hidden" });
      await analysed(page);
      await expectOpen(page, "diagrams/imported-flowchart.meltemi");
      assert.match(await code(page), /diagram imported_flowchart: flow/);
      assert.match(
        (await page.locator(".status-text").textContent()) ?? "",
        /partial, \d+ findings/,
      );

      await page.getByRole("button", { name: "Import report" }).click();
      const report = page.getByRole("dialog", { name: "Import report" });
      assert.match(
        (await report.locator(".import-findings").textContent()) ?? "",
        /Line 3: .*import\.syntax/,
      );
      const downloaded = page.waitForEvent("download");
      await report.getByRole("button", { name: "Download the report" }).click();
      const file = await downloaded;
      assert.equal(file.suggestedFilename(), "imported-flowchart.import.md");
      assert.match(readFileSync((await file.path())!, "utf8"), /line 3: warning `import\.syntax`/);
    },
  },
  {
    name: "shares the project in a link that opens it elsewhere, and keeps the work it replaces",
    async run({ page, context, url }) {
      await caretAfter(page, "direction LR");
      await page.keyboard.type(" // shared");
      await analysed(page);
      await page.getByRole("button", { name: "Share" }).click();
      const link = await page.locator("dialog[open] .share-link").inputValue();
      assert.ok(link.startsWith(`${url}#p=`), link);
      await page.locator("dialog[open]").getByRole("button", { name: "Close" }).first().click();
      const other = await context.newPage();
      await other.goto(link);
      await ready(other);
      assert.match(await code(other), /direction LR \/\/ shared/);
      assert.equal(
        new URL(other.url()).hash,
        "",
        "the link's project is opened, then the address is clean",
      );
      await other.close();

      // A link that would decompress beyond 4 MiB leaves the work as it is.
      const big = await encodeShare({
        open: "",
        files: { "a.meltemi": "x".repeat(SHARE_LIMITS.decompressed + 1) },
      });
      await page.goto(`${url}#p=${big}`);
      await ready(page);
      assert.match((await page.locator(".status-text").textContent()) ?? "", /larger than 4 MiB/);
      assert.match(await code(page), /\/\/ shared/);
    },
  },
  {
    name: "keeps the work in the browser between visits and restores a replaced project",
    async run({ page }) {
      await caretAfter(page, "direction LR");
      await page.keyboard.type(" // kept");
      await analysed(page);
      await page.waitForTimeout(700);
      await page.reload();
      await ready(page);
      assert.match(await code(page), /\/\/ kept/);
      await openTemplate(page, "c4");
      assert.doesNotMatch(await code(page), /\/\/ kept/);
      const panel = await projectsPanel(page);
      assert.match(
        (await panel.locator(".panel-row.previous").textContent()) ?? "",
        /Previous project/,
      );
      await panel.getByRole("button", { name: "Restore" }).click();
      await page.waitForFunction(() =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes("// kept"),
      );
    },
  },
  {
    name: "icons: Add icon… writes the pack, its licence and library in one step, the node takes it, one undo takes it back",
    async run({ page }) {
      await openTemplate(page, "flow");
      const pin =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7z"/></svg>';
      type Studio = { text(path: string): string; session: { selected: readonly string[] } };
      await page.locator('#app .content g[data-id="api"][data-role="element"]').first().click();
      await until(page, "api selected", () =>
        (
          window as unknown as { meltemiPlayground: { studio: Studio } }
        ).meltemiPlayground.studio.session.selected.includes("api"),
      );
      await page.keyboard.press("i");
      const picker = page.locator("#app").getByRole("dialog", { name: "Icons", exact: true });
      await picker.waitFor();
      const chooser = page.waitForEvent("filechooser");
      await picker.getByRole("button", { name: "Add icon…" }).click();
      await (
        await chooser
      ).setFiles([{ name: "pin.svg", mimeType: "image/svg+xml", buffer: Buffer.from(pin) }]);
      const dialog = page.locator("#app").getByRole("dialog", { name: "Add icons to the project" });
      await dialog.waitFor();
      const confirm = dialog.getByRole("button", { name: "Add 1 icon" });
      await until(
        page,
        "the dialog ready to add",
        () =>
          !(
            document.querySelector<HTMLButtonElement>(".add-icons button.primary")?.disabled ?? true
          ),
      );
      // The picker has faded out and the dialog risen in.
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(output, "add-icons-playground.png") });
      await confirm.click();
      await until(page, "the icon written on api", () =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(
          'style api { icon "project:pin" }',
        ),
      );
      const files = () =>
        page.evaluate(() => {
          const s = (window as unknown as { meltemiPlayground: { studio: Studio } })
            .meltemiPlayground.studio;
          return {
            icon: s.text("assets/icons/project/pin.svg"),
            licences: s.text("assets/licenses.json"),
            library: s.text("assets/libraries/project.json"),
          };
        });
      const written = await files();
      assert.equal(written.icon, pin);
      assert.deepEqual(JSON.parse(written.licences), {
        icons: { project: { license: "LicenseRef-Project" } },
      });
      assert.deepEqual(JSON.parse(written.library).categories, [
        { id: "project", title: "project", items: [{ icon: "project:pin", label: "Pin" }] },
      ]);
      await until(
        page,
        "the icon drawn on the canvas",
        () =>
          document.querySelector('#app .content g[data-id="project:pin"][data-role="icon"]') !==
          null,
      );
      // The explorer lists the icon, with no problem.
      await until(
        page,
        "the assets folder listed",
        () => document.querySelector('.tree li[data-key="d:assets"]') !== null,
      );
      assert.equal(
        await page.locator('.tree li[data-key="d:assets"] > .tree-row .tree-badge').isHidden(),
        true,
      );
      // One undo takes the files and the statement back; redo brings them again.
      await page.locator(".code-input").focus();
      await page.keyboard.press("Control+z");
      await until(
        page,
        "the icon taken back",
        () =>
          !(document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(
            "project:pin",
          ),
      );
      assert.deepEqual(await files(), { icon: "", licences: "", library: "" });
      await page.keyboard.press("Control+Shift+z");
      await until(page, "the icon back", () =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(
          "project:pin",
        ),
      );
      assert.equal((await files()).icon, pin);
    },
  },
  {
    name: "icons: the problems of the assets count on their folder, and go when they are fixed",
    async run({ page }) {
      await openTemplate(page, "flow");
      const add = (files: [string, string][]) =>
        page.evaluate((list) => {
          (
            window as unknown as {
              meltemiPlayground: { studio: { addFiles(f: [string, string][]): void } };
            }
          ).meltemiPlayground.studio.addFiles(list);
        }, files);
      await add([
        ["assets/icons/brand/logo.svg", '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z"/></svg>'],
        ["assets/icons/brand/bad.svg", "<svg viewBox='0 0 1 1'><script/></svg>"],
      ]);
      const badge = page.locator('.tree li[data-key="d:assets"] > .tree-row .tree-badge');
      await until(
        page,
        "the folder's problems counted",
        () =>
          (
            document.querySelector(
              '.tree li[data-key="d:assets"] > .tree-row .tree-badge',
            ) as HTMLElement | null
          )?.textContent === "2",
      );
      assert.match((await badge.getAttribute("class")) ?? "", /is-error/);
      await add([
        ["assets/licenses.json", '{ "icons": { "brand": { "license": "MIT" } } }\n'],
        ["assets/icons/brand/bad.svg", '<svg viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>'],
      ]);
      await until(
        page,
        "the problems gone",
        () =>
          (
            document.querySelector(
              '.tree li[data-key="d:assets"] > .tree-row .tree-badge',
            ) as HTMLElement | null
          )?.hidden !== false,
      );
    },
  },
  {
    name: "explorer: lists folders and diagrams, picks a view, marks problems and keeps project.json for Show all files",
    async run({ page }) {
      await openTemplate(page, "purchase");
      assert.equal(await page.locator('.tree li[data-key="f:project.json"]').count(), 0);
      // The open file's folder and the file open, so that its views can be seen.
      await until(
        page,
        "the views of architecture listed",
        () =>
          document
            .querySelector('.tree li[data-key="f:diagrams/architecture.meltemi"]')
            ?.getAttribute("aria-expanded") === "true",
      );
      const views = await page
        .locator('.tree li[data-key^="g:diagrams/architecture.meltemi#"] .tree-name')
        .allTextContents();
      assert.deepEqual(views, ["The shop in context", "Inside the shop"]);
      await page
        .locator('.tree li[data-key="g:diagrams/architecture.meltemi#containers"] .tree-name')
        .click();
      await until(page, "the containers view on the canvas", () => {
        const p = (
          window as unknown as { meltemiPlayground: { studio: { session: { current?: string } } } }
        ).meltemiPlayground;
        return p.studio.session.current === "containers";
      });
      assert.equal(
        await page
          .locator('.tree li[data-key="g:diagrams/architecture.meltemi#containers"]')
          .getAttribute("aria-selected"),
        "true",
      );

      // A problem in a file shows on its row, and on its folder when the folder is closed.
      await openTemplate(page, "flow");
      await caretAfter(page, "direction LR");
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.type('style missing { fill "#fff" }');
      await analysed(page);
      const badge = page.locator('.tree li[data-key="f:diagrams/overview.meltemi"] .tree-badge');
      await until(
        page,
        "the current error count on the row of overview",
        () =>
          document
            .querySelector('.tree li[data-key="f:diagrams/overview.meltemi"] .tree-badge')
            ?.classList.contains("is-error") === true &&
          !(
            document.querySelector(
              '.tree li[data-key="f:diagrams/overview.meltemi"] .tree-badge',
            ) as HTMLElement
          ).hidden &&
          document.querySelector('.tree li[data-key="f:diagrams/overview.meltemi"] .tree-badge')
            ?.textContent === "1",
      );
      assert.equal(await badge.textContent(), "1");
      await page.keyboard.press("Control+z");
      await until(
        page,
        "the mark gone",
        () =>
          (
            document.querySelector(
              '.tree li[data-key="f:diagrams/overview.meltemi"] .tree-badge',
            ) as HTMLElement
          ).hidden === true,
      );

      // Show all files lists the manifest, with the settings picture, and is kept.
      await page.locator(".explorer-foot .switch").click();
      const manifest = page.locator('.tree li[data-key="f:project.json"]');
      await manifest.waitFor();
      assert.equal(await manifest.locator(".tree-icon").getAttribute("data-icon"), "settings");
      await page.waitForTimeout(100);
      await page.reload();
      await ready(page);
      await page.locator('.tree li[data-key="f:project.json"]').waitFor();

      // A hidden file with a problem says so in the footer, and Show reveals it.
      await openFile(page, "project.json");
      await page.locator(".code-input").focus();
      await page.keyboard.press("Control+a");
      await page.keyboard.type('{ "name": 3 }');
      await analysed(page);
      await page.locator(".explorer-foot .switch").click();
      await until(
        page,
        "the footer's hidden problem",
        () => !(document.querySelector(".explorer-hidden") as HTMLElement).hidden,
      );
      assert.equal(
        await page.locator(".explorer-hidden-text").textContent(),
        "1 hidden file has problems",
      );
      await page.locator(".explorer-hidden").getByRole("button", { name: "Show" }).click();
      await page.locator('.tree li[data-key="f:project.json"]').waitFor();
      assert.equal(await page.locator(".explorer-foot .switch-input").isChecked(), true);

      // Without a project.json, Project settings makes one as init writes it, and opens it.
      await page
        .locator('.tree li[data-key="f:project.json"] > .tree-row')
        .click({ button: "right" });
      await page.locator(".pg-menu.context").getByRole("menuitem", { name: "Delete" }).click();
      await page.locator("dialog[open]").getByRole("button", { name: "Delete" }).click();
      await until(
        page,
        "the manifest gone",
        () => document.querySelector('.tree li[data-key="f:project.json"]') === null,
      );
      assert.equal(await page.locator(".switcher-name").textContent(), "Untitled project");
      await (await projectsPanel(page)).getByRole("button", { name: "Project settings" }).click();
      await expectOpen(page, "project.json");
      const made = JSON.parse(await code(page)) as { name: string; language: string };
      assert.deepEqual([made.name, made.language], ["Untitled project", "0.2"]);
      assert.equal(
        await page.locator(".status-text").textContent(),
        "The project had no project.json; it has one now.",
      );
    },
  },
  {
    name: "explorer: opening another diagram clears the previous note announcement",
    async run({ page }) {
      await page.evaluate(() => {
        const { meltemiPlayground } = window as unknown as {
          meltemiPlayground: { replaceProject(files: [string, string][], open: string): void };
        };
        meltemiPlayground.replaceProject(
          [
            ["first.meltemi", 'diagram d: flow {\n  note memo "First note"\n}\n'],
            ["second.meltemi", 'diagram d: flow {\n  api["Next element"]\n}\n'],
          ],
          "first.meltemi",
        );
      });
      await expectOpen(page, "first.meltemi");
      const status = page.locator("#app .stage .status");
      await page.locator('#app .content g[data-id="memo"][data-role="element"]').click();
      assert.match((await status.textContent()) ?? "", /note memo, First note, selected/);

      await openFile(page, "second.meltemi");
      const next = page.locator('#app .content g[data-id="api"][data-role="element"]');
      await next.waitFor();
      assert.equal(await status.textContent(), "");
      await next.click();
      assert.equal(await status.textContent(), "node api, Next element, selected.");
    },
  },
  {
    name: "explorer: makes a sequence diagram in a folder, moves a file into a new folder with its imports, and deletes a folder",
    async run({ page }) {
      await openTemplate(page, "c4");
      // New diagram in the folder of the row it is asked from.
      await page.locator('.tree li[data-key="d:diagrams"] > .tree-row').click({ button: "right" });
      await page
        .locator(".pg-menu.context")
        .getByRole("menuitem", { name: "New diagram…" })
        .click();
      let dialog = page.locator("dialog[open]");
      await dialog.getByLabel("Name").fill("checkout");
      await dialog.getByRole("radio", { name: "Sequence diagram", exact: true }).check();
      await dialog.getByRole("button", { name: "Create" }).click();
      await expectOpen(page, "diagrams/checkout.meltemi");
      await analysed(page);
      assert.equal(
        await code(page),
        'language "0.2"\n\ndiagram checkout: sequence {\n  title "checkout"\n}\n',
      );
      assert.equal(
        await page
          .locator('.tree li[data-key="f:diagrams/checkout.meltemi"] .tree-icon')
          .getAttribute("data-icon"),
        "sequence",
      );

      // The model moves into a folder made in the dialog; the views' import follows it.
      await openFile(page, "models/system.meltemi");
      await page
        .locator('.tree li[data-key="f:models/system.meltemi"] > .tree-row')
        .click({ button: "right" });
      await page.locator(".pg-menu.context").getByRole("menuitem", { name: "Move to…" }).click();
      dialog = page.locator("dialog[open]");
      await dialog.getByLabel("To the folder").selectOption("models");
      await dialog.getByLabel("Or a new folder in it").fill("core");
      await dialog.getByRole("button", { name: "Move" }).click();
      await until(
        page,
        "the model in models/core",
        () => document.querySelector('.tree li[data-key="f:models/core/system.meltemi"]') !== null,
      );
      assert.match(
        (await page.locator(".status-text").textContent()) ?? "",
        /Moved 1 file to models\/core\. Updated the imports in diagrams\/views\.meltemi\./,
      );
      await openFile(page, "diagrams/views.meltemi");
      assert.match(await code(page), /"\.\.\/models\/core\/system\.meltemi"/);
      assert.equal(await page.locator("#problems-title").textContent(), "No problems");

      // A folder goes with every file it holds, after a question that counts them.
      await page.locator('.tree li[data-key="d:diagrams"] > .tree-row').click({ button: "right" });
      await page.locator(".pg-menu.context").getByRole("menuitem", { name: "Delete" }).click();
      dialog = page.locator("dialog[open]");
      assert.match((await dialog.textContent()) ?? "", /diagrams and its 2 files are removed/);
      await dialog.getByRole("button", { name: "Delete" }).click();
      await until(
        page,
        "the folder gone",
        () => document.querySelector('.tree li[role=treeitem][data-key="d:diagrams"]') === null,
      );
      assert.deepEqual(
        await page.evaluate(() =>
          (
            window as unknown as { meltemiPlayground: { studio: { host: { paths(): string[] } } } }
          ).meltemiPlayground.studio.host.paths(),
        ),
        ["models/core/system.meltemi", "project.json"],
      );
    },
  },
  {
    name: "explorer: drags a file into a folder, refuses a drop onto a taken name, and adds an image dropped from outside",
    async run({ page }) {
      await openTemplate(page, "purchase");
      await page
        .locator('.tree li[data-key="f:diagrams/executive.meltemi"] > .tree-row')
        .dragTo(page.locator('.tree li[data-key="d:stories"] > .tree-row'));
      await until(
        page,
        "executive in stories",
        () => document.querySelector('.tree li[data-key="f:stories/executive.meltemi"]') !== null,
      );
      // A file of the same name in the target: nothing moves, and the status says which.
      await page.evaluate(() => {
        const p = (
          window as unknown as {
            meltemiPlayground: { studio: { addFiles(f: [string, string][]): void } };
          }
        ).meltemiPlayground;
        p.studio.addFiles([["stories/payment.meltemi", 'language "0.2"\n']]);
      });
      await page.locator('.tree li[data-key="f:stories/payment.meltemi"]').waitFor();
      await page
        .locator('.tree li[data-key="f:diagrams/payment.meltemi"] > .tree-row')
        .dragTo(page.locator('.tree li[data-key="d:stories"] > .tree-row'));
      await until(
        page,
        "the refusal",
        () =>
          document.querySelector(".status-text")?.textContent ===
          "stories/payment.meltemi exists; nothing was moved.",
      );
      assert.equal(
        await page.locator('.tree li[data-key="f:diagrams/payment.meltemi"]').count(),
        1,
      );

      // A file from outside the page goes into the folder it is dropped on.
      await page.locator('.tree li[data-key="d:diagrams"] > .tree-row').evaluate((row) => {
        const transfer = new DataTransfer();
        transfer.items.add(
          new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "logo.png", {
            type: "image/png",
          }),
        );
        for (const type of ["dragenter", "dragover", "drop"]) {
          row.dispatchEvent(
            new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true }),
          );
        }
      });
      await until(
        page,
        "the image in diagrams",
        () => document.querySelector('.tree li[data-key="f:diagrams/logo.png"]') !== null,
      );
      assert.equal(
        await page
          .locator('.tree li[data-key="f:diagrams/logo.png"] .tree-icon')
          .getAttribute("data-icon"),
        "image",
      );
    },
  },
  {
    name: "explorer: the switcher renames this browser's project, refuses an empty name and lists what the panel offers",
    async run({ page }) {
      assert.equal(await page.locator(".switcher-name").textContent(), "flow");
      assert.equal(await page.locator(".switcher-where").textContent(), "This browser");
      await page.locator(".switcher-rename").click();
      let dialog = page.locator("dialog[open]");
      await dialog.locator("input").fill("Tienda");
      await dialog.getByRole("button", { name: "OK" }).click();
      await until(
        page,
        "the new name in the header",
        () => document.querySelector(".switcher-name")?.textContent === "Tienda",
      );
      const manifest = await page.evaluate(() =>
        (
          window as unknown as { meltemiPlayground: { studio: { text(p: string): string } } }
        ).meltemiPlayground.studio.text("project.json"),
      );
      assert.equal(JSON.parse(manifest).name, "Tienda");
      // An empty name is refused, with the reason, and the dialog stays.
      await page.locator(".switcher-rename").click();
      dialog = page.locator("dialog[open]");
      await dialog.locator("input").fill("  ");
      await dialog.getByRole("button", { name: "OK" }).click();
      assert.equal(
        await dialog.locator(".field-problem").textContent(),
        "Give the project a name.",
      );
      await page.keyboard.press("Escape");
      assert.equal(await page.locator(".switcher-name").textContent(), "Tienda");

      const panel = await projectsPanel(page);
      assert.deepEqual(await panel.locator(".panel-action-label").allTextContents(), [
        "New project…",
        "Import project…",
        "Export project (.zip)",
        "Project settings",
        "Show all files",
      ]);
      assert.equal(
        await panel
          .locator('.panel-project[aria-current="true"] .panel-project-name')
          .textContent(),
        "Tienda",
      );
      assert.match(
        (await panel.locator(".panel-note").textContent()) ?? "",
        /Sign in to keep projects in your account/,
      );
      assert.equal(await panel.getByRole("link", { name: "Sign in" }).count(), 1);
      await page.keyboard.press("Escape");
      await until(
        page,
        "the panel closed",
        () => document.querySelector(".switcher-panel") === null,
      );
      assert.equal(
        await page.evaluate(() => document.activeElement?.classList.contains("switcher-button")),
        true,
      );
    },
  },
  {
    name: "explorer: New project's cards show their pictures, move with the arrows and refuse an empty name",
    async run({ page, url }) {
      await caretAfter(page, "direction LR");
      await page.keyboard.type(" // mine");
      await analysed(page);
      await (await projectsPanel(page)).getByRole("button", { name: "New project…" }).click();
      const dialog = page.locator("dialog.new-project");
      const cards = dialog.locator(".template-card");
      assert.equal(await cards.count(), templates.length);
      const pictures = await dialog.locator("img.template-thumb").evaluateAll((images) =>
        images.map((image) => ({
          src: (image as HTMLImageElement).src,
          loaded:
            (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0,
        })),
      );
      for (const picture of pictures) {
        assert.ok(picture.src.startsWith(new URL("templates/", url).href), picture.src);
      }
      await until(page, "every picture loaded", () =>
        [...document.querySelectorAll<HTMLImageElement>("img.template-thumb")].every(
          (image) => image.complete && image.naturalWidth > 0,
        ),
      );
      // The flow card is chosen; the arrows choose the next one, and the name follows.
      assert.equal(
        await dialog.locator('[data-template="flow"]').getAttribute("aria-checked"),
        "true",
      );
      await dialog.locator('[data-template="flow"]').focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(
        await dialog.locator('[data-template="c4"]').getAttribute("aria-checked"),
        "true",
      );
      assert.equal(await dialog.getByLabel("Name").inputValue(), "C4 model");
      // An empty name is refused before anything is replaced.
      await dialog.getByLabel("Name").fill("");
      await dialog.getByRole("button", { name: "Create the project" }).click();
      assert.equal(
        await dialog.locator(".field-problem").textContent(),
        "Give the project a name.",
      );
      await dialog.getByLabel("Name").fill("Pagos");
      await dialog.locator('[data-template="sequence"]').click();
      assert.equal(await dialog.getByLabel("Name").inputValue(), "Pagos", "a typed name stays");
      await dialog.getByRole("button", { name: "Create the project" }).click();
      // The work differs from every template: the page asks, and keeps it as the previous project.
      await page.locator("dialog[open]").getByRole("button", { name: "Open the template" }).click();
      await expectOpen(page, "diagrams/sign-in.meltemi");
      assert.equal(await page.locator(".switcher-name").textContent(), "Pagos");
      const panel = await projectsPanel(page);
      assert.equal(await panel.locator(".panel-row.previous").count(), 1);
    },
  },
  {
    name: "whiteboard: New project offers eight cards with Product roadmap, Kanban board and Whiteboard; the whiteboard draws its strokes and stickies in the hand font, the kanban board its three columns",
    async run({ page }) {
      assert.deepEqual(
        templates.map((t) => t.name),
        ["flow", "c4", "sequence", "roadmap", "free", "kanban", "whiteboard", "purchase"],
      );
      await (await projectsPanel(page)).getByRole("button", { name: "New project…" }).click();
      const dialog = page.locator("dialog.new-project");
      assert.equal(await dialog.locator(".template-card").count(), 8);
      for (const [name, title, contents] of [
        ["roadmap", "Product roadmap", "1 diagram · 1 story"],
        ["kanban", "Kanban board", "1 diagram"],
        ["whiteboard", "Whiteboard", "1 diagram · 1 story"],
      ] as const) {
        const card = dialog.locator(`[data-template="${name}"]`);
        assert.equal(await card.locator(".template-title").textContent(), title);
        assert.equal(await card.locator(".template-contents").textContent(), contents);
        assert.equal(
          await card.locator("img.template-thumb").getAttribute("src"),
          `templates/${name}.light.svg`,
        );
        await until(
          page,
          `the ${name} card's picture`,
          (wanted) => {
            const image = document.querySelector<HTMLImageElement>(
              `dialog.new-project [data-template="${wanted}"] img.template-thumb`,
            );
            return image !== null && image.complete && image.naturalWidth > 0;
          },
          name,
        );
      }

      // The whiteboard, created anonymously from its card: its file in the tree, its pens drawn as
      // one path each (the highlighter's wide and translucent, the arrow's with its head), its
      // stickies as cards whose words are in the hand font of sketch.light.
      await page.evaluate(() => {
        document.querySelector(".status-text")!.textContent = "";
      });
      await dialog.locator('[data-template="whiteboard"]').click();
      assert.equal(await dialog.getByLabel("Name").inputValue(), "Whiteboard");
      await dialog.getByRole("button", { name: "Create the project" }).click();
      await until(
        page,
        "the whiteboard created",
        () => document.querySelector(".status-text")?.textContent === "Created Whiteboard.",
      );
      await expectOpen(page, "diagrams/whiteboard.meltemi");
      await analysed(page);
      assert.equal(
        await page.locator('.tree li[data-key="f:diagrams/whiteboard.meltemi"]').count(),
        1,
      );
      assert.equal(await page.locator("#problems-title").textContent(), "No problems");
      await until(page, "the whiteboard's strokes and stickies drawn", () =>
        ["marker", "arrow", "ask", "miss", "heading", "divider"].every(
          (id) =>
            document.querySelector(`#app .content g[data-id="${id}"][data-role="element"]`) !==
            null,
        ),
      );
      // (No named functions in the page: it has no `__name` helper for them.)
      const drawing = await page.evaluate(() => {
        const marker = document.querySelector(
          '#app .content g[data-id="marker"][data-role="element"]',
        )!;
        const arrow = document.querySelector(
          '#app .content g[data-id="arrow"][data-role="element"]',
        )!;
        const ask = document.querySelector('#app .content g[data-id="ask"][data-role="element"]')!;
        const markerPaths = [...marker.querySelectorAll("path")].filter(
          (p) => !p.classList.contains("mdg-hit"),
        );
        const arrowPaths = [...arrow.querySelectorAll("path")].filter(
          (p) => !p.classList.contains("mdg-hit"),
        );
        return {
          marker: {
            opacity: marker.getAttribute("opacity"),
            width: markerPaths[0]?.getAttribute("stroke-width"),
            d: markerPaths[0]?.getAttribute("d") ?? "",
            paths: markerPaths.length,
          },
          arrow: { d: arrowPaths[0]?.getAttribute("d") ?? "", paths: arrowPaths.length },
          stickyFont: getComputedStyle(ask.querySelector("text")!).fontFamily,
          stickyText: [...ask.querySelectorAll("text")].map((t) => t.textContent).join(" "),
        };
      });
      assert.equal(drawing.marker.opacity, "0.35", JSON.stringify(drawing));
      assert.equal(drawing.marker.width, "20", JSON.stringify(drawing));
      assert.equal(drawing.marker.paths, 1, "the highlighter's stroke is one path, unjittered");
      assert.match(drawing.marker.d, /^M [\d.-]+ [\d.-]+ Q /);
      assert.match(drawing.arrow.d, /^M [\d.-]+ [\d.-]+ Q /);
      assert.equal(drawing.arrow.paths, 2, "the arrow's stroke and its head");
      assert.match(drawing.stickyFont, /Patrick Hand/);
      assert.equal(drawing.stickyText, "Ask the cache first");
      await until(page, "the hand font loaded", () =>
        [...document.fonts].some(
          (face) => face.family.replace(/["']/g, "") === "Patrick Hand" && face.status === "loaded",
        ),
      );
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(output, "whiteboard-template.png") });

      // The kanban board: a row of three columns as tall as one another, each card in its column
      // in the order it is written.
      await openTemplate(page, "kanban");
      await expectOpen(page, "diagrams/board.meltemi");
      assert.equal(await page.locator("#problems-title").textContent(), "No problems");
      const columns = {
        todo: ["invoices", "search", "reviews"],
        doing: ["checkout", "cache"],
        done: ["signin"],
      };
      await until(
        page,
        "the board's columns and cards drawn",
        (ids) =>
          ids.every(
            (id) =>
              document.querySelector(`#app .content g[data-id="${id}"][data-role="element"]`) !==
              null,
          ),
        ["columns", ...Object.keys(columns), ...Object.values(columns).flat()],
      );
      const boxes = await page.evaluate(
        (ids) => {
          const found: Record<string, { x: number; y: number; right: number; bottom: number }> = {};
          for (const id of ids) {
            const r = document
              .querySelector(`#app .content g[data-id="${id}"][data-role="element"]`)!
              .getBoundingClientRect();
            found[id] = { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
          }
          return found;
        },
        ["columns", ...Object.keys(columns), ...Object.values(columns).flat()],
      );
      const { todo, doing, done } = boxes as Record<
        string,
        { x: number; y: number; right: number; bottom: number }
      >;
      assert.ok(todo!.right < doing!.x && doing!.right < done!.x, JSON.stringify(boxes));
      assert.ok(
        Math.abs(todo!.y - done!.y) <= 1 && Math.abs(todo!.bottom - done!.bottom) <= 1,
        `the columns are stretched to one height: ${JSON.stringify(boxes)}`,
      );
      for (const [column, cards] of Object.entries(columns)) {
        const outer = boxes[column]!;
        let above = -Infinity;
        for (const id of cards) {
          const card = boxes[id]!;
          assert.ok(
            card.x >= outer.x - 1 &&
              card.right <= outer.right + 1 &&
              card.y >= outer.y - 1 &&
              card.bottom <= outer.bottom + 1,
            `${id} inside ${column}: ${JSON.stringify(card)} in ${JSON.stringify(outer)}`,
          );
          assert.ok(card.y > above, `${id} below the card before it`);
          above = card.bottom - 4;
        }
      }
      await page.screenshot({ path: join(output, "kanban-template.png") });
    },
  },
  {
    name: "explorer: exports the project from the panel as Download does, and says an archive holds no project",
    async run({ page }) {
      await openTemplate(page, "c4");
      const exported = await download(page, async () =>
        (await projectsPanel(page)).getByRole("button", { name: "Export project (.zip)" }).click(),
      );
      const entries = (await readZip(new Uint8Array(readFileSync(exported)))).map((e) => e.path);
      assert.deepEqual(
        entries.sort(),
        Object.keys(templates.find((t) => t.name === "c4")!.files).sort(),
      );
      // An archive whose only file is outside any project adds nothing.
      const empty = join(output, "empty.zip");
      writeFileSync(
        empty,
        await writeZip([
          { path: ".git/config", data: new Uint8Array([120]) },
          { path: ".hidden/x.meltemi", data: new Uint8Array([120]) },
        ]),
      );
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: "Open", exact: true }).click();
      await (await chooser).setFiles(empty);
      await until(
        page,
        "the archive refused",
        () =>
          document.querySelector(".status-text")?.textContent ===
          "empty.zip holds no file of a project.",
      );
      assert.equal(await page.locator("dialog[open]").count(), 0);
    },
  },
  {
    name: "explorer: hides to a rail with Ctrl+B and keeps it, takes the focus with Ctrl+Shift+E and walks with the arrows",
    async run({ page }) {
      const hide = page.getByRole("button", { name: "Hide the explorer", exact: true });
      assert.equal(await hide.getAttribute("title"), "Hide the explorer (Ctrl+B)");
      assert.equal(await hide.getAttribute("aria-keyshortcuts"), "Control+B");
      // The rail's button is out of the accessibility tree while the explorer is open.
      const show = page.locator(".explorer-rail button");
      assert.equal(await show.getAttribute("aria-label"), "Show the explorer");
      assert.equal(await show.getAttribute("title"), "Show the explorer (Ctrl+B)");
      await page.locator(".code-input").focus();
      await page.keyboard.press("Control+b");
      await until(
        page,
        "the rail",
        () => document.querySelector("#explorer")?.getAttribute("data-collapsed") === "true",
      );
      await page.waitForTimeout(250);
      assert.equal(
        Math.round((await page.locator("#explorer").boundingBox())!.width),
        36,
        "a rail",
      );
      await page.reload();
      await ready(page);
      assert.equal(await page.locator("#explorer").getAttribute("data-collapsed"), "true");
      // Ctrl+Shift+E opens it again and puts the focus on the open file.
      await page.keyboard.press("Control+Shift+E");
      await until(
        page,
        "the tree focused",
        () => document.activeElement?.getAttribute("data-key") === "f:diagrams/overview.meltemi",
      );
      await page.keyboard.press("ArrowUp");
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("data-key")),
        "d:diagrams",
      );
      await page.keyboard.press("ArrowLeft");
      assert.equal(
        await page.locator('.tree li[data-key="d:diagrams"]').getAttribute("aria-expanded"),
        "false",
      );
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("data-key")),
        "f:diagrams/overview.meltemi",
      );
      // The edge resizes by the keyboard, and the width is kept.
      await page.locator(".explorer-edge").focus();
      for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(250);
      const width = Math.round((await page.locator("#explorer").boundingBox())!.width);
      assert.equal(width, 260 + 48);
      await page.reload();
      await ready(page);
      assert.equal(Math.round((await page.locator("#explorer").boundingBox())!.width), width);
    },
  },
  {
    name: "code: folds to a rail from the bar, keeps it, unfolds with Ctrl+J and folds from a double click on the divider",
    async run({ page }) {
      const transform = () =>
        page.evaluate(() => getComputedStyle(document.querySelector("#app .content")!).transform);
      const folded = (state: boolean) =>
        until(
          page,
          state ? "the rail" : "the code open",
          (want) => document.querySelector("#code-pane")?.getAttribute("data-collapsed") === want,
          String(state),
        );
      const kept = () =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("meltemi-playground:settings:v1") ?? "{}") as {
              split?: number;
              code?: { collapsed?: boolean };
            },
        );
      const before = await transform();
      const share = await page.locator(".divider").getAttribute("aria-valuenow");
      // The grid's columns move on the page's transition, and not under reduced motion.
      const columns = () =>
        page.evaluate(() => getComputedStyle(document.querySelector(".panes")!).transitionDuration);
      assert.equal(await columns(), "0.18s");
      await page.emulateMedia({ reducedMotion: "reduce" });
      assert.equal(await columns(), "0s");
      await page.emulateMedia({ reducedMotion: "no-preference" });
      // The bar's button folds the pane; the canvas keeps its viewport.
      const hide = page.getByRole("button", { name: "Hide the code", exact: true });
      assert.equal(await hide.getAttribute("aria-expanded"), "true");
      await hide.click();
      await folded(true);
      await page.waitForTimeout(250);
      assert.equal(Math.round((await page.locator("#code-pane").boundingBox())!.width), 36);
      const show = page.getByRole("button", { name: "Show the code", exact: true });
      assert.equal(await show.isVisible(), true);
      assert.equal(await show.getAttribute("aria-expanded"), "false");
      assert.equal(await show.getAttribute("aria-controls"), "code-pane");
      assert.equal(await page.locator(".code-input").isVisible(), false);
      assert.equal(await page.locator(".divider").isVisible(), false);
      assert.equal(await transform(), before, "the canvas keeps its viewport");
      assert.equal((await kept()).code?.collapsed, true);
      await page.screenshot({ path: join(output, "code-rail-light.png") });
      // The fold survives a reload.
      await page.reload();
      await ready(page);
      assert.equal(await page.locator("#code-pane").getAttribute("data-collapsed"), "true");
      // Ctrl+J unfolds it at its kept share and puts the focus in the code.
      await page.keyboard.press("Control+j");
      await folded(false);
      await page.waitForTimeout(250);
      assert.equal(await page.locator(".divider").getAttribute("aria-valuenow"), share);
      assert.equal(await page.evaluate(() => document.activeElement?.className), "code-input");
      assert.equal((await kept()).code?.collapsed, false);
      // Ctrl+J from the code folds it and moves the focus to the rail's button.
      await page.keyboard.press("Control+j");
      await folded(true);
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
        "Show the code",
      );
      await show.click();
      await folded(false);
      // The columns move for 180 ms: the divider is measured once it stays where it is.
      const divider = page.locator(".divider");
      let grip = (await divider.boundingBox())!;
      for (let tries = 0; tries < 20; tries++) {
        await page.waitForTimeout(80);
        const next = (await divider.boundingBox())!;
        if (next.x === grip.x) break;
        grip = next;
      }
      // The divider dragged to 60 %, then double-clicked: the pane folds and the share stays.
      const target = await page.evaluate(() => {
        const code = document.querySelector(".code-pane")!.getBoundingClientRect();
        const right = document.querySelector(".panes")!.getBoundingClientRect().right;
        return code.left + 0.6 * (right - code.left - 6);
      });
      await page.mouse.move(grip.x + 3, grip.y + 200);
      await page.mouse.down();
      await page.mouse.move(target, grip.y + 200, { steps: 6 });
      await page.mouse.up();
      await until(
        page,
        "the share at 60 %",
        () => document.querySelector(".divider")?.getAttribute("aria-valuenow") === "60",
      );
      await divider.dblclick();
      await folded(true);
      assert.equal(await divider.getAttribute("aria-valuenow"), "60");
      assert.equal(Math.round(((await kept()).split ?? 0) * 100), 60);
      await show.click();
      await folded(false);
      await page.waitForTimeout(250);
      assert.equal(await divider.getAttribute("aria-valuenow"), "60");
      const width = (await page.locator("#code-pane").boundingBox())!.width;
      const room = await page.evaluate(() => {
        const explorer = document.querySelector("#explorer")!.getBoundingClientRect().width;
        return document.querySelector(".panes")!.getBoundingClientRect().width - explorer - 7;
      });
      assert.equal(Math.round((width / room) * 100), 60);
    },
  },
  {
    name: "code: the rail counts the file's errors, Go to code unfolds the pane, a file and a canvas selection leave it folded",
    async run({ page }) {
      const folded = (state: boolean) =>
        until(
          page,
          state ? "the rail" : "the code open",
          (want) => document.querySelector("#code-pane")?.getAttribute("data-collapsed") === want,
          String(state),
        );
      const badge = page.locator(".code-rail-problems");
      // An error typed in the file shows as a count on the rail once the pane is folded.
      await caretAfter(page, "direction LR");
      await page.keyboard.type('\n  style missing { fill "#fff" }');
      await analysed(page);
      await page.keyboard.press("Control+j");
      await folded(true);
      await until(page, "the badge", () => {
        const span = document.querySelector(".code-rail-problems");
        return span !== null && !span.hasAttribute("hidden") && span.textContent === "1";
      });
      assert.match((await badge.getAttribute("title")) ?? "", /^Problems: 1 error/);
      assert.match(
        (await page.locator('.sr-only[role="status"]').textContent()) ?? "",
        /overview\.meltemi: Problems: 1 error/,
      );
      // Fixing the line (commented out) removes the number.
      await page.keyboard.press("Control+j");
      await folded(false);
      await selectText(page, "style missing");
      await page.keyboard.type("// style missing");
      await analysed(page);
      assert.equal(await badge.isHidden(), true);
      // Go to code from the canvas's menu unfolds the pane and selects the element with the focus.
      await page.keyboard.press("Control+j");
      await folded(true);
      const api = page.locator('#app .content g[data-id="api"][data-role="element"]').first();
      await api.click({ button: "right" });
      await page.getByRole("menuitem", { name: "Go to code" }).click();
      await folded(false);
      await until(
        page,
        "the declaration selected",
        () =>
          document.activeElement?.className === "code-input" &&
          (document.activeElement as HTMLTextAreaElement).value
            .slice(
              (document.activeElement as HTMLTextAreaElement).selectionStart,
              (document.activeElement as HTMLTextAreaElement).selectionEnd,
            )
            .includes("api"),
      );
      // Opening a file from the tree and selecting on the canvas leave a folded pane folded.
      await page.keyboard.press("Control+j");
      await folded(true);
      await page
        .locator('.tree li[data-key="f:diagrams/overview.meltemi"] > .tree-row .tree-name')
        .click();
      await page.waitForTimeout(250);
      assert.equal(await page.locator("#code-pane").getAttribute("data-collapsed"), "true");
      const db = page.locator('#app .content g[data-id="db"][data-role="element"]').first();
      await db.click();
      await page.waitForTimeout(250);
      assert.equal(await page.locator("#code-pane").getAttribute("data-collapsed"), "true");
      // Its text is selected in the code when the pane unfolds.
      await page.getByRole("button", { name: "Show the code", exact: true }).click();
      await folded(false);
      const selected = await page.evaluate(() => {
        const area = document.querySelector(".code-input") as HTMLTextAreaElement;
        return area.value.slice(area.selectionStart, area.selectionEnd);
      });
      assert.match(selected, /db/);
    },
  },
  {
    name: "code: the rail in the dark",
    dark: true,
    init: () => {
      localStorage.setItem(
        "meltemi-playground:settings:v1",
        JSON.stringify({ theme: "dark", code: { collapsed: true } }),
      );
    },
    async run({ page }) {
      assert.equal(await page.locator("#code-pane").getAttribute("data-collapsed"), "true");
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(output, "code-rail-dark.png") });
    },
  },
  {
    name: "code: a kept fold is ignored on a narrow screen, where Ctrl+J switches between the Code and Canvas tabs",
    viewport: { width: 375, height: 812 },
    init: () => {
      localStorage.setItem(
        "meltemi-playground:settings:v1",
        JSON.stringify({ code: { collapsed: true } }),
      );
    },
    async run({ page }) {
      assert.equal(await page.locator(".view-tabs").isVisible(), true);
      assert.equal(await page.locator("#tab-canvas").getAttribute("aria-selected"), "true");
      await page.keyboard.press("Control+j");
      assert.equal(await page.locator("#tab-code").getAttribute("aria-selected"), "true");
      assert.equal(await page.locator(".code-input").isVisible(), true);
      assert.equal(await page.locator(".code-rail").isVisible(), false);
      assert.equal(
        await page.getByRole("button", { name: "Hide the code", exact: true }).isVisible(),
        false,
      );
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      assert.equal(wide, false, "no sideways scrolling");
      await page.keyboard.press("Control+j");
      assert.equal(await page.locator("#tab-canvas").getAttribute("aria-selected"), "true");
      assert.equal(await page.locator(".canvas-pane").isVisible(), true);
      await page.keyboard.press("Control+j");
      assert.equal(await page.locator("#tab-code").getAttribute("aria-selected"), "true");
    },
  },
  {
    name: "code: a kept value that is not a boolean opens the code",
    init: () => {
      localStorage.setItem(
        "meltemi-playground:settings:v1",
        JSON.stringify({ code: { collapsed: "yes" } }),
      );
    },
    async run({ page }) {
      assert.equal(await page.locator("#code-pane").getAttribute("data-collapsed"), "false");
      assert.equal(await page.locator(".code-input").isVisible(), true);
      await page.keyboard.press("Control+j");
      await until(
        page,
        "the rail",
        () => document.querySelector("#code-pane")?.getAttribute("data-collapsed") === "true",
      );
    },
  },
  {
    name: "properties: fold from the header, keep it, Ctrl+Alt+B from the code and the stage, not from a field",
    async run({ page }) {
      const aside = page.locator("#mdg-inspector");
      const toggle = page.getByRole("button", { name: "Show the properties", exact: true });
      const fold = page.getByRole("button", { name: "Hide the properties panel", exact: true });
      const rail = page.getByRole("button", { name: "Show the properties panel", exact: true });
      const transform = () =>
        page.locator("#app .content").evaluate((e: HTMLElement) => e.style.transform);
      const collapsed = (on: boolean) =>
        until(
          page,
          on ? "the properties' rail" : "the properties open",
          (want) =>
            document.querySelector("#mdg-inspector")?.getAttribute("data-collapsed") === want,
          String(on),
        );
      // The page names its chord to the canvas: the titles say it, the names do not.
      assert.equal(await toggle.getAttribute("title"), "Show the properties (Ctrl+Alt+B)");
      assert.equal(await toggle.getAttribute("aria-keyshortcuts"), "Control+Alt+B");
      assert.equal(await fold.getAttribute("title"), "Hide the properties panel (Ctrl+Alt+B)");
      assert.equal(await fold.getAttribute("aria-keyshortcuts"), "Control+Alt+B");
      const before = await transform();
      await fold.click();
      await collapsed(true);
      await page.waitForTimeout(250);
      assert.equal(Math.round((await aside.boundingBox())!.width), 36);
      assert.equal(await transform(), before, "the canvas keeps its viewport");
      await page.mouse.move(5, 500);
      assert.equal(await rail.getAttribute("title"), "Show the properties panel (Ctrl+Alt+B)");
      await page.screenshot({ path: join(output, "inspector-rail-light.png") });
      // The fold is kept with the page's settings.
      await page.reload();
      await ready(page);
      assert.equal(await aside.getAttribute("data-collapsed"), "true");
      // Ctrl+Alt+B from the code unfolds it and gives it the focus.
      await page.locator(".code-input").focus();
      await page.keyboard.press("Control+Alt+b");
      await collapsed(false);
      assert.equal(await page.evaluate(() => document.activeElement?.id), "mdg-inspector");
      // With the stage focused the canvas lets the chord through to the page.
      await page.locator("#app .stage").focus();
      await page.keyboard.press("Control+Alt+b");
      await collapsed(true);
      // Not from a field: the inspector's Title field, the explorer's rename box.
      await page.keyboard.press("Control+Alt+b");
      await collapsed(false);
      await aside.locator("#mdg-inspector-tab-details").click();
      await aside.getByRole("textbox", { name: "Title", exact: true }).focus();
      await page.keyboard.press("Control+Alt+b");
      await page.waitForTimeout(200);
      assert.equal(await aside.getAttribute("data-collapsed"), "false");
      await page.locator('.tree li[data-key="f:diagrams/overview.meltemi"] > .tree-row').click();
      await page.keyboard.press("F2");
      const rename = page.locator(".tree input");
      await rename.waitFor();
      await page.keyboard.press("Control+Alt+b");
      await page.waitForTimeout(200);
      assert.equal(await aside.getAttribute("data-collapsed"), "false");
      await page.keyboard.press("Escape");
    },
  },
  {
    name: "properties: the rail in the dark",
    dark: true,
    init: () => {
      localStorage.setItem(
        "meltemi-playground:settings:v1",
        JSON.stringify({ theme: "dark", canvas: { inspector: false } }),
      );
    },
    async run({ page }) {
      assert.equal(await page.locator("#mdg-inspector").getAttribute("data-collapsed"), "true");
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(output, "inspector-rail-dark.png") });
    },
  },
  {
    name: "properties: a first visit on a 1000 px window starts with the rails, and a reload keeps an unfold",
    viewport: { width: 1000, height: 800 },
    async run({ page }) {
      assert.equal(await page.locator("#mdg-inspector").getAttribute("data-collapsed"), "true");
      assert.equal(await page.locator("#explorer").getAttribute("data-collapsed"), "true");
      await page.getByRole("button", { name: "Show the properties panel", exact: true }).click();
      await until(
        page,
        "the properties open",
        () => document.querySelector("#mdg-inspector")?.getAttribute("data-collapsed") === "false",
      );
      await page.reload();
      await ready(page);
      assert.equal(await page.locator("#mdg-inspector").getAttribute("data-collapsed"), "false");
    },
  },
  {
    name: "properties: on a narrow screen the Canvas tab keeps the panel, and Ctrl+Alt+B folds it there",
    viewport: { width: 375, height: 812 },
    init: () => {
      localStorage.setItem(
        "meltemi-playground:settings:v1",
        JSON.stringify({ canvas: { inspector: true } }),
      );
    },
    async run({ page }) {
      await page.locator("#tab-canvas").click();
      assert.equal(await page.locator("#mdg-inspector").isVisible(), true);
      assert.equal(await page.locator("#mdg-inspector").getAttribute("data-collapsed"), "false");
      await page.keyboard.press("Control+Alt+b");
      await until(
        page,
        "the properties' rail",
        () => document.querySelector("#mdg-inspector")?.getAttribute("data-collapsed") === "true",
      );
      assert.equal(await page.locator("#tab-canvas").getAttribute("aria-selected"), "true");
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      assert.equal(wide, false, "no sideways scrolling");
    },
  },
  {
    name: "properties: a kept value that is not a boolean opens the panel",
    init: () => {
      localStorage.setItem(
        "meltemi-playground:settings:v1",
        JSON.stringify({ canvas: { inspector: "no" } }),
      );
    },
    async run({ page }) {
      assert.equal(await page.locator("#mdg-inspector").getAttribute("data-collapsed"), "false");
      assert.equal(
        await page
          .getByRole("button", { name: "Show the properties", exact: true })
          .getAttribute("aria-pressed"),
        "true",
      );
    },
  },
  {
    name: "tooltips: the page's buttons show their name and key in the canvas's bubble, after a moment",
    async run({ page }) {
      const pageTip = page.locator(":not(#app) > .tooltip");
      const undo = page.getByRole("button", { name: "Undo", exact: true });
      assert.equal(await undo.getAttribute("title"), "Undo (Ctrl+Z)");
      assert.equal(await undo.getAttribute("aria-keyshortcuts"), "Control+Z");
      await undo.hover();
      assert.equal(await pageTip.isVisible(), false, "not at once");
      await pageTip.waitFor({ state: "visible", timeout: 2000 });
      assert.equal(await pageTip.textContent(), "Undo (Ctrl+Z)");
      await page.mouse.move(700, 600);
      assert.equal(await undo.getAttribute("title"), "Undo (Ctrl+Z)");
      // On the canvas, one bubble: the canvas's own.
      await page.locator('#app .toolbar button[aria-label="Zoom in"]').hover();
      await page.locator("#app > .tooltip").waitFor({ state: "visible", timeout: 2000 });
      assert.equal(await page.locator(".tooltip:visible").count(), 1);
      await page.mouse.move(700, 600);
      // Format says its key in its title only.
      const format = page.getByRole("button", { name: "Format the file", exact: true });
      assert.equal(await format.getAttribute("title"), "Format the file (Shift+Alt+F)");
      assert.equal(await format.getAttribute("aria-keyshortcuts"), "Shift+Alt+F");
      // The explorer's fold buttons and the code's say Ctrl+B and Ctrl+J the same way.
      const hideExplorer = page.getByRole("button", { name: "Hide the explorer", exact: true });
      assert.equal(await hideExplorer.getAttribute("title"), "Hide the explorer (Ctrl+B)");
      assert.equal(await hideExplorer.getAttribute("aria-keyshortcuts"), "Control+B");
      const hideCode = page.getByRole("button", { name: "Hide the code", exact: true });
      assert.equal(await hideCode.getAttribute("title"), "Hide the code (Ctrl+J)");
      assert.equal(await hideCode.getAttribute("aria-keyshortcuts"), "Control+J");
      // The theme switch says what a press does.
      await page.getByRole("button", { name: "Switch to the dark theme", exact: true }).click();
      await page.getByRole("button", { name: "Switch to the light theme", exact: true }).click();
      assert.equal(
        await page.getByRole("button", { name: "Switch to the dark theme", exact: true }).count(),
        1,
      );
      // Three panes, three pictures.
      const glyph = (button: Locator) =>
        button.evaluate((b) =>
          [...b.querySelectorAll("path")].map((p) => p.getAttribute("d")).join("|"),
        );
      const glyphs = [
        await glyph(hideExplorer),
        await glyph(hideCode),
        await glyph(page.getByRole("button", { name: "Hide the properties panel", exact: true })),
      ];
      assert.equal(new Set(glyphs).size, 3, glyphs.join(" / "));
      // Every icon button of the header, the explorer and the code bar has a title.
      const untitled = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            ".topbar .button, .explorer-bar .button, .explorer-head .button, .code-path .button",
          ),
        ]
          .filter((b) => !b.getAttribute("title"))
          .map((b) => b.getAttribute("aria-label") ?? b.textContent),
      );
      assert.deepEqual(untitled, []);
    },
  },
  {
    name: "explorer: on a narrow screen it is the Files tab, and opening a diagram shows the code",
    viewport: { width: 375, height: 812 },
    async run({ page }) {
      await page.getByRole("tab", { name: "Files" }).click();
      assert.equal(await page.locator("#explorer").isVisible(), true);
      assert.equal(await page.locator("#code-pane").isVisible(), false);
      await page.locator('.tree li[data-key="f:diagrams/overview.meltemi"] .tree-name').click();
      await until(
        page,
        "the code tab",
        () => document.querySelector("#tab-code")?.getAttribute("aria-selected") === "true",
      );
      assert.equal(await page.locator("#code-pane").isVisible(), true);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
      );
    },
  },
  {
    name: "explorer: opens a folder over 180 ms, at once with reduced motion, and draws its panels in light and dark",
    async run({ page }) {
      const duration = () =>
        page
          .locator(".tree-group-wrap")
          .first()
          .evaluate((wrap) => getComputedStyle(wrap).transitionDuration);
      assert.equal(await duration(), "0.18s");
      await page.emulateMedia({ reducedMotion: "reduce" });
      assert.equal(await duration(), "0s");
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await openTemplate(page, "purchase");
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page
          .locator("#explorer")
          .screenshot({ path: join(output, `explorer-${scheme}.png`) });
        const panel = await projectsPanel(page);
        await panel.screenshot({ path: join(output, `switcher-panel-${scheme}.png`) });
        await panel.getByRole("button", { name: "New project…" }).click();
        await page.waitForTimeout(250);
        await page
          .locator("dialog.new-project")
          .screenshot({ path: join(output, `new-project-${scheme}.png`) });
        await page.keyboard.press("Escape");
      }
    },
  },
  {
    name: "exports SVG as the CLI does, PNG at its scale, the HTML player and a PDF page",
    async run({ page }) {
      // A static server entitles nobody: the branding switch is locked, and the export keeps it.
      await page.getByRole("button", { name: "Export", exact: true }).click();
      assert.equal(
        await page
          .locator("dialog[open]")
          .getByRole("switch", { name: /^Meltemi branding/ })
          .isDisabled(),
        true,
      );
      await page.keyboard.press("Escape");
      const svg = await exportWith(page, { format: "svg" });
      assert.equal(readFileSync(svg, "utf8"), cliSvg("flow", "diagrams/overview.meltemi"));

      const png = readFileSync(await exportWith(page, { format: "png", fields: { Scale: "2" } }));
      assert.equal(png.toString("latin1", 1, 4), "PNG");
      const svgText = readFileSync(svg, "utf8");
      const width = Number(/width="([\d.]+)"/.exec(svgText)![1]);
      const height = Number(/height="([\d.]+)"/.exec(svgText)![1]);
      assert.equal(png.readUInt32BE(16), Math.round(width * 2));
      assert.equal(png.readUInt32BE(20), Math.round(height * 2));

      const html = readFileSync(await exportWith(page, { format: "html" }), "utf8");
      assert.match(html, /MeltemiPlayer/);
      assert.match(html, /Content-Security-Policy/);

      await page.evaluate(() => {
        (window as unknown as { printed: number }).printed = 0;
      });
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      const dialog = page.locator("dialog[open]");
      await dialog.locator(`.format-groups input[value="pdf"]`).check();
      await openMore(dialog);
      await dialog.getByLabel("Size", { exact: true }).fill("480x300");
      await dialog.locator(".dialog-actions .primary").click();
      await page.waitForFunction(() => document.querySelector(".print-frame") !== null);
      const frame = await page.locator(".print-frame").getAttribute("srcdoc");
      assert.match(frame ?? "", /@page \{ size: 480px 300px; margin: 0; \}/);
      assert.match(frame ?? "", /<svg/);
      await page.waitForFunction(() =>
        /Save as PDF/.test(document.querySelector(".status-text")?.textContent ?? ""),
      );
    },
  },
  {
    name: "stories: exports every story in one player, HTML only, and leaves out one that cannot be drawn",
    async run({ page }) {
      await page.locator(".code-input").fill(FLOWS_SOURCE);
      await analysed(page);
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      let dialog = page.locator("dialog[open]");
      const what = dialog.getByLabel("What");
      // After the stories.
      assert.deepEqual((await what.locator("option").allTextContents()).slice(-3), [
        "Story purchase · A purchase",
        "Story refund · Refund",
        "Every story (2)",
      ]);
      await dialog.locator(`.format-groups input[value="png"]`).check();
      await what.selectOption("stories");
      // HTML only, with the player's fields.
      // The other formats stay listed, marked unavailable.
      const offered = await dialog
        .locator(".format-groups .segmented-option:not(.unavailable) input")
        .evaluateAll((all) => all.map((o) => (o as HTMLInputElement).value));
      assert.deepEqual(offered, ["html"]);
      assert.equal(await dialog.locator(".format-groups .segmented-option.unavailable").count(), 6);
      assert.equal(await dialog.locator(".format-groups input:checked").inputValue(), "html");
      await openMore(dialog);
      assert.equal(await dialog.getByLabel("Scale", { exact: true }).isVisible(), false);
      assert.equal(await dialog.getByLabel("Instant", { exact: true }).isVisible(), false);
      assert.equal(await dialog.getByLabel("Plays when it opens").isVisible(), true);
      assert.equal(await dialog.getByLabel("Loops").isVisible(), true);
      await dialog.getByLabel("Loops").check();
      const page_ = readFileSync(
        await download(page, () => dialog.locator(".dialog-actions .primary").click()),
        "utf8",
      );
      assert.match(page_, /<meltemi-player\b[^>]*\bloop(?:\s|>)/);
      assert.deepEqual(
        playerDocument(page_).stories.map((s) => s.id),
        ["purchase", "refund"],
      );
      await until(
        page,
        "the status names the file and the stories",
        () =>
          document.querySelector(".status-text")?.textContent ===
          "Downloaded overview.stories.html with 2 stories: purchase, refund.",
      );
      // A story that cannot be drawn is left out, and the status line names it.
      await page.locator(".code-input").fill(`${FLOWS_SOURCE}${BROKEN_STORY}`);
      await analysed(page);
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      dialog = page.locator("dialog[open]");
      await dialog.getByLabel("What").selectOption("stories");
      const left = readFileSync(
        await download(page, () => dialog.locator(".dialog-actions .primary").click()),
        "utf8",
      );
      assert.deepEqual(
        playerDocument(left).stories.map((s) => s.id),
        ["purchase", "refund"],
      );
      await until(page, "the status names the story left out", () =>
        (document.querySelector(".status-text")?.textContent ?? "").includes(
          "The story `outage` was left out",
        ),
      );
      // One story: no such target.
      await page.locator(".code-input").fill(PURCHASE_SOURCE);
      await analysed(page);
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      dialog = page.locator("dialog[open]");
      assert.equal(await dialog.getByLabel("What").locator('option[value="stories"]').count(), 0);
      await page.keyboard.press("Escape");
    },
  },
  {
    name: "stories: one picture per scene, a zip of the CLI's SVGs, a PDF page per scene, unchecked at each opening",
    async run({ page }) {
      await page.locator(".code-input").fill(FLOWS_SOURCE);
      await analysed(page);
      const open = async () => {
        await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
        const dialog = page.locator("dialog[open]");
        await dialog.getByLabel("What").selectOption("story:purchase");
        return dialog;
      };
      let dialog = await open();
      const box = () => dialog.getByLabel("One picture per scene");
      await dialog.locator(`.format-groups input[value="svg"]`).check();
      assert.equal(await box().isVisible(), true);
      assert.equal(await box().isChecked(), false);
      await openMore(dialog);
      await dialog.getByLabel("Instant", { exact: true }).fill("1s");
      await box().check();
      // The instant gives way.
      assert.equal(await dialog.getByLabel("Instant", { exact: true }).isVisible(), false);
      await dialog.screenshot({ path: join(output, "export-scenes.png") });
      const zip = await download(page, () => dialog.locator(".dialog-actions .primary").click());
      assert.ok(zip.endsWith("overview.purchase.scenes.zip"), zip);
      const entries = await readZip(new Uint8Array(readFileSync(zip)));
      assert.deepEqual(
        entries.map((e) => e.path),
        ["overview.purchase.overview.svg", "overview.purchase.processing.svg"],
      );
      const cli = cliScenes(FLOWS_SOURCE, "purchase");
      for (const entry of entries) {
        assert.equal(new TextDecoder().decode(entry.data), cli[entry.path], entry.path);
      }
      await until(
        page,
        "the status counts the pictures",
        () =>
          document.querySelector(".status-text")?.textContent ===
          "Downloaded overview.purchase.scenes.zip with 2 pictures, one per scene.",
      );
      // Unchecked at the next opening: one frame again.
      dialog = await open();
      assert.equal(await box().isChecked(), false);
      await openMore(dialog);
      assert.equal(await dialog.getByLabel("Instant", { exact: true }).isVisible(), true);
      // No box for a video or a diagram.
      await dialog.locator(`.format-groups input[value="gif"]`).check();
      assert.equal(await box().isVisible(), false);
      await dialog.locator(`.format-groups input[value="svg"]`).check();
      await dialog.getByLabel("What").selectOption("diagram:checkout");
      assert.equal(await box().isVisible(), false);
      // A PDF of a page per scene, every page the larger frame's size, with no margin.
      await dialog.getByLabel("What").selectOption("story:purchase");
      await dialog.locator(`.format-groups input[value="pdf"]`).check();
      await box().check();
      await dialog.locator(".dialog-actions .primary").click();
      await page.waitForFunction(() => document.querySelector(".print-frame") !== null);
      const frame = (await page.locator(".print-frame").getAttribute("srcdoc")) ?? "";
      assert.equal(frame.match(/<section /g)?.length, 2);
      assert.match(frame, /@page \{ size: [\d.]+px [\d.]+px; margin: 0; \}/);
      assert.match(frame, /<section style="background: [^"]*"><svg/);
      await until(page, "the status counts the pages", () =>
        /2 pages, one per scene/.test(document.querySelector(".status-text")?.textContent ?? ""),
      );
      // PNGs, drawn one by one into the archive.
      dialog = await open();
      await dialog.locator(`.format-groups input[value="png"]`).check();
      await box().check();
      await dialog.getByLabel("Scale", { exact: true }).fill("1");
      const pngs = await readZip(
        new Uint8Array(
          readFileSync(
            await download(page, () => dialog.locator(".dialog-actions .primary").click()),
          ),
        ),
      );
      assert.deepEqual(
        pngs.map((e) => [e.path, Buffer.from(e.data).toString("latin1", 1, 4)]),
        [
          ["overview.purchase.overview.png", "PNG"],
          ["overview.purchase.processing.png", "PNG"],
        ],
      );
    },
  },
  {
    name: "stories: cancelling while the PNG of every scene is drawn downloads nothing",
    async run({ page }) {
      await page.locator(".code-input").fill(`${PURCHASE_SOURCE}${SIX_SCENES}`);
      await analysed(page);
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      const dialog = page.locator("dialog[open]");
      await dialog.getByLabel("What").selectOption("story:six");
      await dialog.locator(`.format-groups input[value="png"]`).check();
      await dialog.getByLabel("One picture per scene").check();
      // Large pictures take their time: the cancel lands while they are drawn.
      await openMore(dialog);
      await dialog.getByLabel("Size", { exact: true }).fill("6000x3600");
      let downloaded = false;
      page.on("download", () => (downloaded = true));
      await dialog.locator(".dialog-actions .primary").click();
      await page.waitForFunction(() =>
        /^(Drawing|Picture)/.test(
          document.querySelector("dialog[open] .progress-row")?.textContent ?? "",
        ),
      );
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await until(
        page,
        "the status says the export was cancelled",
        () => document.querySelector(".status-text")?.textContent === "The export was cancelled.",
      );
      await page.waitForTimeout(500);
      assert.equal(downloaded, false, "no zip is downloaded");
    },
  },
  {
    name: "stories: New story writes a story and plays its empty scene; Export scenes opens the dialog with the box checked",
    async run({ page }) {
      await page.locator(".code-input").fill(FLOWS_SOURCE);
      await analysed(page);
      const app = page.locator("#app");
      const button = app.getByRole("button", { name: "New story", exact: true });
      await button.waitFor({ state: "visible" });
      await button.click();
      await until(page, "the new story in the text", () =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.endsWith(
          "\nstory story1 for checkout {\n  scene scene1 {\n  }\n}\n",
        ),
      );
      await analysed(page);
      await until(
        page,
        "the story's timeline",
        () => (document.querySelector("#app .timeline") as HTMLElement | null)?.hidden === false,
      );
      assert.equal(await app.getByRole("combobox", { name: "Story" }).inputValue(), "story1");
      assert.equal(await app.locator(".timeline .scene-row").count(), 1);
      await until(page, "the status says what to add", () =>
        /Created the story `?story1`?: select on the frame and press Add to scene/.test(
          document.querySelector("#app .status")?.textContent ?? "",
        ),
      );
      await page.screenshot({ path: join(output, "new-story.png") });
      // Undone like any edit: story mode ends.
      await page.keyboard.press("Control+z");
      await analysed(page);
      assert.equal((await code(page)).includes("story story1"), false);
      // The timeline's Export scenes: the dialog on that story, SVG, the box checked.
      await app.getByRole("combobox", { name: "Story" }).selectOption("refund");
      await until(
        page,
        "the refund timeline",
        () => (document.querySelector("#app .timeline") as HTMLElement | null)?.hidden === false,
      );
      await app.getByRole("button", { name: /^Export a picture of every scene/ }).click();
      const dialog = page.locator("dialog[open]");
      await dialog.waitFor();
      assert.equal(await dialog.getByLabel("What").inputValue(), "story:refund");
      assert.equal(await dialog.locator(".format-groups input:checked").inputValue(), "svg");
      assert.equal(await dialog.getByLabel("One picture per scene").isChecked(), true);
      await openMore(dialog);
      assert.equal(await dialog.getByLabel("Instant", { exact: true }).isVisible(), false);
      const zip = await download(page, () => dialog.locator(".dialog-actions .primary").click());
      assert.deepEqual(
        (await readZip(new Uint8Array(readFileSync(zip)))).map((e) => e.path),
        ["overview.refund.request.svg", "overview.refund.refunded.svg"],
      );
    },
  },
  {
    name: "stories: the words of every story and of every scene in Spanish",
    locale: "es-CL",
    async run({ page }) {
      await page.locator(".code-input").fill(FLOWS_SOURCE);
      await analysed(page);
      await page.locator(".topbar").getByRole("button", { name: "Exportar", exact: true }).click();
      const dialog = page.locator("dialog[open]");
      const what = dialog.getByLabel("Qué");
      assert.equal(
        (await what.locator("option").allTextContents()).at(-1),
        "Todas las historias (2)",
      );
      await what.selectOption("story:purchase");
      await dialog.locator(`.format-groups input[value="svg"]`).check();
      assert.equal(await dialog.getByLabel("Una imagen por escena").isVisible(), true);
      await page.keyboard.press("Escape");
      assert.equal(
        await page
          .locator("#app")
          .getByRole("button", { name: "Nueva historia", exact: true })
          .count(),
        1,
      );
    },
  },
  {
    name: "records GIF, WebM and MP4 from a story, frame by frame",
    async run({ page }) {
      await openTemplate(page, "purchase");
      await openFile(page, "stories/purchase.meltemi");
      const gif = await exportWith(page, { format: "gif", fields: { Duration: "2s" } });
      assert.equal(readFileSync(gif).toString("latin1", 0, 6), "GIF89a");
      if (ffprobe) {
        const stream = probe(gif, "stream=codec_name,width,height");
        assert.deepEqual([stream.codec_name, stream.width, stream.height], ["gif", 960, 540]);
      }
      for (const format of ["webm", "mp4"] as const) {
        const path = await exportWith(page, { format, fields: { Duration: "2s" } });
        if (!ffprobe) continue;
        const stream = probe(path, "stream=codec_name,width,height,nb_read_frames");
        assert.ok(
          format === "mp4"
            ? stream.codec_name === "h264"
            : /^vp[89]$/.test(String(stream.codec_name)),
          `${format}: ${stream.codec_name}`,
        );
        assert.equal(stream.width, 1920);
        assert.equal(stream.height, 1080);
        assert.equal(Number(stream.nb_read_frames), 60, `${format} frames`);
      }
    },
  },
  {
    name: "records a GIF of endless effects for one loop when the Duration is left empty",
    async run({ page }) {
      await page.locator(".code-input").fill(ENDLESS);
      await analysed(page);
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      const dialog = page.locator("dialog[open]");
      await dialog.locator(`.format-groups input[value="gif"]`).check();
      // The empty field says what it gives.
      assert.equal(
        await dialog.getByLabel("Duration", { exact: true }).getAttribute("placeholder"),
        "6s, one loop of the effects",
      );
      const gif = await download(page, () => dialog.locator(".dialog-actions .primary").click());
      assert.equal(readFileSync(gif).toString("latin1", 0, 6), "GIF89a");
      await page.waitForFunction(() =>
        /the video lasts 6 s, one loop of them/.test(
          document.querySelector(".status-text")?.textContent ?? "",
        ),
      );
      if (ffprobe && ffmpeg) {
        const stream = probe(gif, "stream=codec_name,width,height,nb_read_frames");
        assert.deepEqual(
          [stream.codec_name, stream.width, stream.height, Number(stream.nb_read_frames)],
          ["gif", 960, 540, 90],
        );
        // The effects move: frames a third of the loop apart are different pictures.
        const hashes = frameHashes(gif);
        const picked = [hashes[0], hashes[30], hashes[60]];
        assert.equal(new Set(picked).size, 3, "three distinct frames");
      }
    },
  },
  {
    name: "draws a transparent MP4 over the theme's background and says so",
    async run({ page }) {
      await page.locator(".code-input").fill(ENDLESS);
      await analysed(page);
      const mp4 = await exportWith(page, {
        format: "mp4",
        fields: { Duration: "1s", Background: "transparent", Size: "320x180" },
      });
      await page.waitForFunction(() =>
        /MP4 has no transparency: the theme's background was used/.test(
          document.querySelector(".status-text")?.textContent ?? "",
        ),
      );
      if (ffprobe) {
        const stream = probe(mp4, "stream=codec_name,width,nb_read_frames");
        assert.deepEqual([stream.codec_name, stream.width], ["h264", 320]);
        assert.equal(Number(stream.nb_read_frames), 30);
      }
      // The browser's WebM has no alpha either: the theme's background, and where to get it.
      await exportWith(page, {
        format: "webm",
        fields: { Duration: "1s", Background: "transparent", Size: "320x180" },
      });
      await page.waitForFunction(() =>
        /records WebM without transparency.*--format webm --background transparent/.test(
          document.querySelector(".status-text")?.textContent ?? "",
        ),
      );
    },
  },
  {
    name: "runs the file's export profiles and downloads the model JSON and the catalog",
    async run({ page }) {
      await openTemplate(page, "purchase");
      await openFile(page, "diagrams/executive.meltemi");
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      // The profiles are a view of their own.
      await page.locator("dialog[open]").getByRole("tab", { name: "Profiles" }).click();
      const profiles = page.locator("dialog[open] .profiles li");
      assert.ok((await profiles.count()) >= 1, "the file has profiles");
      const name = (await profiles.first().locator("code").textContent())!;
      const file = await download(page, () =>
        profiles
          .first()
          .getByRole("button", { name: /^Export the profile/ })
          .click(),
      );
      assert.ok(file.includes(name), `${file} is named after ${name}`);
      await page.keyboard.press("Escape");

      const model = JSON.parse(
        readFileSync(
          await download(page, async () => {
            await page.getByRole("button", { name: "Download" }).click();
            await page.getByRole("menuitem", { name: /Model JSON/ }).click();
          }),
          "utf8",
        ),
      );
      assert.equal(model.format, "model-json");

      const catalog = readFileSync(
        await download(page, async () => {
          await page.getByRole("button", { name: "Download" }).click();
          await page.getByRole("menuitem", { name: /Catalog/ }).click();
        }),
        "utf8",
      );
      const data = JSON.parse(
        /<script type="application\/json" id="meltemi-catalog">([\s\S]*?)<\/script>/
          .exec(catalog)![1]!
          .replace(/\\u003c/g, "<"),
      );
      assert.equal(data.entries.filter((e: { kind: string }) => e.kind === "diagram").length, 4);
      assert.equal(data.entries.filter((e: { kind: string }) => e.kind === "story").length, 1);
      assert.doesNotMatch(catalog, /<(script|link)[^>]+(src|href)="https?:/);
    },
  },
  {
    name: "downloads a project that the command line validates",
    async run({ page }) {
      await openTemplate(page, "c4");
      const zip = await download(page, async () => {
        await page.getByRole("button", { name: "Download" }).click();
        await page.getByRole("menuitem", { name: /Project/ }).click();
      });
      const folder = join(output, "c4-project");
      rmSync(folder, { recursive: true, force: true });
      for (const entry of await readZip(new Uint8Array(readFileSync(zip)))) {
        mkdirSync(dirname(join(folder, entry.path)), { recursive: true });
        writeFileSync(join(folder, entry.path), entry.data);
      }
      let stdout = "";
      const status = cli(["validate", folder], {
        stdout: (t) => (stdout += t),
        stderr: (t) => (stdout += t),
        cwd: output,
      });
      assert.equal(status, 0, stdout);
      assert.match(stdout, /0 errors, 0 warnings/);
    },
  },
  {
    name: "puts the Tabler server icon alone on a free slide from the canvas's icon picker",
    async run({ page }) {
      await openTemplate(page, "free");
      await page.locator("#app .stage").focus();
      await page.keyboard.press("i");
      const picker = page.locator("#app").getByRole("dialog", { name: "Icons" });
      await picker.waitFor();
      // The canvas's own picker: the host opens no dialog of its own.
      assert.equal(await page.locator("dialog[open]").count(), 0);
      await picker.getByRole("radio", { name: "Only the icon" }).click();
      const search = picker.getByRole("combobox", { name: "Search icons" });
      await search.fill("server");
      // The packs load as they are first searched: the result comes once Tabler is there.
      await picker.locator('[role="option"][data-reference="tabler:server"]').waitFor();
      await page.screenshot({ path: join(output, "canvas-icon-picker.png") });
      await search.press("Enter");
      await until(page, "the icon written into the code", () =>
        /\n {2}icon icon1 "tabler:server"\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      assert.match(await code(page), /place icon1 at \(/);
    },
  },
  {
    name: "places AWS Lambda as an icon shape from the canvas, and drops the database icon onto a box",
    dark: true,
    async run({ page }) {
      await openTemplate(page, "flow");
      const app = page.locator("#app");
      await app.locator(".stage").focus();
      await page.keyboard.press("i");
      const picker = app.getByRole("dialog", { name: "Icons" });
      await picker.waitFor();
      assert.equal(
        await picker.getByRole("radio", { name: "Icon", exact: true }).getAttribute("aria-checked"),
        "true",
      );
      await page.keyboard.type("lambda");
      const lambda = picker.locator('[role="option"][data-reference="aws:lambda"]');
      await lambda.waitFor();
      await page.screenshot({ path: join(output, "canvas-icon-picker-dark.png") });
      await lambda.click();
      // The ghost shows the icon; a click on the empty canvas places it.
      const stage = (await app.locator(".stage").boundingBox())!;
      const at = { x: stage.x + 80, y: stage.y + stage.height - 120 };
      await page.mouse.move(at.x, at.y);
      await page.mouse.move(at.x + 2, at.y + 2);
      await app.locator('.overlay .ghost-icon[data-placement="icon"]').waitFor();
      await page.mouse.click(at.x, at.y);
      await until(page, "the icon shape written into the code", () =>
        /\n {2}node1\[""\]\n {2}style node1 \{ icon "aws:lambda"; shape icon \}\n/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      // A result dragged onto a box gives it the icon, and nothing else.
      await app.locator(".stage").focus();
      await page.keyboard.press("Escape");
      await page.keyboard.press("i");
      await picker.waitFor();
      await page.keyboard.type("database");
      const database = picker.locator('[role="option"][data-reference="tabler:database"]');
      await database.waitFor();
      const from = (await database.boundingBox())!;
      const db = (await app
        .locator('.content g[data-id="db"][data-role="element"]')
        .boundingBox())!;
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(db.x + db.width / 2, db.y + db.height / 2, { steps: 8 });
      await app.locator('.overlay .highlight.drop[data-target="db"]').waitFor();
      await page.screenshot({ path: join(output, "canvas-icon-drop-dark.png") });
      await page.mouse.up();
      await until(page, "the database's icon written into the code", () =>
        /style db \{ icon "tabler:database" \}/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      assert.doesNotMatch(await code(page), /node2/);
    },
  },
  {
    name: "creates the project's theme from the canvas, edits its file and styles from the strip",
    async run({ page }) {
      await openTemplate(page, "flow");
      const app = page.locator("#app");
      const fileText = (path: string) =>
        page.evaluate(
          (p) =>
            (
              window as unknown as {
                meltemiPlayground: { studio: { text(path: string): string } };
              }
            ).meltemiPlayground.studio.text(p),
          path,
        );
      await page.locator("#mdg-inspector-tab-style").click();
      await app.getByRole("button", { name: "New theme from this one…" }).click();
      const dialog = app.getByRole("dialog", { name: "New theme from this one" });
      await dialog.getByRole("textbox", { name: "Id" }).fill("brand");
      assert.equal(await dialog.getByLabel(/The project/).isChecked(), true);
      await dialog.getByRole("button", { name: "Create" }).click();
      await until(
        page,
        "the theme's file in the explorer",
        () => document.querySelector('.tree li[data-key="f:themes/brand.meltemi"]') !== null,
      );
      assert.equal(
        await fileText("themes/brand.meltemi"),
        ['language "0.2"', "", "theme brand {", '  extends "technical.light"', "}", ""].join("\n"),
      );
      assert.equal(JSON.parse(await fileText("project.json")).theme, "themes/brand.meltemi#brand");
      assert.match(
        (await page.locator(".status-text").textContent()) ?? "",
        /themes\/brand\.meltemi/,
      );
      // The panel of the new theme opens; a token is written in the theme's own file.
      const panel = app.getByRole("complementary", { name: "Theme" });
      await panel.waitFor();
      assert.match((await panel.textContent()) ?? "", /Written in brand\.meltemi/);
      await panel.locator("#mdg-theme-tab-style").click();
      const accent = panel.locator("#mdg-field-theme-accent");
      await accent.fill("#6A4FD0");
      await accent.press("Enter");
      await until(page, "the accent in the theme's file", () =>
        (
          window as unknown as { meltemiPlayground: { studio: { text(path: string): string } } }
        ).meltemiPlayground.studio
          .text("themes/brand.meltemi")
          .includes('accent "#6A4FD0"'),
      );
      assert.doesNotMatch(await code(page), /accent/);
      await panel.locator("#mdg-theme-tab-style").focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "mdg-theme-tab-text");
      assert.equal(await accent.isVisible(), false);
      const labelSize = panel.locator("#mdg-field-theme-labelSize");
      await labelSize.fill("18");
      await labelSize.press("Enter");
      await until(page, "the text token in the theme file", () =>
        (
          window as unknown as { meltemiPlayground: { studio: { text(path: string): string } } }
        ).meltemiPlayground.studio
          .text("themes/brand.meltemi")
          .includes("labelSize 18"),
      );
      assert.equal(
        await panel.locator("#mdg-theme-tab-text").getAttribute("aria-selected"),
        "true",
      );
      assert.equal(await labelSize.inputValue(), "18");
      await page.screenshot({ path: join(output, "theme-text-tab.png") });
      await panel.getByRole("button", { name: "Done" }).click();
      // The strip styles a box with the theme's own accent.
      const api = (await app
        .locator('.content g[data-id="api"][data-role="element"]')
        .first()
        .boundingBox())!;
      await page.mouse.click(api.x + api.width / 2, api.y + api.height / 2);
      const fill = app.getByRole("radiogroup", { name: "Fill" });
      const swatch = fill.getByRole("radio", { name: /^accent / });
      assert.equal(await swatch.getAttribute("aria-label"), "accent #6A4FD0");
      await swatch.click();
      await until(page, "the fill in the code", () =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(
          "style api { fill accent }",
        ),
      );
      await page.screenshot({ path: join(output, "theme-panel.png") });
    },
  },
  {
    name: "works by keyboard and shows the canvas first, then the code, as tabs on a narrow screen",
    viewport: { width: 375, height: 760 },
    async run({ page }) {
      assert.equal(await page.locator(".view-tabs").isVisible(), true);
      assert.equal(await page.locator(".canvas-pane").isVisible(), true);
      assert.equal(await page.locator(".code-pane").isVisible(), false);
      assert.equal(await page.locator("#tab-canvas").getAttribute("aria-selected"), "true");
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      assert.equal(wide, false, "no sideways scrolling");
      await page.locator("#tab-canvas").focus();
      await page.keyboard.press("ArrowLeft");
      assert.equal(await page.locator(".code-pane").isVisible(), true);
      assert.equal(await page.locator("#tab-code").getAttribute("aria-selected"), "true");
      await page.keyboard.press("ArrowRight");
      assert.equal(await page.locator(".canvas-pane").isVisible(), true);
      // Tab leaves the code after Escape.
      await page.locator("#tab-canvas").press("ArrowLeft");
      await page.locator(".code-input").focus();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Tab");
      assert.notEqual(await page.evaluate(() => document.activeElement?.className), "code-input");
      await page.screenshot({ path: join(output, "narrow.png") });
    },
  },
  {
    name: "canvas on a phone: a finger pans the empty canvas, a tap selects, a drag moves what is selected and two fingers pinch",
    viewport: { width: 375, height: 812 },
    touch: true,
    async run({ page }) {
      const selected = () =>
        page.evaluate(
          () =>
            (
              window as unknown as {
                meltemiPlayground: { studio: { session: { selected: readonly string[] } } };
              }
            ).meltemiPlayground.studio.session.selected,
        );
      /** The centre of an element's drawing, which a finger there touches. */
      const centre = async (id: string) => {
        const box = (await page
          .locator(`#app .content g[data-id="${id}"][data-role="element"]`)
          .first()
          .boundingBox())!;
        const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        const under = await page.evaluate(
          ({ x, y }) =>
            document
              .elementFromPoint(x, y)
              ?.closest('[data-role="element"]')
              ?.getAttribute("data-id"),
          at,
        );
        assert.equal(under, id, `${id} is under its centre`);
        return at;
      };
      const near = (actual: number, expected: number, label: string, within = 0.5) =>
        assert.ok(
          Math.abs(actual - expected) <= within,
          `${label}: ${actual}, expected ${expected}`,
        );
      // The canvas is the first tab, its drawing fitted to the phone's stage: every element in reach.
      assert.equal(await page.locator("#tab-canvas").getAttribute("aria-selected"), "true");
      await page.locator('#app .content g[data-id="api"][data-role="element"]').first().waitFor();
      const fitted = await canvasView(page);
      await page.locator(`#app .toolbar button[aria-label="${canvasEn.toolbar.fitDiagram}"]`).tap();
      assert.deepEqual(await canvasView(page), fitted, "the first view is the fitted one");
      const before = await code(page);
      // One finger on the empty canvas pans the view with it, and draws no selection band.
      const empty = await emptyCanvasPoint(page);
      const start = await canvasView(page);
      await touch(page, slide(empty, 10, -60).slice(0, -1));
      assert.equal(await page.locator("#app .overlay .band").count(), 0, "no band under a finger");
      await touch(page, [[]]);
      const panned = await canvasView(page);
      near(panned.x, start.x + 10, "pan x");
      near(panned.y, start.y - 60, "pan y");
      assert.equal(panned.zoom, start.zoom);
      assert.deepEqual(await selected(), []);
      // A tap selects; a drag from what is not selected pans and keeps the selection.
      await touch(page, [[{ id: 1, ...(await centre("api")) }], []]);
      await until(page, "api selected", () =>
        (
          window as unknown as {
            meltemiPlayground: { studio: { session: { selected: readonly string[] } } };
          }
        ).meltemiPlayground.studio.session.selected.includes("api"),
      );
      assert.deepEqual(await selected(), ["api"]);
      await touch(page, slide(await centre("client"), -10, 30));
      const again = await canvasView(page);
      near(again.x, panned.x - 10, "pan from client x");
      near(again.y, panned.y + 30, "pan from client y");
      assert.deepEqual(await selected(), ["api"]);
      assert.equal(await code(page), before, "panning and tapping write nothing");
      // A drag of the selected element moves it, as with a mouse.
      await touch(page, slide(await centre("api"), 70, 42));
      await until(
        page,
        "the move written",
        (text) => (document.querySelector(".code-input") as HTMLTextAreaElement).value !== text,
        before,
      );
      assert.match(await code(page), /place api at \(/);
      assert.deepEqual(await selected(), ["api"]);
      // A tap on the empty canvas selects nothing.
      await touch(page, [[{ id: 1, ...(await emptyCanvasPoint(page)) }], []]);
      await until(
        page,
        "nothing selected",
        () =>
          (
            window as unknown as {
              meltemiPlayground: { studio: { session: { selected: readonly string[] } } };
            }
          ).meltemiPlayground.studio.session.selected.length === 0,
      );
      // Two fingers from 60 to 120 pixels apart: twice the zoom around their midpoint.
      const middle = await emptyCanvasPoint(page, 72);
      const view = await canvasView(page);
      const apart = (half: number): Finger[] => [
        { id: 1, x: middle.x - half, y: middle.y },
        { id: 2, x: middle.x + half, y: middle.y },
      ];
      await touch(page, [apart(30), apart(40), apart(50), apart(60), []]);
      const pinched = await canvasView(page);
      near(pinched.zoom, view.zoom * 2, "zoom", 1e-4);
      near((middle.x - pinched.x) / pinched.zoom, (middle.x - view.x) / view.zoom, "midpoint x");
      near((middle.y - pinched.y) / pinched.zoom, (middle.y - view.y) / view.zoom, "midpoint y");
      assert.deepEqual(await selected(), []);
      await page.screenshot({ path: join(output, "phone-canvas.png") });
    },
  },
  {
    name: "on a phone the header and the canvas's tools are a row each, and More holds the documentation, the theme, About and the language",
    viewport: { width: 375, height: 812 },
    touch: true,
    async run({ page }) {
      for (const width of [360, 375, 412]) {
        await page.setViewportSize({ width, height: 812 });
        // The page changes its layout when the window is resized.
        await page.waitForTimeout(150);
        const rows = await page.evaluate(() => ({
          header: document.querySelector(".topbar")!.getBoundingClientRect().height,
          tools: document.querySelector("#app .toolbar")!.getBoundingClientRect().height,
          sideways: document.documentElement.scrollWidth > window.innerWidth,
        }));
        // A row of 30-pixel buttons, with its padding and border.
        assert.ok(rows.header <= 44, `the header at ${width}px is one row: ${rows.header}`);
        assert.ok(rows.tools <= 36, `the canvas's tools at ${width}px are one row: ${rows.tools}`);
        assert.equal(rows.sideways, false, `no sideways scrolling at ${width}px`);
      }
      // The tools beyond the screen are a swipe away, and a menu of the row opens in view.
      const toolbar = page.locator("#app .toolbar");
      assert.ok(await toolbar.evaluate((bar) => bar.scrollWidth > bar.clientWidth), "it scrolls");
      await toolbar.evaluate((bar) => (bar.scrollLeft = 40));
      await page.locator('#app .toolbar [data-split="relation"] > button.split-arrow').tap();
      const tools = page.locator("#app .menu");
      await tools.waitFor();
      const shown = (await tools.boundingBox())!;
      assert.ok(shown.x >= 0 && shown.x + shown.width <= 412, "the relation menu is in view");
      await page.keyboard.press("Escape");
      // The documentation, the theme, About and the language are in More, which is only on a
      // narrow screen.
      const more = page.getByRole("button", { name: en.header.more, exact: true });
      const themeButton = page.locator(`.topbar button[aria-label="${en.header.themeToDark}"]`);
      assert.equal(await themeButton.isVisible(), false);
      assert.equal(await page.getByRole("button", { name: en.header.about }).isVisible(), false);
      assert.equal(await page.getByRole("button", { name: en.docs.name }).isVisible(), false);
      await more.tap();
      const menu = page.locator("#menu-more");
      assert.deepEqual(await menu.locator(".pg-menu-label").allTextContents(), [
        en.header.themeToDark,
        en.header.about,
        en.docs.guides.overview.label,
        en.docs.guides.gettingStarted.label,
        en.docs.guides.editor.label,
        en.docs.guides.agents.label,
        en.docs.guides.cli.label,
        en.docs.setup.label,
        en.language.auto,
        "English",
        "Español",
      ]);
      const box = (await menu.boundingBox())!;
      assert.ok(box.x >= 0 && box.x + box.width <= 412, "More's menu is in view");
      assert.ok(box.y + box.height <= 812, "More's menu is inside the screen");
      await menu.evaluate((m) => Promise.all(m.getAnimations().map((a) => a.finished)));
      await page.screenshot({ path: join(output, "phone-more.png") });
      await menu.getByRole("menuitem", { name: en.header.themeToDark }).tap();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
      await more.tap();
      assert.equal(
        await menu.locator(".pg-menu-label").first().textContent(),
        en.header.themeToLight,
      );
      await page.keyboard.press("Escape");
      await page.screenshot({ path: join(output, "phone-header.png") });
      // A wide screen has the buttons themselves, and no More.
      await page.setViewportSize({ width: 1024, height: 812 });
      await page.waitForTimeout(150);
      assert.equal(await more.isVisible(), false);
      assert.equal(
        await page.locator(`.topbar button[aria-label="${en.header.themeToLight}"]`).isVisible(),
        true,
      );
    },
  },
  {
    name: "keeps working when the browser keeps nothing, and says so",
    init: () => {
      Storage.prototype.setItem = () => {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      };
    },
    async run({ page }) {
      await caretAfter(page, "direction LR");
      await page.keyboard.type(" // not kept");
      await analysed(page);
      await until(page, "the warning", () =>
        /no room to keep this project/.test(
          document.querySelector(".status-text")?.textContent ?? "",
        ),
      );
      assert.match(await code(page), /not kept/);
      // The code pane folds and unfolds without anything kept.
      await page.keyboard.press("Control+j");
      await until(
        page,
        "the rail",
        () => document.querySelector("#code-pane")?.getAttribute("data-collapsed") === "true",
      );
      await page.keyboard.press("Control+j");
      await until(
        page,
        "the code open",
        () => document.querySelector("#code-pane")?.getAttribute("data-collapsed") === "false",
      );
    },
  },
  {
    name: "disables a video format the browser cannot encode, and cancels a recording",
    init: () => {
      delete (window as { VideoEncoder?: unknown }).VideoEncoder;
    },
    async run({ page }) {
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      const dialog = page.locator("dialog[open]");
      await dialog.locator(`.format-groups input[value="webm"]`).check();
      await until(page, "the reason", () =>
        /no video encoder.*meltemi-diagrams export --format webm/.test(
          document.querySelector("dialog[open]")?.textContent ?? "",
        ),
      );
      assert.equal(await dialog.locator(".dialog-actions .primary").isDisabled(), true);
      // GIF needs no encoder of the browser; a long one is cancelled while it records.
      await dialog.locator(`.format-groups input[value="gif"]`).check();
      await until(page, "Export enabled", () => {
        const button = document.querySelector(
          "dialog[open] .dialog-actions .primary",
        ) as HTMLButtonElement | null;
        return button !== null && button.getAttribute("aria-disabled") === "false";
      });
      await dialog.getByLabel("Duration", { exact: true }).fill("60s");
      await dialog.locator(".dialog-actions .primary").click();
      await until(page, "frames recorded", () =>
        /Frame \d+ of 900/.test(
          document.querySelector("dialog[open] .progress-row")?.textContent ?? "",
        ),
      );
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await until(page, "cancelled", () =>
        /cancelled/.test(document.querySelector(".status-text")?.textContent ?? ""),
      );
    },
  },
  {
    name: "switches to dark and remembers it, and lists the notices",
    async run({ page }) {
      await page.getByRole("button", { name: "Switch to the dark theme", exact: true }).click();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
      await page.reload();
      await ready(page);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
      await page.screenshot({ path: join(output, "dark.png") });
      // The page names itself Meltemi Diagrams, with the tag Web (decision 0069).
      assert.equal(await page.title(), "Meltemi Diagrams");
      assert.equal(await page.locator(".brand-tag").textContent(), "Web");
      await page.getByRole("button", { name: "About Meltemi Diagrams", exact: true }).click();
      const dialog = page.locator("dialog[open]");
      assert.equal(await dialog.locator("h2").textContent(), "About Meltemi Diagrams");
      assert.match(
        (await dialog.locator(".markdown p").nth(1).textContent()) ?? "",
        /^Meltemi Diagrams runs in your browser\. Without an account, nothing you write is sent anywhere.*With an account, your projects can be kept in the cloud and shared\.$/,
      );
      await dialog.locator(".notices li strong").first().waitFor();
      const notices = await dialog.locator(".notices").textContent();
      assert.match(notices ?? "", /elkjs 0\.12\.0 · EPL-2\.0/);
      assert.match(notices ?? "", /@meltemi\/ocean \d+\.\d+\.\d+ · Apache-2\.0/);
      const text = await page.evaluate(() => fetch("NOTICES.md").then((r) => r.text()));
      assert.match(text, /## elkjs[\s\S]*Eclipse Public License/);
      assert.match(text, /## inter-ui[\s\S]*SIL Open Font License|## @fontsource\/inter[\s\S]*OFL/);
      assert.match(
        text,
        /## @meltemi\/ocean \d+\.\d+\.\d+\n\nLicense: Apache-2\.0[\s\S]*Apache License/,
      );
      // The agent setup page, and the prompt an agent reads beside it.
      const agents = dialog.getByRole("link", { name: en.about.agents });
      assert.equal(await agents.getAttribute("href"), "agent-setup/");
      const prompt = await page.evaluate(() =>
        fetch("agent-setup/prompt.md").then((r) => r.text()),
      );
      assert.equal(prompt.split("\n")[0], "# Set up Meltemi Diagrams for a coding agent");
      await page.keyboard.press("Escape");
      // Continue locally ends with the skill for coding agents.
      await page.getByRole("button", { name: en.header.download }).click();
      await page.getByRole("menuitem", { name: /Continue locally/ }).click();
      const commands = page.locator("dialog[open] dl.commands");
      assert.equal(await commands.locator("dt").last().textContent(), en.continue.skill);
      assert.equal(
        await commands.locator("dd").last().textContent(),
        "meltemi-diagrams skill install",
      );
    },
  },
  {
    name: "shows the agent setup page in English and Spanish, without sideways scroll at 375 pixels",
    viewport: { width: 375, height: 800 },
    async setup({ context, origin }) {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    },
    async run({ page, url }) {
      for (const [path, heading, picture] of [
        ["agent-setup/", "Drawing with coding agents", "agent-setup-en.png"],
        ["es/agent-setup/", "Dibujar con agentes de programación", "agent-setup-es.png"],
      ] as const) {
        await page.goto(new URL(path, url).href);
        assert.equal((await page.locator("h1").textContent())?.trim(), heading);
        // This project is chosen by default: its prompt shows, the other one does not.
        const projectPanel = page.locator('.scope-panel[data-scope="project"]');
        const userPanel = page.locator('.scope-panel[data-scope="user"]');
        assert.equal(await projectPanel.isVisible(), true);
        assert.equal(await userPanel.isVisible(), false);
        const oneLiner = (await projectPanel.locator("pre.prompt code").textContent()) ?? "";
        assert.match(oneLiner, /^Set up Meltemi Diagrams in this project/);
        assert.match(oneLiner, /https:\/\/diagrams\.meltemi\.dev\/agent-setup\/prompt\.md/);
        const spanish = path.startsWith("es/");
        const copyLabel = spanish ? "Copiar prompt" : "Copy prompt";
        const copiedLabel = spanish ? "Prompt copiado" : "Prompt copied";
        const copy = page.getByRole("button", { name: copyLabel, exact: true });
        assert.equal(await copy.isVisible(), true);
        await copy.press("Enter");
        await until(
          page,
          "the prompt was copied",
          () =>
            document.querySelector("[data-copy-prompt]")?.getAttribute("data-state") === "copied",
        );
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), oneLiner);
        assert.equal(await page.getByRole("status").textContent(), copiedLabel);
        assert.equal(await page.getByRole("button", { name: copiedLabel, exact: true }).count(), 1);
        // A refusal must not keep the success state or silently claim to have copied.
        await page.evaluate(() => {
          Object.defineProperty(navigator.clipboard, "writeText", {
            configurable: true,
            // A native bound method needs no tsx naming helper inside the serialized fixture.
            value: Promise.reject.bind(Promise, new Error("clipboard denied by the test")),
          });
        });
        await copy.click();
        await until(
          page,
          "the refused copy selects the whole prompt",
          () =>
            window.getSelection()?.toString() ===
            document.querySelector("pre.prompt code")?.textContent,
        );
        assert.equal(await copy.isVisible(), true);
        assert.equal(await copy.getAttribute("data-state"), null);
        assert.match(
          (await page.getByRole("status").textContent()) ?? "",
          spanish ? /No se pudo copiar/ : /Copy failed/,
        );
        await page.evaluate(() => {
          Reflect.deleteProperty(navigator.clipboard, "writeText");
        });
        await copy.click();
        await until(
          page,
          "copying works again after a refusal",
          () =>
            document.querySelector("[data-copy-prompt]")?.getAttribute("data-state") === "copied",
        );
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), oneLiner);
        // All my projects: the choice swaps the prompt, which its own button copies.
        const everyProject = page.getByRole("radio", {
          name: spanish ? "Todos mis proyectos" : "All my projects",
        });
        const thisProject = page.getByRole("radio", {
          name: spanish ? "Este proyecto" : "This project",
        });
        assert.equal(await thisProject.isChecked(), true);
        await everyProject.click();
        assert.equal(await everyProject.isChecked(), true);
        assert.equal(await projectPanel.isVisible(), false);
        assert.equal(await userPanel.isVisible(), true);
        const userLiner = (await userPanel.locator("pre.prompt code").textContent()) ?? "";
        assert.match(userLiner, /^Set up Meltemi Diagrams for every project/);
        assert.match(userLiner, /skill install --user --agent <names>/);
        const userCopy = userPanel.getByRole("button", { name: copyLabel, exact: true });
        assert.equal(await userCopy.isVisible(), true);
        assert.equal(await page.getByRole("button", { name: copyLabel, exact: true }).count(), 1);
        await userCopy.click();
        await until(
          page,
          "the every-project prompt was copied",
          () =>
            document
              .querySelector('.scope-panel[data-scope="user"] [data-copy-prompt]')
              ?.getAttribute("data-state") === "copied",
        );
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), userLiner);
        assert.equal(await userPanel.getByRole("status").textContent(), copiedLabel);
        assert.match(
          (await userPanel.locator("pre").nth(1).textContent()) ?? "",
          /^\/plugin marketplace add askenaz-dev\/meltemi-diagrams/,
        );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
          false,
          `${path} with every project chosen scrolls sideways at 375 pixels`,
        );
        await page.screenshot({
          path: join(output, picture.replace(".png", "-user.png")),
          fullPage: true,
        });
        // The radios move with the arrow keys, as a native group does.
        await everyProject.focus();
        await page.keyboard.press("ArrowLeft");
        assert.equal(await thisProject.isChecked(), true);
        assert.equal(await projectPanel.isVisible(), true);
        assert.equal(await userPanel.isVisible(), false);
        const address = await page
          .locator('main a[href$="prompt.md"]')
          .first()
          .evaluate((a) => (a as HTMLAnchorElement).href);
        // From Node: the page's own policy lets it fetch nothing.
        const prompt = await (await page.request.get(address)).text();
        assert.equal(
          prompt.split("\n")[0],
          "# Set up Meltemi Diagrams for a coding agent",
          `${path} links the prompt`,
        );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
          false,
          `${path} scrolls sideways at 375 pixels`,
        );
        await page.screenshot({ path: join(output, picture), fullPage: true });
        // The family's sea at rest above the heading: the picture of the scheme, from the site.
        for (const scheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme: scheme });
          await until(
            page,
            `${path}'s sea in ${scheme}`,
            (want) => {
              const img = document.querySelector<HTMLImageElement>(".setup-sea img");
              return (
                img !== null &&
                img.complete &&
                img.naturalWidth > 0 &&
                img.currentSrc.endsWith(want)
              );
            },
            scheme === "dark" ? "/sea-diagrams-dark.svg" : "/sea-diagrams.svg",
          );
          assert.equal(await page.locator(".setup-sea img").getAttribute("alt"), "");
          assert.equal(
            await page.locator("script").count(),
            1,
            `${path} holds only its copy module`,
          );
          assert.ok((await page.locator("script").getAttribute("src"))?.endsWith("copy-prompt.js"));
          const buttonBox = await projectPanel.locator("[data-copy-prompt]").boundingBox();
          const promptBox = await projectPanel.locator("pre.prompt").boundingBox();
          assert.ok(buttonBox && promptBox);
          assert.ok(
            buttonBox.x >= promptBox.x &&
              buttonBox.x + buttonBox.width <= promptBox.x + promptBox.width,
          );
          assert.ok(
            buttonBox.y >= promptBox.y &&
              buttonBox.y + buttonBox.height <= promptBox.y + promptBox.height,
          );
          await page.screenshot({
            path: join(output, picture.replace(".png", `-sea-${scheme}.png`)),
          });
        }
        await page.emulateMedia({ colorScheme: "light" });
      }
    },
  },
  {
    name: "the agent setup page keeps its prompt readable without JavaScript",
    async run({ context, url }) {
      const plain = await context.browser()!.newContext({
        javaScriptEnabled: false,
        viewport: { width: 375, height: 800 },
      });
      try {
        const page = await plain.newPage();
        for (const path of ["agent-setup/", "es/agent-setup/"]) {
          await page.goto(new URL(path, url).href);
          const project = page.locator('.scope-panel[data-scope="project"] pre.prompt code');
          const user = page.locator('.scope-panel[data-scope="user"] pre.prompt code');
          assert.equal(await project.isVisible(), true);
          assert.match(
            (await project.textContent()) ?? "",
            /^Set up Meltemi Diagrams in this project/,
          );
          assert.equal(await user.isVisible(), false);
          assert.equal(await page.locator("[data-copy-prompt]").first().isVisible(), false);
          // The choice is the stylesheet's: it works with JavaScript off too.
          await page.locator('.scope input[value="user"]').check();
          assert.equal(await user.isVisible(), true);
          assert.equal(await project.isVisible(), false);
          assert.match(
            (await user.textContent()) ?? "",
            /^Set up Meltemi Diagrams for every project/,
          );
          assert.equal(await page.locator("[data-copy-prompt]").last().isVisible(), false);
        }
      } finally {
        await plain.close();
      }
    },
  },
  {
    name: "the sea: plays on the load screen behind the boot line, dissolves as the page starts and is gone",
    init: recordStart,
    setup: ({ page }) => slowStart(page, 2500),
    async run({ page, url }) {
      // The runner's load already started the page; this one is watched while it loads.
      await page.goto(url);
      await until(page, "the load screen's sea", () => {
        const sea = (window as unknown as { meltemiSea?: { boot?: SeaSeen } }).meltemiSea?.boot;
        return (sea?.frames ?? 0) > 10;
      });
      assert.equal(await page.locator("#playground.loading").count(), 1, "still loading");
      const boot = (await seaSeen(page, "boot"))!;
      assert.notEqual(boot.renderer, "none");
      assert.equal(boot.boats, 5, "the fleet of the diagrams state");
      // Behind the boot line, and drawn: the screen differs with the sea hidden.
      assert.equal(
        await page.locator(".boot-sea[aria-hidden='true'] canvas.sea-canvas").count(),
        1,
      );
      assert.ok(await drawsSomething(page, ".boot-sea .sea"), "the load screen's sea draws");
      await page.screenshot({ path: join(output, "sea-load.png") });
      await ready(page);
      await until(
        page,
        "the load screen's sea gone",
        () => document.querySelector(".boot-sea") === null,
      );
      const times = await startTimes(page);
      assert.ok(times.start !== undefined && times.gone !== undefined, JSON.stringify(times));
      assert.ok(times.sea && times.sea.frames > 0, "the sea drew while the page loaded");
      // It dissolved after the start, which never waited for it.
      assert.ok(times.leaving! >= times.start!, JSON.stringify(times));
      assert.ok(times.gone! > times.start!, JSON.stringify(times));
      const after = (await seaSeen(page, "boot"))!;
      assert.equal(after.shown, false);
      await page.waitForTimeout(300);
      assert.equal((await seaSeen(page, "boot"))!.frames, after.frames, "no frame after it left");
      assert.equal(await page.locator(".sea").count(), 0);
    },
  },
  {
    name: "the sea: never holds the start back, with or without it, or with its script late",
    init: recordStart,
    async run({ page, url }) {
      /** When the page started after its navigation, with the templates held back 1.2 s. */
      const startAt = async (sea: "with" | "without" | "late"): Promise<StartTimes> => {
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await slowStart(page, 1200);
        if (sea === "without") {
          await page.route(/\/boot-sea\.js$/, (route) =>
            route.fulfill({ status: 200, contentType: "text/javascript", body: "" }),
          );
        }
        if (sea === "late") {
          await page.route(/\/boot-sea\.js$/, async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 4000));
            await route.continue().catch(() => undefined);
          });
        }
        await page.goto(url);
        await until(
          page,
          `the page started (${sea} the sea)`,
          () => (window as unknown as { startTimes: StartTimes }).startTimes.start !== undefined,
        );
        return startTimes(page);
      };
      const best = async (sea: "with" | "without" | "late") => {
        const runs = [await startAt(sea), await startAt(sea), await startAt(sea)];
        return { start: Math.min(...runs.map((r) => r.start!)), runs };
      };
      const without = await best("without");
      const withSea = await best("with");
      const late = await best("late");
      const report = JSON.stringify({
        without: Math.round(without.start),
        with: Math.round(withSea.start),
        late: Math.round(late.start),
      });
      console.log(`    started (ms): ${report}`);
      for (const run of withSea.runs) assert.ok(run.sea && run.sea.frames > 0, report);
      // A sea that arrives after the start shows nothing, and the start never waited for it.
      for (const run of late.runs) assert.equal(run.sea, null, report);
      const allowed = without.start * 1.25 + 250;
      assert.ok(withSea.start <= allowed, `with the sea: ${report}`);
      assert.ok(late.start <= allowed, `with its script late: ${report}`);
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await page.goto(url);
      await ready(page);
    },
  },
  {
    name: "the sea: lies behind the empty canvas's message, and leaves with no frame more when a diagram opens",
    async run({ page }) {
      const requests: string[] = [];
      page.on("request", (request) => requests.push(new URL(request.url()).pathname));
      await emptyProject(page);
      const stage = page.locator("#app .stage");
      assert.equal(await stage.locator(":scope > .sea-empty").count(), 1);
      // Behind the message: the stage's first child, under everything the canvas draws.
      assert.equal(
        await stage.evaluate((element) => element.firstElementChild?.classList.contains("sea")),
        true,
      );
      assert.equal(
        (await stage.locator(".empty .empty-message").textContent())?.trim(),
        en.studio.noFiles,
      );
      const sea = (await seaSeen(page, "empty"))!;
      assert.notEqual(sea.renderer, "none");
      assert.equal(sea.boats, 5);
      assert.ok(await drawsSomething(page, ".sea-empty"), "the empty canvas's sea draws");
      // It asked for its own code and nothing else.
      const asked = requests.filter((path) => !/^\/chunks\/[\w-]+\.js$/.test(path));
      assert.deepEqual(asked, [], "the sea makes no request of its own");
      await page.screenshot({ path: join(output, "sea-empty.png") });
      // A diagram opens: the sea goes before it is drawn, and draws nothing more.
      await openTemplate(page, "flow");
      const gone = (await seaSeen(page, "empty"))!;
      assert.equal(gone.shown, false);
      assert.equal(await page.locator(".sea").count(), 0);
      assert.ok((await page.locator("#app .content svg").count()) > 0, "the diagram is drawn");
      await page.waitForTimeout(400);
      assert.equal((await seaSeen(page, "empty"))!.frames, gone.frames, "no frame after it left");
      // project.json has nothing to draw either.
      await page.evaluate(() =>
        (
          window as unknown as { meltemiPlayground: { openFile(path: string): void } }
        ).meltemiPlayground.openFile("project.json"),
      );
      await until(
        page,
        "the sea behind project.json",
        () =>
          (window as unknown as { meltemiSea: { empty?: SeaSeen } }).meltemiSea.empty?.shown ===
          true,
      );
      assert.equal(
        (await stage.locator(".empty .empty-message").textContent())?.trim(),
        en.studio.manifest,
      );
    },
  },
  {
    name: "an empty project: the canvas offers each kind of diagram, and New diagram writes, opens and keeps one",
    async run({ page }) {
      await emptyProject(page);
      const stage = page.locator("#app .stage");
      const offered = stage.locator(".empty .empty-actions [data-create]");
      assert.deepEqual(
        await offered.evaluateAll((buttons) => buttons.map((b) => b.getAttribute("data-create"))),
        ["flow", "sequence", "c4", "gantt", "whiteboard", "kanban", "free"],
      );
      await page.screenshot({ path: join(output, "empty-canvas-create.png") });
      // The canvas's own button: a new source of its kind, opened and drawn, and the sea leaves.
      await stage.locator('.empty-actions [data-create="sequence"]').click();
      await expectOpen(page, "sequence.meltemi");
      await analysed(page);
      await until(
        page,
        "the sea gone",
        () =>
          (window as unknown as { meltemiSea: { empty?: SeaSeen } }).meltemiSea.empty?.shown ===
          false,
      );
      assert.equal(await page.locator(".sea").count(), 0);
      assert.match((await page.locator(".statusbar").textContent()) ?? "", /sequence\.meltemi/);
      assert.match(
        await page.evaluate(() =>
          (
            window as unknown as { meltemiPlayground: { studio: { text(path: string): string } } }
          ).meltemiPlayground.studio.text("sequence.meltemi"),
        ),
        /diagram sequence: sequence/,
      );
      // The toolbar's New diagram with project.json open, which the canvas once sent nowhere: a
      // second source, named apart from the first.
      await page.evaluate(() =>
        (
          window as unknown as { meltemiPlayground: { openFile(path: string): void } }
        ).meltemiPlayground.openFile("project.json"),
      );
      await until(
        page,
        "project.json's offer",
        () => document.querySelector("#app .empty-actions [data-create]") !== null,
      );
      await page.locator("#app .toolbar .new-diagram").click();
      await page.locator('#app .menu [data-create="sequence"]').click();
      await expectOpen(page, "sequence-2.meltemi");
      // Both stay in the browser: they are there after a reload.
      await until(page, "the new files kept", () => {
        const kept = localStorage.getItem("meltemi-playground:project:v1") ?? "";
        return kept.includes('"sequence-2.meltemi"') && kept.includes('"sequence.meltemi"');
      });
      await page.reload();
      await ready(page);
      await expectOpen(page, "sequence-2.meltemi");
      assert.equal(await page.locator('.tree li[data-key="f:sequence.meltemi"]').count(), 1);
    },
  },
  {
    name: "Docs: the header's menu links the guides and the agent setup, each in a new tab",
    async run({ page }) {
      const button = page.getByRole("button", { name: en.docs.name, exact: true });
      assert.equal(await button.isVisible(), true);
      await button.click();
      const menu = page.locator("#menu-docs");
      await menu.evaluate((m) => Promise.all(m.getAnimations().map((a) => a.finished)));
      const links = await menu.locator("a.pg-menu-item").evaluateAll((items) =>
        items.map((a) => ({
          label: a.querySelector(".pg-menu-label")?.textContent,
          href: a.getAttribute("href"),
          target: a.getAttribute("target"),
          rel: a.getAttribute("rel"),
        })),
      );
      const tab = { target: "_blank", rel: "noopener" };
      assert.deepEqual(links, [
        {
          label: en.docs.guides.overview.label,
          href: "https://docs.meltemi.dev/diagrams/",
          ...tab,
        },
        {
          label: en.docs.guides.gettingStarted.label,
          href: "https://docs.meltemi.dev/diagrams/getting-started/",
          ...tab,
        },
        {
          label: en.docs.guides.editor.label,
          href: "https://docs.meltemi.dev/diagrams/editor/#installing",
          ...tab,
        },
        {
          label: en.docs.guides.agents.label,
          href: "https://docs.meltemi.dev/diagrams/agents/",
          ...tab,
        },
        { label: en.docs.guides.cli.label, href: "https://docs.meltemi.dev/diagrams/cli/", ...tab },
        { label: en.docs.setup.label, href: "agent-setup/", ...tab },
      ]);
      const box = (await menu.boundingBox())!;
      assert.ok(box.x + box.width <= 1440, "the menu is in view");
      await page.screenshot({ path: join(output, "docs-menu.png") });
      // The keys move among the links as among buttons, from the first, which has the focus.
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("href")),
        "https://docs.meltemi.dev/diagrams/",
      );
      await page.keyboard.press("ArrowDown");
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("href")),
        "https://docs.meltemi.dev/diagrams/getting-started/",
      );
      // A link closes the menu (the suite keeps the page from leaving its origin).
      await page.evaluate(() =>
        document.addEventListener("click", (e) => e.preventDefault(), { capture: true }),
      );
      await menu.getByRole("menuitem", { name: new RegExp(en.docs.guides.editor.label) }).click();
      assert.equal(await menu.isHidden(), true);
      // About links the documentation too.
      await page.getByRole("button", { name: en.header.about, exact: true }).click();
      assert.equal(
        await page
          .locator("dialog[open]")
          .getByRole("link", { name: en.about.docs })
          .getAttribute("href"),
        "https://docs.meltemi.dev/diagrams/",
      );
    },
  },
  {
    name: "the sea: comes to rest within 5 seconds, with no frame after",
    async run({ page }) {
      const since = Date.now();
      await emptyProject(page);
      await page.waitForTimeout(Math.max(0, 5000 - (Date.now() - since)));
      const fifth = (await seaSeen(page, "empty"))!;
      assert.equal(fifth.rested, true, "at rest by the fifth second");
      assert.equal(fifth.progress, 1, "the flow formed");
      assert.ok(fifth.links > 0, "the flow's links drawn");
      await page.waitForTimeout(1000);
      const sixth = (await seaSeen(page, "empty"))!;
      assert.equal(sixth.frames, fifth.frames, "no frame after the fifth second");
      assert.equal(sixth.requested, fifth.requested, "no animation frame asked for");
    },
  },
  {
    name: "the sea: under reduced motion, the load screen and the empty canvas draw one frame and request none",
    init: recordStart,
    setup: async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await slowStart(page, 1500);
    },
    async run({ page }) {
      const boot = (await seaSeen(page, "boot"))!;
      assert.ok(boot, "the load screen showed its sea");
      assert.equal(boot.frames, 1, "one frame on the load screen");
      assert.equal(boot.requested, 0, "no animation frame on the load screen");
      assert.equal(boot.progress, 1, "the flow already formed");
      const times = await startTimes(page);
      // No dissolve: the load screen leaves with the start.
      assert.equal(times.leaving, undefined, JSON.stringify(times));
      assert.equal(await page.locator(".boot-sea").count(), 0);
      await emptyProject(page);
      await page.waitForTimeout(1000);
      const empty = (await seaSeen(page, "empty"))!;
      assert.equal(empty.frames, 1, "one frame on the empty canvas");
      assert.equal(empty.requested, 0, "no animation frame on the empty canvas");
      assert.equal(
        await page
          .locator(".sea-empty")
          .evaluate((element) => getComputedStyle(element).animationName),
        "none",
      );
      await page.screenshot({ path: join(output, "sea-empty-reduced.png") });
    },
  },
  {
    name: "the sea: takes its colours from the page's tokens and recolours with the scheme switch",
    async run({ page }) {
      await emptyProject(page);
      await until(
        page,
        "the sea at rest",
        () => (window as unknown as { meltemiSea: { empty: SeaSeen } }).meltemiSea.empty.rested,
      );
      const colours = () =>
        page.locator(".sea-empty canvas").evaluate((canvas) => {
          const style = getComputedStyle(canvas);
          const root = getComputedStyle(document.documentElement);
          return {
            point: style.getPropertyValue("--sea-point").trim(),
            crest: style.getPropertyValue("--sea-crest").trim(),
            bg: style.getPropertyValue("--sea-bg").trim(),
            muted: root.getPropertyValue("--pg-muted").trim(),
            accent: root.getPropertyValue("--pg-accent").trim(),
            pageBg: root.getPropertyValue("--pg-bg").trim(),
          };
        });
      const light = await colours();
      assert.deepEqual(
        [light.point, light.crest, light.bg],
        [light.muted, light.accent, light.pageBg],
        "the light scheme's tokens",
      );
      const before = (await seaSeen(page, "empty"))!;
      const lightShot = await page.locator(".sea-empty").screenshot();
      await page.getByRole("button", { name: "Switch to the dark theme", exact: true }).click();
      const dark = await colours();
      assert.deepEqual(
        [dark.point, dark.crest, dark.bg],
        [dark.muted, dark.accent, dark.pageBg],
        "the dark scheme's tokens",
      );
      assert.notEqual(dark.point, light.point);
      assert.notEqual(dark.bg, light.bg);
      // At rest, recolouring draws the one frame it needs, without a reload.
      await until(
        page,
        "the sea recoloured",
        (frames) =>
          (window as unknown as { meltemiSea: { empty: SeaSeen } }).meltemiSea.empty.frames >
          frames,
        before.frames,
      );
      assert.equal((await seaSeen(page, "empty"))!.shown, true);
      const darkShot = await page.locator(".sea-empty").screenshot();
      assert.equal(lightShot.equals(darkShot), false, "the sea is drawn in the other scheme");
      await page.screenshot({ path: join(output, "sea-empty-dark.png") });
    },
  },
  {
    name: "in a Spanish browser, Continue locally lists the skill and About links the Spanish page",
    locale: "es-CL",
    async run({ page }) {
      await page.getByRole("button", { name: es.header.download }).click();
      await page.getByRole("menuitem", { name: /Continuar localmente/ }).click();
      const commands = page.locator("dialog[open] dl.commands");
      assert.equal(await commands.locator("dt").last().textContent(), es.continue.skill);
      assert.equal(
        await commands.locator("dd").last().textContent(),
        "meltemi-diagrams skill install",
      );
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Acerca de Meltemi Diagrams", exact: true }).click();
      assert.equal(
        await page.locator("dialog[open] h2").textContent(),
        "Acerca de Meltemi Diagrams",
      );
      const agents = page.locator("dialog[open]").getByRole("link", { name: es.about.agents });
      assert.equal(await agents.getAttribute("href"), "es/agent-setup/");
      assert.equal(
        await page
          .locator("dialog[open]")
          .getByRole("link", { name: es.about.docs })
          .getAttribute("href"),
        "https://docs.meltemi.dev/es/diagrams/",
      );
      await page.keyboard.press("Escape");
      // The Docs menu opens the Spanish guides, and the Spanish agent setup page.
      await page.getByRole("button", { name: es.docs.name, exact: true }).click();
      assert.deepEqual(
        await page
          .locator("#menu-docs a.pg-menu-item")
          .evaluateAll((items) => items.map((a) => a.getAttribute("href"))),
        [
          "https://docs.meltemi.dev/es/diagrams/",
          "https://docs.meltemi.dev/es/diagrams/getting-started/",
          "https://docs.meltemi.dev/es/diagrams/editor/#instalación",
          "https://docs.meltemi.dev/es/diagrams/agents/",
          "https://docs.meltemi.dev/es/diagrams/cli/",
          "es/agent-setup/",
        ],
      );
      await page.keyboard.press("Escape");
      const fold = page.getByRole("button", {
        name: "Ocultar el panel de propiedades",
        exact: true,
      });
      assert.equal(
        await fold.getAttribute("title"),
        "Ocultar el panel de propiedades (Ctrl+Alt+B)",
      );
      const format = page.getByRole("button", { name: "Dar formato al archivo", exact: true });
      assert.equal(await format.getAttribute("title"), "Dar formato al archivo (Mayús+Alt+F)");
      assert.equal(await format.getAttribute("aria-keyshortcuts"), "Shift+Alt+F");
    },
  },
  {
    name: "switches the interface to Spanish from the header, keeping the project and the open file",
    async run({ page }) {
      // A file of the person's own is open when the language changes.
      await page.locator(".explorer-bar").getByRole("button", { name: "New diagram…" }).click();
      const created = page.locator("dialog[open]");
      await created.getByLabel("Name").fill("second");
      await created.getByRole("button", { name: "Create" }).click();
      await expectOpen(page, "diagrams/second.meltemi");
      await analysed(page);
      await caretAfter(page, 'title "second"');
      await page.keyboard.type(" // kept");
      await analysed(page);
      // An image too large for the browser to keep is named before the page reloads.
      await page.evaluate(() =>
        (
          window as unknown as {
            meltemiPlayground: {
              studio: { addFiles(files: [string, Uint8Array][]): void };
            };
          }
        ).meltemiPlayground.studio.addFiles([["diagrams/large.png", new Uint8Array(600 * 1024)]]),
      );

      const topbar = page.locator(".topbar");
      const spanish = async () => {
        await topbar.getByRole("button", { name: "Language: English" }).click();
        assert.equal(
          await page
            .getByRole("menuitemradio", { name: /^Automatic/ })
            .getAttribute("aria-checked"),
          "true",
        );
        await page.getByRole("menuitemradio", { name: "Español" }).click();
        const confirm = page.locator("dialog[open]");
        assert.match((await confirm.textContent()) ?? "", /diagrams\/large\.png must be added/);
        return confirm;
      };
      await (await spanish()).getByRole("button", { name: "Cancel" }).click();
      assert.equal(await page.evaluate(() => document.documentElement.lang), "en");
      const confirm = await spanish();
      await Promise.all([
        page.waitForEvent("load"),
        confirm.getByRole("button", { name: "Change the language" }).click(),
      ]);
      await ready(page);

      assert.equal(await page.evaluate(() => document.documentElement.lang), "es");
      assert.equal(await page.title(), "Meltemi Diagrams");
      await expectOpen(page, "diagrams/second.meltemi");
      assert.match(await code(page), /title "second" \/\/ kept/);
      assert.equal(
        await page.locator(".status-text").textContent(),
        "No se guardaron las imágenes grandes: diagrams/large.png.",
      );
      for (const name of ["Abrir", "Importar", "Compartir", "Exportar", "Descargar"]) {
        assert.equal(await topbar.getByRole("button", { name, exact: true }).count(), 1, name);
      }
      assert.equal(await page.locator("#problems-title").textContent(), "Sin problemas");
      assert.match(
        (await page.locator(".privacy").textContent()) ?? "",
        /^Se ejecuta en tu navegador/,
      );
      // The explorer speaks Spanish: its switcher, its panel and the cards of New project.
      assert.equal(await page.locator(".switcher-where").textContent(), "Este navegador");
      await page.locator(".switcher-button").click();
      const panel = page.locator(".switcher-panel");
      await panel.getByRole("button", { name: "Nuevo proyecto…" }).click();
      const cards = page.locator("dialog.new-project");
      assert.equal(
        await cards.locator('[data-template="c4"] .template-contents').textContent(),
        "1 modelo · 2 vistas",
      );
      assert.equal(
        await cards.locator('[data-template="flow"] .template-description').textContent(),
        "Un diagrama de flujo para empezar",
      );
      await page.keyboard.press("Escape");

      // A new diagram is named and titled as the person typed it.
      await page.locator(".explorer-bar").getByRole("button", { name: "Nuevo diagrama…" }).click();
      const dialog = page.locator("dialog[open]");
      assert.equal(await dialog.locator("h2").textContent(), "Nuevo diagrama");
      await dialog.getByLabel("Nombre").fill("tercero");
      await dialog.getByRole("button", { name: "Crear" }).click();
      await expectOpen(page, "diagrams/tercero.meltemi");
      await analysed(page);
      assert.match(await code(page), /diagram tercero: flow \{\n {2}title "tercero"/);
      assert.match(
        (await page.locator(".status-text").textContent()) ?? "",
        /^Se creó diagrams\/tercero\.meltemi\.$/,
      );
      // The canvas and the editor run in the page and speak its language: a note from the
      // palette is written as the person would have typed it; a node is placed empty.
      await page.locator('.toolbar button[data-tool="note"]').click();
      const stage = (await page.locator(".stage").boundingBox())!;
      await page.mouse.click(stage.x + stage.width / 2, stage.y + 60);
      await until(page, "the new note, in Spanish, in the code", () =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(
          'note note1 "Nota"',
        ),
      );
      assert.equal(
        await page.locator("#app textarea.inline").getAttribute("aria-label"),
        "Etiqueta de note1",
      );
      await page.keyboard.press("Escape");
      await page.locator('.toolbar button[data-tool="node"]').click();
      await page.mouse.click(stage.x + stage.width / 2, stage.y + 160);
      await until(page, "the new empty node in the code", () =>
        (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes('node1[""]'),
      );
      assert.equal(await page.locator("#app .inline").count(), 0);

      // The switch shows the language chosen.
      await topbar.getByRole("button", { name: "Idioma: Español" }).click();
      assert.equal(
        await page.getByRole("menuitemradio", { name: "Español" }).getAttribute("aria-checked"),
        "true",
      );
      await page.keyboard.press("Escape");
      await page.screenshot({ path: join(output, "spanish.png") });
    },
  },
  {
    name: "follows a Spanish browser and exports in the dialog's language, preset from the project",
    locale: "es-CL",
    async run({ page }) {
      assert.equal(await page.evaluate(() => document.documentElement.lang), "es");
      const topbar = page.locator(".topbar");
      await topbar.getByRole("button", { name: "Idioma: Español" }).click();
      assert.equal(
        await page.getByRole("menuitemradio", { name: /^Automático/ }).getAttribute("aria-checked"),
        "true",
      );
      await page.keyboard.press("Escape");
      await page.locator(".switcher-button").click();
      await page
        .locator(".switcher-panel")
        .getByRole("button", { name: "Nuevo proyecto…" })
        .click();
      const cards = page.locator("dialog.new-project");
      await cards.locator('[data-template="c4"]').click();
      await cards.getByRole("button", { name: "Crear el proyecto" }).click();
      await until(
        page,
        "the c4 template opened",
        () => document.querySelector(".status-text")?.textContent === "Se creó Modelo C4.",
      );
      await analysed(page);

      /** Exports the container view from the dialog; the text of the file it downloads. */
      const exported = async (format: string, language?: string): Promise<string> => {
        await topbar.getByRole("button", { name: "Exportar", exact: true }).click();
        const dialog = page.locator("dialog[open]");
        await dialog.getByLabel("Qué").selectOption("diagram:containers");
        await dialog.locator(`.format-groups input[value="${format}"]`).check();
        if (language) await dialog.getByLabel("Idioma", { exact: true }).selectOption(language);
        const path = await download(page, () => dialog.locator(".dialog-actions .primary").click());
        // Success is a flag of the export, not its English words: the dialog closes.
        await until(
          page,
          "the dialog closed",
          () => document.querySelector("dialog[open]") === null,
        );
        assert.match((await page.locator(".status-text").textContent()) ?? "", /^Se descargó /);
        return readFileSync(path, "utf8");
      };

      // The project has no `locale`: the dialog starts in English, and Spanish is a choice.
      await topbar.getByRole("button", { name: "Exportar", exact: true }).click();
      let dialog = page.locator("dialog[open]");
      assert.equal(await dialog.locator("h2").textContent(), "Exportar");
      assert.equal(await dialog.getByLabel("Idioma", { exact: true }).inputValue(), "en");
      // A static server entitles nobody: no control speaks of the brand.
      // Nobody is signed in on a static server: the switch is locked, with the sign-in link.
      assert.equal(
        await dialog.getByRole("switch", { name: /^Marca de Meltemi/ }).isDisabled(),
        true,
      );
      await page.keyboard.press("Escape");
      assert.match(await exported("svg"), /\[Container:/);
      const svg = await exported("svg", "es");
      assert.match(svg, /\[Contenedor:/);
      assert.doesNotMatch(svg, /\[Container:/);
      assert.match(await exported("html", "es"), /<html lang="es"/);

      // A problem keeps the dialog open and says why, in Spanish.
      await topbar.getByRole("button", { name: "Exportar", exact: true }).click();
      dialog = page.locator("dialog[open]");
      await dialog.locator(`.format-groups input[value="png"]`).check();
      await dialog.getByLabel("Escala", { exact: true }).fill("9");
      await dialog.locator(".dialog-actions .primary").click();
      await until(
        page,
        "the problem, in Spanish",
        () =>
          document.querySelector("dialog[open] .field-problem")?.textContent ===
          "La escala admite de 1 a 8.",
      );
      // The project's catalog, in the dialog's language, from its own view.
      await dialog.getByLabel("Idioma", { exact: true }).selectOption("es");
      await dialog.getByRole("tab", { name: "Catálogo" }).click();
      const catalog = readFileSync(
        await download(page, () =>
          dialog.getByRole("button", { name: "Exportar el catálogo del proyecto" }).click(),
        ),
        "utf8",
      );
      assert.match(catalog, /<html lang="es"/);
      await page.keyboard.press("Escape");

      // `locale` in project.json presets the dialog's language.
      // Project settings opens project.json, which the explorer does not list.
      await page.locator(".switcher-button").click();
      await page
        .locator(".switcher-panel")
        .getByRole("button", { name: "Configuración del proyecto" })
        .click();
      await analysed(page);
      assert.equal(await page.locator('.tree li[data-key="f:project.json"]').count(), 0);
      await caretAfter(page, '"name": "Modelo C4",');
      await page.keyboard.type('\n"locale": "es",');
      await analysed(page);
      assert.equal(JSON.parse(await code(page)).locale, "es");
      await openFile(page, "diagrams/views.meltemi");
      await topbar.getByRole("button", { name: "Exportar", exact: true }).click();
      assert.equal(
        await page.locator("dialog[open]").getByLabel("Idioma", { exact: true }).inputValue(),
        "es",
      );
      await page.keyboard.press("Escape");
      assert.match(await exported("svg"), /\[Contenedor:/);
    },
  },
  // The account ----------------------------------------------------------------------------------
  {
    name: "served by a static server, sign-in is a link, api/session is asked once and the build's file answers",
    async run({ page, url }) {
      const header = page.locator(".topbar");
      const signIn = header.getByRole("link", { name: "Sign in" });
      assert.equal(await signIn.count(), 1);
      assert.equal(await signIn.evaluate((element) => element.tagName), "A");
      // The link goes to the identity service the page was built with, and back to this page.
      const href = (await signIn.getAttribute("href"))!;
      assert.ok(href.startsWith("https://id.meltemi.dev/login?return_to="), href);
      assert.equal(href, signInHref(page.url()));
      assert.equal(page.url(), url);
      assert.equal(await signIn.getAttribute("title"), "Sign in with your Meltemi account");
      // Signing in is a navigation: no form and no account menu in the header.
      assert.equal(await header.locator("form").count(), 0);
      assert.equal(await header.locator(".account-button").count(), 0);

      // The page asked once, and the file the build wrote answered it.
      const asked = await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .filter((entry) => new URL(entry.name).pathname.endsWith("/api/session"))
          .map((entry) => ({
            name: entry.name,
            status: (entry as PerformanceResourceTiming).responseStatus,
          })),
      );
      assert.deepEqual(asked, [{ name: new URL("api/session", url).href, status: 200 }]);
      assert.equal(readFileSync(join(dist, "api", "session"), "utf8"), '{"user":null}');
      // (This static server calls an extensionless file octet-stream: the page does not mind.)
      const served = await page.evaluate(async () => {
        const response = await fetch("api/session");
        return { status: response.status, text: await response.text() };
      });
      assert.deepEqual(served, { status: 200, text: '{"user":null}' });

      // The policy the build wrote lets the sign-out form reach the identity service, and nothing
      // else: the page's connections stay its own.
      const policy = (await page
        .locator('meta[http-equiv="Content-Security-Policy"]')
        .getAttribute("content"))!;
      assert.ok(policy.startsWith("default-src 'none'; "), policy);
      assert.ok(policy.includes("; connect-src 'self'; "), policy);
      assert.ok(policy.endsWith("; form-action 'self' https://id.meltemi.dev"), policy);

      // Everything else is as it was.
      assert.match(await code(page), /diagram overview: flow/);
      assert.equal(await page.locator("#problems-title").textContent(), "No problems");

      // Following the link keeps the person's work first (the click is watched, not followed).
      await page.evaluate(() => {
        localStorage.clear();
        document.addEventListener("click", (event) => {
          if ((event.target as Element).closest("a.sign-in")) event.preventDefault();
        });
      });
      await signIn.click();
      const kept = await page.evaluate(
        () => localStorage.getItem("meltemi-playground:project:v1") !== null,
      );
      assert.equal(kept, true, "the work is kept before the page is left");
      assert.equal(page.url(), url);
    },
  },
  unreadableSession(
    "an HTML page",
    "<!doctype html><html><head><title>Not the API</title></head><body><h1>Welcome</h1></body></html>",
    "text/html; charset=utf-8",
  ),
  unreadableSession(
    "a JSON body that is cut short",
    '{"user":{"sub":"u1","name":"An',
    "application/json",
  ),
  unreadableSession("a JSON array instead of an object", '[{"user":null}]', "application/json"),
  {
    name: "switches the interface to Spanish and the sign-in link says Iniciar sesión",
    async run({ page }) {
      const topbar = page.locator(".topbar");
      const before = await topbar.getByRole("link", { name: "Sign in" }).getAttribute("href");
      await topbar.getByRole("button", { name: "Language: English" }).click();
      await Promise.all([
        page.waitForEvent("load"),
        page.getByRole("menuitemradio", { name: "Español" }).click(),
      ]);
      await ready(page);
      assert.equal(await page.evaluate(() => document.documentElement.lang), "es");
      const signIn = topbar.getByRole("link", { name: "Iniciar sesión" });
      assert.equal(await signIn.count(), 1);
      assert.equal(await topbar.getByRole("link", { name: "Sign in" }).count(), 0);
      assert.equal(await signIn.getAttribute("title"), "Inicia sesión con tu cuenta de Meltemi");
      assert.equal(await signIn.getAttribute("href"), before, "the same link, in other words");
    },
  },
  signedIn({
    name: "signed in, shows the person, central account, Diagrams settings, sign-out and API tokens",
    // The browser notes in its console that the quota's refusal was a 413.
    allowedErrors: [/status of 413/],
    run: (t) => accountFlow(t, en, "en"),
  }),
  signedIn({
    name: "signed in, in a Spanish browser, does all of it in Spanish",
    locale: "es-CL",
    allowedErrors: [/status of 413/],
    run: (t) => accountFlow(t, es, "es"),
  }),
  signedIn({
    name: "the account panel: three ways in, its tabs by keyboard, the handle, sign-ins, devices and the ways out",
    // The browser notes in its console that the taken handle's refusal was a 409.
    allowedErrors: [/status of 409/],
    async run({ page, origin, account }) {
      const ap = en.accountPanel;
      const button = page.locator(".topbar .account-button");
      const panel = page.locator("dialog.settings[open]");
      const tab = (name: string) => panel.getByRole("tab", { name, exact: true });
      const selected = () =>
        panel.locator('[role="tab"][aria-selected="true"]').getAttribute("data-section");
      const back = (section: string) => {
        const url = new URL(page.url());
        url.hash = "";
        url.searchParams.set("account", section);
        return url.href;
      };

      // The numbers under the menu open Usage, with the other limits.
      await button.click();
      await page.locator(".account-usage-button").waitFor();
      await page.locator(".account-usage-button").click();
      await panel.waitFor();
      assert.equal(await selected(), "usage");
      await until(
        page,
        "the usage numbers",
        () =>
          document.querySelectorAll("dialog[open] .account-usage-panel .usage-row").length === 2,
      );
      assert.deepEqual(await panel.locator(".account-usage-panel .usage-text").allTextContents(), [
        en.cloud.projects.count(3, 100),
        en.cloud.usage.storage("5.2 MiB", "200 MiB"),
      ]);
      assert.deepEqual(
        await panel
          .locator(".account-limits tr")
          .evaluateAll((rows) =>
            rows.map((row) => [
              row.getAttribute("data-limit"),
              row.querySelector("td")?.textContent,
            ]),
          ),
        [
          ["files", "2,000"],
          ["documentBytes", "16 MiB"],
          ["binaryBytes", "10 MiB"],
          ["versions", "200"],
        ],
      );

      // The tabs are a tablist: the arrows, Home and End move the selection and the focus.
      await tab(ap.sections.usage).focus();
      const press = async (key: string) => {
        await page.keyboard.press(key);
        return [await selected(), (await focused(page)).label];
      };
      assert.deepEqual(await press("ArrowDown"), ["danger", ap.sections.danger]);
      assert.deepEqual(await press("ArrowDown"), ["profile", ap.sections.profile]);
      assert.deepEqual(await press("End"), ["danger", ap.sections.danger]);
      assert.deepEqual(await press("Home"), ["profile", ap.sections.profile]);
      assert.deepEqual(await press("ArrowUp"), ["danger", ap.sections.danger]);

      // Profile: the emails of the sign-ins, and the handle, checked before it is sent.
      await tab(ap.sections.profile).click();
      const profile = panel.locator("#account-section-profile");
      await until(
        page,
        "the emails",
        () =>
          document.querySelector("#account-section-profile .account-emails li")?.textContent ===
          "ana@example.com",
      );
      assert.equal(await profile.locator(".account-handle-now").textContent(), ap.handleNone);
      const handle = profile.getByLabel(ap.handleLabel, { exact: true });
      await handle.fill("Ana!");
      await profile.getByRole("button", { name: ap.handleSave }).click();
      assert.equal(
        await profile.locator(".account-handle .field-problem").textContent(),
        en.cloud.publishing.handleChars,
      );
      assert.equal(account.sent("PATCH").length, 0, "a refused handle is never sent");
      await handle.fill("taken");
      await page.keyboard.press("Enter");
      await until(
        page,
        "the taken handle to be explained",
        (text) =>
          document.querySelector("#account-section-profile .account-handle .field-problem")
            ?.textContent === text,
        en.cloud.publishing.handleTaken,
      );
      await handle.fill("ana-2");
      await page.keyboard.press("Enter");
      await until(
        page,
        "the handle to be saved",
        (text) => document.querySelector(".account-handle-now")?.textContent === text,
        ap.handleSaved("ana-2"),
      );
      assert.deepEqual(
        account.sent("PATCH").map((sent) => sent.body),
        [{ handle: "taken" }, { handle: "ana-2" }],
      );
      await settled(page);
      await page.screenshot({ path: join(output, "account-panel-profile.png") });

      // Sign-ins: the only one cannot be unlinked; linking Google leaves for the identity service
      // and comes back to this section.
      await tab(ap.sections.signins).click();
      const signins = panel.locator("#account-section-signins");
      const rows = signins.locator(".signin-list .account-row");
      assert.equal(await rows.count(), 1);
      assert.match((await rows.first().textContent()) ?? "", /GitHub/);
      assert.equal(
        await rows
          .first()
          .getByRole("button", { name: ap.unlinkLabel("GitHub") })
          .isDisabled(),
        true,
      );
      assert.equal(await signins.getByText(ap.onlySignin).count(), 1);
      const link = signins.getByRole("link", { name: ap.link("Google") });
      const linkTo = new URL((await link.getAttribute("href"))!);
      assert.equal(`${linkTo.origin}${linkTo.pathname}`, `${origin}/login`);
      assert.deepEqual(Object.fromEntries(linkTo.searchParams), {
        provider: "google",
        link: "1",
        return_to: back("signins"),
      });
      await settled(page);
      await page.screenshot({ path: join(output, "account-panel-signins.png") });

      // Devices: one other device, signed out after a question; then nothing else to sign out.
      await tab(ap.sections.devices).click();
      const devices = panel.locator("#account-section-devices");
      const deviceRows = devices.locator(".device-list .account-row");
      assert.equal(await deviceRows.count(), 2);
      assert.equal(await devices.getByText(ap.thisDevice).count(), 1);
      await devices
        .getByRole("button", { name: ap.signOutDeviceLabel("Firefox on Android") })
        .click();
      const question = page.locator("dialog[open]").last();
      assert.equal(await question.locator("h2").textContent(), ap.signOutDeviceTitle);
      await question.getByRole("button", { name: ap.signOutDeviceConfirm, exact: true }).click();
      await until(
        page,
        "the phone to go",
        () =>
          document.querySelectorAll(
            "#account-section-devices .device-list .account-row:not(.row-gone)",
          ).length === 1,
      );
      assert.deepEqual(
        account.sent("POST").map((sent) => sent.path),
        ["/api/account/identity/sessions/sid-phone/revoke"],
      );
      assert.equal(
        await devices.getByRole("button", { name: ap.signOutOthers }).isDisabled(),
        true,
      );
      assert.equal(
        await panel.locator(".account-status").textContent(),
        ap.signedOutDevice("Firefox on Android"),
      );

      // The Danger zone leaves for the identity service's page, which deletes the account.
      await tab(ap.sections.danger).click();
      const remove = panel.getByRole("link", { name: ap.deleteAccount });
      assert.equal(
        await remove.getAttribute("href"),
        `${origin}/NOTICES.md?return_to=${encodeURIComponent(back("danger"))}`,
      );
      await settled(page);
      await page.screenshot({ path: join(output, "account-panel-danger.png") });
    },
  }),
  signedIn({
    name: "central account navigation: an owner keeps the latest source before leaving for fixed production administration",
    answer: (origin) => ({
      ...(cookieAnswer(origin, { administration: { role: "owner" } }) as Record<string, unknown>),
      account:
        origin +
        "/unrelated/path?environment=staging&return_to=https%3A%2F%2Fevil.example%2F#discarded",
    }),
    async run({ page, context, origin, url }) {
      const administration: string[] = [];
      await context.route(/\/api\/admin(?:\/|\?|$)/, (route) => {
        administration.push(route.request().url());
        return route.fulfill({ status: 404, json: { code: "not-found" } });
      });
      await page.goto(
        new URL("?environment=staging&return_to=https%3A%2F%2Fevil.example%2F#discarded", url).href,
      );
      await ready(page);
      const target = origin + "/admin/diagrams/access?lang=en&environment=production";
      await context.route(target, (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<!doctype html><html lang=en><title>Central navigation fixture</title><h1>Central administration</h1></html>",
        }),
      );
      await page.locator(".topbar .account-button").click();
      const menu = page.locator("#menu-account");
      assert.equal(
        await menu
          .getByRole("menuitem", { name: en.account.meltemiAccount, exact: true })
          .getAttribute("href"),
        origin + "/account/profile?lang=en&environment=production",
      );
      await menu.getByRole("menuitem", { name: en.account.account, exact: true }).click();
      const panel = page.locator("dialog.settings[open]");
      await panel.waitFor();
      assert.deepEqual(
        await panel.getByRole("tab").allTextContents(),
        Object.values(en.accountPanel.sections),
      );
      assert.equal(await panel.getByRole("tab").count(), 7);
      assert.equal(
        await panel.locator('[data-section="administration"], .administration-section').count(),
        0,
      );
      await page.keyboard.press("Escape");
      await until(
        page,
        "the product settings dialog to finish closing",
        () => document.querySelector("dialog") === null,
      );
      const marker = "// newest edit before central administration";
      await page.locator(".topbar .account-button").click();
      const link = menu.getByRole("menuitem", { name: en.account.administration, exact: true });
      assert.equal(await link.getAttribute("href"), target);
      assert.equal(await link.getAttribute("target"), null);
      await settled(page);
      await page.screenshot({ path: join(output, "central-navigation-owner.png") });
      await page.keyboard.press("Escape");
      // Edit after the screenshot, then leave immediately through the real control. Do not clear
      // storage: that means another tab changed the project, which the keeper must respect.
      await page.locator(".code-input").fill((await code(page)) + "\n" + marker + "\n");
      await analysed(page);
      await page.locator(".topbar .account-button").click();
      assert.ok((await code(page)).includes(marker), "the edit is still present before navigation");
      const pages = context.pages().length;
      await Promise.all([page.waitForURL(target), link.click()]);
      assert.equal(context.pages().length, pages, "administration stays in this tab");
      await assertBrowserProjectKept(context, origin, marker);
      assert.deepEqual(administration, [], "Diagrams no longer calls an administration API");
    },
  }),
  signedIn({
    name: "central account navigation: an invited Spanish account follows the administration deep link without accepting in Diagrams",
    locale: "es-CL",
    answer: (origin) =>
      cookieAnswer(origin, {
        administrationInvitation: {
          id: "0123456789abcdef0123456789abcdef",
          invitedBy: { name: "Guillmar Ortiz" },
          expiresAt: "2026-11-05T12:00:00.000Z",
        },
      }),
    async run({ page, context, origin, url }) {
      const administration: string[] = [];
      await context.route(/\/api\/admin(?:\/|\?|$)/, (route) => {
        administration.push(route.request().url());
        return route.fulfill({ status: 404, json: { code: "not-found" } });
      });
      const target = origin + "/admin/diagrams/access?lang=es&environment=production";
      await context.route(target, (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<!doctype html><html lang=es><title>Central navigation fixture</title><h1>Administración central</h1></html>",
        }),
      );
      await page.locator(".topbar .account-button").click();
      const link = page
        .locator("#menu-account")
        .getByRole("menuitem", { name: es.account.administrationInvitation, exact: true });
      assert.equal(await link.getAttribute("href"), target);
      assert.equal(await link.getAttribute("target"), null);
      await settled(page);
      await page.screenshot({ path: join(output, "central-navigation-invitee-es.png") });
      await page.keyboard.press("Escape");
      const pages = context.pages().length;
      await page.goto(
        new URL("?account=administration&environment=staging&token=discarded#discarded", url).href,
      );
      await page.waitForURL(target);
      assert.equal(context.pages().length, pages);
      const destination = new URL(page.url());
      assert.deepEqual(Object.fromEntries(destination.searchParams), {
        lang: "es",
        environment: "production",
      });
      assert.equal(destination.hash, "");
      assert.deepEqual(
        administration,
        [],
        "acceptance and administrative data belong to the central console",
      );
    },
  }),
  signedIn({
    name: "central account navigation: the actual staging origin selects staging and keeps work before opening Meltemi account",
    hostedOrigin: "https://staging.diagrams.meltemi.dev",
    expectedNavigations: ["https://id.meltemi.dev/account/profile?lang=en&environment=staging"],
    answer: (origin) => ({
      ...(cookieAnswer(origin, { administration: { role: "administrator" } }) as Record<
        string,
        unknown
      >),
      account: "https://id.meltemi.dev/ignored?environment=production#discarded",
    }),
    async run({ page, context, origin, url }) {
      assert.equal(origin, "https://staging.diagrams.meltemi.dev");
      const target = "https://id.meltemi.dev/account/profile?lang=en&environment=staging";
      await context.route(target, (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<!doctype html><html lang=en><title>Central account fixture</title><h1>Meltemi account</h1></html>",
        }),
      );
      await page.goto(new URL("?environment=production#discarded", url).href);
      await ready(page);
      const marker = "// newest edit before central account from staging";
      await page.locator(".topbar .account-button").click();
      const menu = page.locator("#menu-account");
      const link = menu.getByRole("menuitem", { name: en.account.meltemiAccount, exact: true });
      assert.equal(await link.getAttribute("href"), target);
      assert.equal(await link.getAttribute("target"), null);
      assert.equal(
        await menu
          .getByRole("menuitem", { name: en.account.administration, exact: true })
          .getAttribute("href"),
        "https://id.meltemi.dev/admin/diagrams/access?lang=en&environment=staging",
      );
      await settled(page);
      await page.screenshot({ path: join(output, "central-navigation-staging.png") });
      await page.keyboard.press("Escape");
      await page.locator(".code-input").fill((await code(page)) + "\n" + marker + "\n");
      await analysed(page);
      await page.locator(".topbar .account-button").click();
      assert.ok((await code(page)).includes(marker), "the edit is still present before navigation");
      const pages = context.pages().length;
      await Promise.all([page.waitForURL(target), link.click()]);
      assert.equal(context.pages().length, pages, "the central account stays in this tab");
      await assertBrowserProjectKept(context, origin, marker);
    },
  }),
  // The donation path (`unbranded-by-donation`): the export dialog's line and Profile's Support
  // Meltemi Diagrams for a person who is not entitled, and the claim while the panel is open.
  // Sponsorship administration belongs to the central console, outside this product panel.
  signedIn({
    name: "donation: a person who may donate sees the switch locked, with the line that opens the sponsors page in a new tab",
    answer: (origin) => donorAnswer(origin),
    async run({ page }) {
      const m = en.exports;
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      const dialog = page.locator("dialog[open]");
      const line = dialog.locator("[data-donation]");
      await line.waitFor();
      const link = line.getByRole("link", { name: new RegExp(m.donate) });
      assert.equal(await link.getAttribute("href"), SPONSORS_PAGE);
      assert.equal(await link.getAttribute("target"), "_blank");
      assert.equal(await link.getAttribute("rel"), "noopener");
      assert.equal(await line.locator(".field-hint").textContent(), m.donateHint);
      // The screen reader hears where it goes, and what the hint says.
      assert.match((await link.textContent()) ?? "", /opens in a new tab/);
      const hint = await link.getAttribute("aria-describedby");
      assert.equal(await dialog.locator(`#${hint}`).textContent(), m.donateHint);
      // Under the switch, which is locked: the export keeps the strip.
      assert.match(
        (await line.evaluate((element) => element.previousElementSibling?.textContent)) ?? "",
        new RegExp(m.branding),
      );
      const toggle = dialog.getByRole("switch", { name: /^Meltemi branding/ });
      assert.equal(await toggle.isDisabled(), true);
      assert.equal(await toggle.isChecked(), true);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await settled(page);
        await dialog.screenshot({ path: join(output, `export-donation-${scheme}.png`) });
      }
      await page.emulateMedia({ colorScheme: "light" });
      await page.keyboard.press("Escape");
      // The export carries the strip.
      const svg = readFileSync(await exportWith(page, { format: "svg" }), "utf8");
      assert.match(svg, /data-role="frame"/);
    },
  }),
  ...(
    [
      ["a javascript: address", { url: "javascript:alert(1)" }],
      ["an http: address", { url: "http://github.com/sponsors/askenaz" }],
      ["a bare string", "https://github.com/sponsors/askenaz"],
    ] as const
  ).map(([label, support]) =>
    signedIn({
      name: `donation: ${label} as the support shows no line and no link`,
      answer: (origin) => ({ ...donorAnswer(origin), support }),
      async run({ page }) {
        await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
        const dialog = page.locator("dialog[open]");
        await dialog.getByLabel(en.exports.theme, { exact: true }).waitFor();
        assert.equal(await dialog.locator("[data-donation], a[target=_blank]").count(), 0);
        // The switch stays locked, with who grants it instead.
        assert.match(await dialog.innerText(), new RegExp(en.exports.brandingAdministrator));
        await page.keyboard.press("Escape");
        await page.locator(".topbar .account-button").click();
        await page
          .locator("#menu-account")
          .getByRole("menuitem", { name: en.account.account })
          .click();
        const panel = page.locator("dialog.settings[open]");
        await panel.getByText(en.accountPanel.accountIdTitle).waitFor();
        assert.equal(await panel.locator("[data-support]").count(), 0);
        assert.equal(await panel.getByText(en.accountPanel.supportTitle).count(), 0);
      },
    }),
  ),
  signedIn({
    name: "donation: an entitled person has the switch and no line; anybody not signed in sees it locked with the sign-in link",
    answer: (origin) => donorAnswer(origin, { unbranded: true, unbrandedBy: "administrator" }),
    async run({ page, context, origin }) {
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      let dialog = page.locator("dialog[open]");
      const toggle = dialog.getByRole("switch", { name: /^Meltemi branding/ });
      await toggle.waitFor();
      assert.equal(await toggle.isEnabled(), true);
      assert.equal(await dialog.locator("[data-donation]").count(), 0);
      // The preview follows the switch: without the strip, 44 px less in height.
      await dialog.locator(".export-preview[data-preview=picture]").waitFor();
      const sizeNow = async () =>
        ((await dialog.locator(".export-size").textContent()) ?? "").match(/\d+/g)!.map(Number);
      const framedSize = await sizeNow();
      const before = await dialog.locator(".export-picture").getAttribute("src");
      // The switch is turned by its label, as a person does.
      await dialog.locator(".export-branding-switch").click();
      assert.equal(await toggle.isChecked(), false);
      await page.waitForFunction(
        (old) =>
          document.querySelector("dialog[open] .export-picture")?.getAttribute("src") !== old,
        before,
      );
      // The picture is the export's SVG without the strip: 44 px less in height. (The page's
      // policy refuses fetching its blob: address, so the image says its own size.)
      const natural = await dialog
        .locator(".export-picture")
        .evaluate(async (image: HTMLImageElement) => {
          await image.decode();
          return [image.naturalWidth, image.naturalHeight];
        });
      assert.deepEqual(natural, [framedSize[0], framedSize[1]! - 44]);
      const [plainWidth, plainHeight] = await sizeNow();
      assert.deepEqual([plainWidth, plainHeight], [framedSize[0], framedSize[1]! - 44]);
      await page.keyboard.press("Escape");
      // Nobody signed in, with a support beside: the anonymous shape offers nothing.
      await context.unroute("**/api/session");
      await context.route("**/api/session", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            user: null,
            signIn: signInHref(page.url()),
            support: { url: SPONSORS_PAGE },
          }),
        }),
      );
      await page.goto(origin);
      await ready(page);
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      dialog = page.locator("dialog[open]");
      await dialog.getByLabel(en.exports.theme, { exact: true }).waitFor();
      assert.equal(await dialog.locator("[data-donation]").count(), 0);
      assert.equal(
        await dialog.getByRole("switch", { name: /^Meltemi branding/ }).isDisabled(),
        true,
      );
      assert.equal(
        await dialog.getByRole("link", { name: en.exports.brandingSignIn }).getAttribute("href"),
        signInHref(page.url()),
      );
    },
  }),
  signedIn({
    name: "donation: Profile tells a person signed in with Google only how a donation is recognised, and opens Sign-ins",
    answer: (origin) => donorAnswer(origin),
    async run({ page, account }) {
      const ap = en.accountPanel;
      account.view = {
        ...account.view,
        identities: [
          {
            provider: "google",
            email: "ana@gmail.com",
            emailVerified: true,
            handle: "",
            linkedAt: "2026-10-01T10:00:00.000Z",
          },
        ],
      };
      await page.locator(".topbar .account-button").click();
      await page
        .locator("#menu-account")
        .getByRole("menuitem", { name: en.account.account })
        .click();
      const panel = page.locator("dialog.settings[open]");
      const support = panel.locator("[data-support]");
      await support.waitFor();
      assert.equal(
        await panel.locator("#account-section-profile h4", { hasText: ap.supportTitle }).count(),
        1,
      );
      assert.equal(await panel.getByText(ap.unbrandedTitle).count(), 0);
      assert.match((await support.textContent()) ?? "", new RegExp(ap.supportBody.slice(0, 40)));
      const link = support.getByRole("link", { name: new RegExp(ap.supportLink) });
      assert.equal(await link.getAttribute("href"), SPONSORS_PAGE);
      assert.equal(await link.getAttribute("target"), "_blank");
      assert.equal(await link.getAttribute("rel"), "noopener");
      // Between the account id and Sign out.
      const order = await panel.locator("#account-section-profile h4").allTextContents();
      assert.deepEqual(order.slice(order.indexOf(ap.accountIdTitle)), [
        ap.accountIdTitle,
        ap.supportTitle,
        ap.signOutTitle,
      ]);
      await support.getByText(ap.supportLinkGithub).waitFor();
      await settled(page);
      await panel.screenshot({ path: join(output, "account-support-google.png") });
      await support.getByRole("button", { name: ap.supportOpenSignins }).click();
      assert.equal(
        await panel.locator('[role="tab"][aria-selected="true"]').getAttribute("data-section"),
        "signins",
      );
      // With GitHub linked there is no hint: the donation is recognised by itself.
      account.view = ANAS_IDENTITY();
      await page.keyboard.press("Escape");
      await page.locator("dialog.settings").waitFor({ state: "hidden" });
      await page.locator(".topbar .account-button").click();
      await page
        .locator("#menu-account")
        .getByRole("menuitem", { name: en.account.account })
        .click();
      await panel.locator(".signin-list .account-row").first().waitFor({ state: "attached" });
      await panel.locator("[data-support]").waitFor();
      assert.equal(await panel.getByText(ap.supportLinkGithub).count(), 0);
    },
  }),
  signedIn({
    name: "donation: a claim while the panel opens shows the thanks without a reload, and the export dialog then has the box",
    answer: (origin) => donorAnswer(origin),
    async run({ page, context, origin, account }) {
      const ap = en.accountPanel;
      await page.evaluate(() => {
        (window as unknown as { notReloaded: boolean }).notReloaded = true;
      });
      // The Worker claims the donation as the sign-ins are read, and the session says so after.
      account.view = { ...ANAS_IDENTITY(), claimed: true };
      let sessions = 0;
      await context.unroute("**/api/session");
      await context.route("**/api/session", (route) => {
        sessions++;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(
            donorAnswer(origin, { unbranded: true, unbrandedBy: "github-sponsors" }),
          ),
        });
      });
      await page.locator(".topbar .account-button").click();
      await page
        .locator("#menu-account")
        .getByRole("menuitem", { name: en.account.account })
        .click();
      const panel = page.locator("dialog.settings[open]");
      await panel.getByText(ap.unbrandedThanks).waitFor();
      assert.equal(sessions, 1, "the session answer was read once more");
      assert.equal(await panel.locator("[data-support]").count(), 0);
      assert.equal(
        await panel.locator("#account-section-profile h4", { hasText: ap.unbrandedTitle }).count(),
        1,
      );
      await panel.getByText(ap.unbrandedOn).waitFor();
      // The status line says it too.
      await page.locator(".status-text", { hasText: ap.unbrandedThanks }).waitFor();
      assert.equal(
        await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded),
        true,
      );
      await settled(page);
      await panel.screenshot({ path: join(output, "account-donation-thanks.png") });
      await page.keyboard.press("Escape");
      await page.locator("dialog.settings").waitFor({ state: "hidden" });
      await page.locator(".topbar").getByRole("button", { name: "Export" }).click();
      const dialog = page.locator("dialog[open]");
      const toggle = dialog.getByRole("switch", { name: /^Meltemi branding/ });
      await toggle.waitFor();
      assert.equal(await toggle.isEnabled(), true);
      assert.equal(await dialog.locator("[data-donation]").count(), 0);
    },
  }),
  signedIn({
    name: "donation: in Spanish, the dialog's line and Profile's Apoya a Meltemi Diagrams",
    locale: "es-CL",
    answer: (origin) => donorAnswer(origin),
    async run({ page }) {
      await page.locator(".topbar").getByRole("button", { name: es.header.export }).click();
      const dialog = page.locator("dialog[open]");
      const line = dialog.locator("[data-donation]");
      await line.waitFor();
      assert.match((await line.textContent()) ?? "", new RegExp(es.exports.donate));
      assert.match((await line.textContent()) ?? "", /se abre en una pestaña nueva/);
      assert.equal(await line.locator(".field-hint").textContent(), es.exports.donateHint);
      await page.keyboard.press("Escape");
      await page.locator(".topbar .account-button").click();
      await page
        .locator("#menu-account")
        .getByRole("menuitem", { name: es.account.account })
        .click();
      const panel = page.locator("dialog.settings[open]");
      await panel.locator("[data-support]").waitFor();
      await panel.getByText(es.accountPanel.supportTitle).waitFor();
      await panel.getByRole("link", { name: new RegExp(es.accountPanel.supportLink) }).waitFor();
    },
  }),
  signedIn({
    name: "central account navigation: an ordinary account deep link opens product Profile without administration",
    async run({ page, context, origin, url }) {
      const administration: string[] = [];
      await context.route(/\/api\/admin(?:\/|\?|$)/, (route) => {
        administration.push(route.request().url());
        return route.fulfill({ status: 404, json: { code: "not-found" } });
      });
      await page.goto(new URL("?account=administration&environment=staging", url).href);
      await ready(page);
      const panel = page.locator("dialog.settings[open]");
      await panel.waitFor();
      assert.equal(
        await panel.locator('[role="tab"][aria-selected="true"]').getAttribute("data-section"),
        "profile",
      );
      assert.deepEqual(
        await panel.getByRole("tab").allTextContents(),
        Object.values(en.accountPanel.sections),
      );
      assert.equal(await panel.getByRole("tab").count(), 7);
      assert.equal(
        await panel.locator('[data-section="administration"], .administration-section').count(),
        0,
      );
      assert.equal(new URL(page.url()).searchParams.has("account"), false);
      assert.equal(new URL(page.url()).origin, origin);
      await page.keyboard.press("Escape");
      await page.locator(".topbar .account-button").click();
      const menu = page.locator("#menu-account");
      assert.equal(
        await menu.getByRole("menuitem", { name: en.account.meltemiAccount, exact: true }).count(),
        1,
      );
      assert.equal(
        await menu.getByRole("menuitem", { name: en.account.account, exact: true }).count(),
        1,
      );
      assert.equal(
        await menu.getByRole("menuitem", { name: en.account.administration, exact: true }).count(),
        0,
      );
      assert.equal(
        await menu
          .getByRole("menuitem", { name: en.account.administrationInvitation, exact: true })
          .count(),
        0,
      );
      assert.deepEqual(administration, []);
    },
  }),
  signedIn({
    name: "the account panel says when the identity service cannot be reached, and tries again",
    allowedErrors: [/status of 502/],
    async run({ page, account }) {
      const ap = en.accountPanel;
      account.failure = { status: 502, code: "identity.unavailable" };
      await page.locator(".topbar .account-button").click();
      await page
        .locator("#menu-account")
        .getByRole("menuitem", { name: en.account.account })
        .click();
      const panel = page.locator("dialog.settings[open]");
      await panel.getByRole("tab", { name: ap.sections.signins }).click();
      const signins = panel.locator("#account-section-signins");
      await signins.getByText(ap.unavailable).waitFor();
      assert.equal(await signins.getByRole("link", { name: ap.openPage }).count(), 1);
      // The rest of the account works without the identity service.
      await panel.getByRole("tab", { name: ap.sections.tokens }).click();
      await panel.locator(".token-row").first().waitFor();
      await panel.getByRole("tab", { name: ap.sections.signins }).click();
      account.failure = undefined;
      await signins.getByRole("button", { name: ap.tryAgain }).click();
      await signins.locator(".signin-list .account-row").first().waitFor();
      assert.equal(await signins.getByText(ap.unavailable).count(), 0);
    },
  }),
  signedIn({
    name: "?account=tokens opens the account panel at API tokens once the page is ready, and leaves the address",
    async run({ page, url }) {
      await page.goto(new URL("?account=tokens", url).href);
      await ready(page);
      const panel = page.locator("dialog.settings[open]");
      await panel.waitFor();
      assert.equal(
        await panel.locator('[role="tab"][aria-selected="true"]').getAttribute("data-section"),
        "tokens",
      );
      assert.equal(new URL(page.url()).searchParams.has("account"), false);
    },
  }),
  signedIn({
    name: "Connected apps: Codex with its host and its scopes in words, revoked after a question that names it, then how to connect an agent",
    async run({ page, url, origin, apps }) {
      const ap = en.accountPanel;
      const w = ap.apps;
      await page.goto(new URL("?account=apps", url).href);
      await ready(page);
      const panel = page.locator("dialog.settings[open]");
      await panel.waitFor();
      assert.equal(
        await panel.locator('[role="tab"][aria-selected="true"]').getAttribute("data-section"),
        "apps",
      );
      assert.equal(
        await panel.getByRole("tab", { name: ap.sections.apps, exact: true }).count(),
        1,
      );
      const section = panel.locator("#account-section-apps");
      const rows = section.locator(".apps-list > [data-app]");
      await rows.first().waitFor();
      assert.equal(await rows.count(), 1);
      const codex = rows.first();
      assert.equal(await codex.locator("strong").first().textContent(), "Codex");
      assert.equal(
        await codex.locator(".account-row-title .account-badge").first().textContent(),
        w.thisComputer,
      );
      assert.deepEqual(await codex.locator(".apps-scopes .account-badge").allTextContents(), [
        "Read and write your projects",
        "Share your projects",
        "Run live sessions",
        "Publish catalogs",
        "Stay connected",
      ]);
      const meta = (await codex.locator(".account-row-meta").textContent()) ?? "";
      assert.match(meta, /^Approved .+ · last used .+$/);
      assert.equal(await section.locator(".apps-empty").isVisible(), false);
      await settled(page);
      await panel.screenshot({ path: join(output, "account-apps.png") });

      // Revoke asks first, naming the app; Cancel revokes nothing.
      const revoke = codex.getByRole("button", { name: w.revokeLabel("Codex") });
      await revoke.click();
      let question = page.locator("dialog[open]").last();
      assert.equal(await question.locator("h2").textContent(), w.revokeTitle);
      assert.equal(
        await question.locator(".dialog-body p").textContent(),
        w.revokeMessage("Codex"),
      );
      await question.getByRole("button", { name: en.dialog.cancel, exact: true }).click();
      await until(
        page,
        "the question to close",
        () => document.querySelectorAll("dialog[open]").length === 1,
      );
      assert.equal(apps.requests.filter((r) => r.method === "DELETE").length, 0);
      await revoke.click();
      question = page.locator("dialog[open]").last();
      await question.getByRole("button", { name: w.revokeConfirm, exact: true }).click();
      await until(
        page,
        "Codex to go",
        () =>
          document.querySelectorAll("#account-section-apps .apps-list > [data-app]").length === 0,
      );
      assert.deepEqual(
        apps.requests.filter((r) => r.method === "DELETE").map((r) => r.path),
        ["/api/account/apps/gCodexAAAAAAAAAA"],
      );
      await page.locator(".status-text", { hasText: w.revoked("Codex") }).waitFor();

      // Nothing connected: the address of the endpoint and the agents guide, and no list.
      const empty = section.locator(".apps-empty");
      await empty.waitFor();
      assert.match((await empty.textContent()) ?? "", new RegExp(w.empty.slice(0, 30)));
      assert.equal(await empty.locator("code.apps-endpoint").textContent(), `${origin}/mcp`);
      const guide = empty.getByRole("link", { name: w.guide });
      assert.equal(await guide.getAttribute("href"), w.guideHref);
      assert.equal(await guide.getAttribute("target"), "_blank");
      assert.equal(await guide.getAttribute("rel"), "noopener");
      assert.equal(await section.locator(".apps-list").isVisible(), false);
      await empty.getByRole("button", { name: w.copy, exact: true }).click();
      await empty.getByText(w.copied).waitFor();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${origin}/mcp`);
      await settled(page);
      await panel.screenshot({ path: join(output, "account-apps-empty.png") });
    },
  }),
  signedIn({
    name: "Connected apps in Spanish: Aplicaciones conectadas, the scopes in words and Revocar",
    locale: "es-CL",
    async run({ page, url }) {
      const ap = es.accountPanel;
      await page.goto(new URL("?account=apps", url).href);
      await ready(page);
      const panel = page.locator("dialog.settings[open]");
      await panel.waitFor();
      assert.equal(
        await panel
          .getByRole("tab", { name: "Aplicaciones conectadas", exact: true })
          .getAttribute("aria-selected"),
        "true",
      );
      const codex = panel.locator("#account-section-apps .apps-list > [data-app]").first();
      await codex.waitFor();
      assert.equal(
        await codex.getByRole("button", { name: ap.apps.revokeLabel("Codex") }).textContent(),
        "Revocar",
      );
      assert.equal(
        await codex.locator(".account-row-title .account-badge").first().textContent(),
        "una aplicación de este equipo",
      );
      assert.equal(
        await codex.locator(".apps-scopes .account-badge").first().textContent(),
        "Leer y escribir tus proyectos",
      );
      assert.match(
        (await codex.locator(".account-row-meta").textContent()) ?? "",
        /^Aprobada el .+ · usada por última vez el .+$/,
      );
    },
  }),
  signedIn({
    name: "Connected apps with nothing connected says how an agent connects, in Spanish too",
    locale: "es-CL",
    apps: [],
    async run({ page, url, origin }) {
      await page.goto(new URL("?account=apps", url).href);
      await ready(page);
      const empty = page.locator("dialog.settings[open] #account-section-apps .apps-empty");
      await empty.waitFor();
      assert.equal(await empty.locator("code.apps-endpoint").textContent(), `${origin}/mcp`);
      const guide = empty.getByRole("link", { name: es.accountPanel.apps.guide });
      assert.equal(await guide.getAttribute("href"), es.accountPanel.apps.guideHref);
      assert.equal(await page.locator("dialog.settings[open] .apps-list > [data-app]").count(), 0);
    },
  }),
  signedIn({
    name: "a session that ends under the account panel closes it and shows the page signed out, the work kept",
    allowedErrors: [/status of 401/],
    async run({ page, context, account }) {
      const kept = `${await code(page)}\n// kept while signed out\n`;
      await page.locator(".code-input").fill(kept);
      // The session ends: the identity data says so, and the Worker says nobody from now on.
      account.failure = { status: 401, code: "auth.required" };
      await context.unroute("**/api/session");
      await context.route("**/api/session", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ user: null }),
        }),
      );
      await page.locator(".topbar .account-button").click();
      await Promise.all([
        page.waitForEvent("load"),
        page.locator("#menu-account").getByRole("menuitem", { name: en.account.account }).click(),
      ]);
      await ready(page);
      assert.equal(
        await page.locator(".topbar").getByRole("link", { name: en.account.signIn }).count(),
        1,
      );
      assert.equal(await page.locator("dialog[open]").count(), 0);
      assert.equal(await code(page), kept, "the open file is as it was");
    },
  }),
  signedIn({
    name: "the account panel opens with its motion, and with none when reduced motion is asked",
    async run({ page }) {
      const open = async () => {
        await page.locator(".topbar .account-button").click();
        await page
          .locator("#menu-account")
          .getByRole("menuitem", { name: en.account.account })
          .click();
        await page.locator("dialog.settings[open]").waitFor();
        return page.locator("dialog.settings").evaluate((dialog) => {
          const style = getComputedStyle(dialog);
          return [style.animationName, style.animationDuration];
        });
      };
      assert.deepEqual(await open(), ["pg-panel-in", "0.16s"]);
      await page.keyboard.press("Escape");
      await until(page, "the panel to close", () => document.querySelector("dialog") === null);
      await page.emulateMedia({ reducedMotion: "reduce" });
      try {
        assert.equal((await open())[0], "none");
        await page.keyboard.press("Escape");
        await until(
          page,
          "the panel to close at once",
          () => document.querySelector("dialog") === null,
        );
      } finally {
        await page.emulateMedia({ reducedMotion: "no-preference" });
      }
    },
  }),
  signedIn({
    name: "the account panel is a full-screen sheet on a narrow screen, its tabs a strip above",
    viewport: { width: 375, height: 760 },
    async run({ page }) {
      await page.locator(".topbar .account-button").click();
      await page
        .locator("#menu-account")
        .getByRole("menuitem", { name: en.account.tokens })
        .click();
      const panel = page.locator("dialog.settings[open]");
      await panel.waitFor();
      // The panel arrives with its motion: the sheet is measured once it has stopped moving.
      await until(page, "the panel covering the screen", () => {
        const sheet = document.querySelector("dialog.settings[open]")!.getBoundingClientRect();
        return (
          Math.abs(sheet.x) < 0.5 &&
          Math.abs(sheet.y) < 0.5 &&
          Math.abs(sheet.width - 375) < 0.5 &&
          Math.abs(sheet.height - 760) < 0.5
        );
      });
      assert.equal(
        await panel.locator('[role="tablist"]').getAttribute("aria-orientation"),
        "horizontal",
      );
      const tab = panel.getByRole("tab", { name: en.accountPanel.sections.tokens });
      const inView = await tab.evaluate((element) => {
        const list = element.parentElement!.getBoundingClientRect();
        const own = element.getBoundingClientRect();
        return own.left >= list.left - 1 && own.right <= list.right + 1;
      });
      assert.equal(inView, true, "the chosen tab is in view");
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
        false,
      );
      await settled(page);
      await page.screenshot({ path: join(output, "account-panel-narrow.png") });
    },
  }),
  signedIn({
    name: "the account panel speaks Spanish in a Spanish browser",
    locale: "es-CL",
    async run({ page }) {
      await page.locator(".topbar .account-button").click();
      await page
        .locator("#menu-account")
        .getByRole("menuitem", { name: es.account.account })
        .click();
      const panel = page.locator("dialog.settings[open]");
      await panel.waitFor();
      assert.deepEqual(
        await panel.getByRole("tab").allTextContents(),
        Object.values(es.accountPanel.sections),
      );
      await panel.getByRole("tab", { name: es.accountPanel.sections.devices }).click();
      await panel.getByText("Firefox en Android").waitFor();
      assert.equal(await panel.getByText(es.accountPanel.thisDevice).count(), 1);
    },
  }),
  {
    name: "keeps the header, with its sign-in link, inside the screen from a phone to a wide screen",
    run: ({ page }) => headerFits(page, WIDTHS),
  },
  signedIn({
    name: "keeps the header, with a long name beside the avatar, inside the screen at every width",
    answer: (origin) => cookieAnswer(origin, { name: "Ana María de los Ángeles Fernández Ortiz" }),
    run: ({ page }) => headerFits(page, WIDTHS),
  }),
  signedIn({
    name: "signed in on a narrow screen, the header does not scroll and the menu stays in view",
    viewport: { width: 375, height: 760 },
    async run({ page }) {
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      assert.equal(wide, false, "no sideways scrolling");
      const button = page.locator(".topbar .account-button");
      const inView = async (target: typeof button) => {
        const box = (await target.boundingBox())!;
        return box.x >= 0 && box.x + box.width <= 375;
      };
      assert.equal(await inView(button), true, "the account button is in view");
      await button.click();
      assert.equal(await inView(page.locator("#menu-account")), true, "the menu is in view");
      await page.locator(".account-usage").waitFor();
      assert.equal(await inView(page.locator(".account-usage")), true, "the usage is in view");
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
        false,
        "the usage does not make the page scroll sideways",
      );
      await page.screenshot({ path: join(output, "account-narrow.png") });
    },
  }),
  signedIn({
    name: "signed in, in Spanish on a narrow screen, the menu keeps its words and its usage in view",
    locale: "es-CL",
    viewport: { width: 375, height: 760 },
    async run({ page }) {
      await page.locator(".topbar .account-button").click();
      const held = page.locator(".account-usage");
      await held.waitFor();
      assert.deepEqual(await held.locator(".usage-text").allTextContents(), [
        "3 de 100 proyectos",
        "5,2 MiB de 200 MiB usados",
      ]);
      const box = (await page.locator(".pg-menu:has(.account-usage)").boundingBox())!;
      assert.ok(box.x >= 0 && box.x + box.width <= 375, "the menu is in view");
      await page.screenshot({ path: join(output, "account-narrow-es.png") });
    },
  }),
  signedIn({
    name: "signed in, near the limits the meters turn to the warning colour, and over them stay full while the words say the numbers",
    usage: {
      status: 200,
      body: {
        projects: 96,
        storageBytes: 190 * 1024 * 1024,
        limits: { projects: 100, storageBytes: 200 * 1024 * 1024 },
      },
    },
    async run({ page, usage }) {
      const button = page.locator(".topbar .account-button");
      const held = page.locator(".account-usage");
      const state = () =>
        held.evaluate((block) => ({
          text: [...block.querySelectorAll(".usage-text")].map((text) => text.textContent),
          meters: [...block.querySelectorAll("meter")].map((meter) => [
            meter.value,
            meter.max,
            meter.classList.contains("full"),
          ]),
        }));
      await button.click();
      await held.waitFor();
      assert.deepEqual(await state(), {
        text: ["96 of 100 projects", "190 MiB of 200 MiB used"],
        meters: [
          [96, 100, true],
          [190 * 1024 * 1024, 200 * 1024 * 1024, true],
        ],
      });
      await page.screenshot({ path: join(output, "account-usage-full.png") });
      await page.keyboard.press("Escape");

      // Over the limit (versions are not refused for it): the meter stops at the end, the words go on.
      usage.answer = {
        status: 200,
        body: {
          projects: 100,
          storageBytes: 210 * 1024 * 1024,
          limits: { projects: 100, storageBytes: 200 * 1024 * 1024 },
        },
      };
      await button.click();
      await until(
        page,
        "the new numbers",
        () => document.querySelector(".usage-text")?.textContent === "100 of 100 projects",
      );
      assert.deepEqual(await state(), {
        text: ["100 of 100 projects", "210 MiB of 200 MiB used"],
        meters: [
          [100, 100, true],
          [200 * 1024 * 1024, 200 * 1024 * 1024, true],
        ],
      });
    },
  }),
  signedIn({
    name: "signed in, a failed read of the usage shows nothing and breaks nothing; the next opening reads it again",
    usage: { status: 500, body: { code: "internal", message: "Oops." } },
    // The browser notes in its console that the read was a 500.
    allowedErrors: [/status of 500/],
    async run({ page, usage }) {
      const button = page.locator(".topbar .account-button");
      const menu = page.locator("#menu-account");
      await button.click();
      await page.waitForTimeout(200);
      assert.equal(usage.requests, 1);
      assert.equal(await page.locator(".account-usage").isVisible(), false, "no numbers, no block");
      assert.deepEqual(
        await menu.getByRole("menuitem").allTextContents(),
        [en.account.meltemiAccount, en.account.account, en.account.tokens, en.account.signOut],
        "the complete account menu remains available when usage cannot be read",
      );
      await page.keyboard.press("Escape");

      // An answer that is not what the contract says is no answer either.
      usage.answer = { status: 200, body: { projects: "many" } };
      await button.click();
      await page.waitForTimeout(200);
      assert.equal(usage.requests, 2, "every opening asks again");
      assert.equal(await page.locator(".account-usage").isVisible(), false);
      await page.keyboard.press("Escape");

      // The service answers again: the numbers appear, and a later failure keeps what was read.
      usage.answer = { status: 200, body: ANAS_USAGE };
      await button.click();
      await page.locator(".account-usage").waitFor();
      assert.equal(usage.requests, 3);
      await page.keyboard.press("Escape");
      usage.answer = { status: 200, body: { projects: "many" } };
      await button.click();
      await page.waitForTimeout(200);
      assert.equal(usage.requests, 4);
      assert.equal(
        await page.locator(".account-usage .usage-text").first().textContent(),
        en.cloud.projects.count(3, 100),
        "the last numbers read stay while the menu waits for new ones",
      );
    },
  }),
  signedIn({
    name: "signed in, in the dark, shows the account menu and the account panel",
    dark: true,
    async run({ page }) {
      assert.equal(
        await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches),
        true,
      );
      await page.locator(".topbar .account-button").click();
      await page.locator(".account-usage").waitFor();
      await page.screenshot({ path: join(output, "account-menu-dark.png") });
      await page.locator("#menu-account").getByRole("menuitem", { name: "API tokens" }).click();
      const dialog = page.locator("dialog[open]");
      await dialog.locator(".token-row").first().waitFor();
      await dialog.getByLabel("Name", { exact: true }).fill("night");
      await page.keyboard.press("Enter");
      await dialog.locator(".token-value").waitFor();
      await page.screenshot({ path: join(output, "tokens-dark.png") });
      await dialog.getByRole("tab", { name: en.accountPanel.sections.profile }).click();
      await settled(page);
      await page.screenshot({ path: join(output, "account-panel-dark.png") });
    },
  }),
  signedIn({
    name: "shows a name, a token name and a picture from the server as text and never as markup",
    answer: (origin) =>
      cookieAnswer(origin, {
        name: '<img src=x onerror="window.pwned=1">Ana',
        picture: "javascript:window.pwned=2",
      }),
    held: [
      {
        id: "t1",
        name: '<img src=x onerror="window.pwned=3"><b>laptop</b>',
        created_at: "2026-10-01T10:00:00.000Z",
        last_used_at: "<script>window.pwned=4</script>",
      },
    ],
    async run({ page }) {
      const button = page.locator(".topbar .account-button");
      assert.equal(
        await button.locator(".account-name").textContent(),
        '<img src=x onerror="window.pwned=1">Ana',
      );
      assert.equal(await button.locator("img").count(), 0, "a javascript: address is no picture");
      assert.equal(await button.locator(".account-avatar.outline").count(), 1);
      await button.click();
      await page.locator("#menu-account").getByRole("menuitem", { name: "API tokens" }).click();
      const dialog = page.locator("dialog[open]");
      await dialog.locator(".token-row").first().waitFor();
      assert.equal(
        await dialog.locator(".token-name").textContent(),
        '<img src=x onerror="window.pwned=3"><b>laptop</b>',
      );
      // A time that is not a time is shown as the text it is.
      assert.match(
        (await dialog.locator(".token-meta").textContent()) ?? "",
        /<script>window\.pwned=4<\/script>/,
      );
      const made = await page.evaluate(() => ({
        pwned: (window as unknown as { pwned?: number }).pwned,
        images: document.querySelectorAll('img[src="x"]').length,
        scripts: document.querySelectorAll("body script").length,
        handlers: document.querySelectorAll("[onerror], [onload], [onclick]").length,
        bold: document.querySelectorAll(".token-name b").length,
      }));
      assert.deepEqual(made, { pwned: undefined, images: 0, scripts: 0, handlers: 0, bold: 0 });
    },
  }),
  signedIn({
    name: "signed in with no name and no picture, the button is named Account and draws an outline",
    answer: (origin) => cookieAnswer(origin, { name: "", picture: "" }),
    async run({ page }) {
      const button = page.locator(".topbar").getByRole("button", { name: "Account", exact: true });
      assert.equal(await button.count(), 1);
      assert.equal(await button.locator(".account-name").count(), 0);
      assert.equal(await button.locator("img").count(), 0);
      assert.equal(await button.locator(".account-avatar.outline").count(), 1);
      await button.click();
      const entries = await page.locator("#menu-account").getByRole("menuitem").allTextContents();
      assert.deepEqual(entries, [
        en.account.meltemiAccount,
        en.account.account,
        en.account.tokens,
        en.account.signOut,
      ]);
    },
  }),
  signedIn({
    name: "draws an outline in place of a picture that cannot be loaded",
    answer: (origin) => cookieAnswer(origin, { picture: `${origin}/no-such-picture.png` }),
    // The browser notes in its console that the picture was not found.
    allowedErrors: [/status of 404/],
    async run({ page }) {
      await until(
        page,
        "the outline in place of the picture",
        () => document.querySelector(".account-button .account-avatar.outline") !== null,
      );
      assert.equal(await page.locator(".account-button img").count(), 0);
      assert.equal(await page.locator(".account-button .account-name").textContent(), "Ana");
    },
  }),
  signedIn({
    name: "takes an answer whose addresses are not web addresses for nobody signed in",
    async run({ page, context, url }) {
      // Each answer is a person signed in but for one address the page must not use.
      const base = (origin: string) => cookieAnswer(origin) as Record<string, unknown>;
      const hostile: [string, (origin: string) => unknown][] = [
        ["a javascript: sign-out", (o) => ({ ...base(o), signOut: "javascript:window.pwned=1" })],
        [
          "a data: account page",
          (o) => ({ ...base(o), account: "data:text/html,<script>window.pwned=2</script>" }),
        ],
        [
          "a sign-out with a password",
          (o) => ({ ...base(o), signOut: "https://id:secret@id.meltemi.dev/logout" }),
        ],
        ["no sign-out at all", (o) => ({ ...base(o), signOut: undefined })],
      ];
      const origin = new URL(url).origin;
      for (const [label, answer] of hostile) {
        await context.unroute("**/api/session");
        await context.route("**/api/session", (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(answer(origin)),
          }),
        );
        await page.reload();
        await ready(page);
        const topbar = page.locator(".topbar");
        assert.equal(await topbar.getByRole("link", { name: "Sign in" }).count(), 1, label);
        assert.equal(await topbar.locator(".account-button, form").count(), 0, label);
        const found = await page.evaluate(() => ({
          pwned: (window as unknown as { pwned?: number }).pwned,
          addresses: document.querySelectorAll(
            '[href^="javascript:" i], [action^="javascript:" i], [src^="javascript:" i], [action^="data:" i], [href^="data:" i]',
          ).length,
        }));
        assert.deepEqual(found, { pwned: undefined, addresses: 0 }, label);
      }
    },
  }),
  {
    name: "opens a project by its link in view mode when its room cannot be reached: reads it once, says it may be old, draws, exports, refuses every edit and keeps nothing",
    async setup({ context }) {
      await shareByLink(context, { found: true });
    },
    async run({ page, url }) {
      const key = "meltemi-playground:project:v1";
      const before = await page.evaluate((k) => localStorage.getItem(k), key);
      assert.ok(before, "the page keeps its own project");
      const asked: string[] = [];
      page.on("request", (request) => {
        if (new URL(request.url()).pathname.startsWith("/api/")) asked.push(request.method());
      });
      await page.goto(`${url}?project=${SHARED_ID}`);
      await ready(page);
      assert.equal(new URL(page.url()).searchParams.get("project"), SHARED_ID, "the address stays");
      await until(
        page,
        "the snapshot, the room being out of reach",
        () => document.querySelector("#playground")?.getAttribute("data-viewing") === "snapshot",
      );
      assert.equal(await page.locator(".view-badge").innerText(), "View only");
      assert.equal(await page.locator(".view-copy").isVisible(), true);
      assert.equal(await page.locator(".view-save").isVisible(), false, "nobody has an account");
      assert.equal(await page.locator(".privacy").isHidden(), true);
      assert.match(
        await page.locator(".status-text").innerText(),
        /Shared purchase opened from a copy, because the project did not answer in time/,
      );
      assert.equal(await page.locator(".view-hint").isVisible(), true, "it may be old");
      assert.match(await code(page), /diagram|language/);
      // The code pane and the canvas only show.
      assert.equal(
        await page.locator(".code-input").evaluate((a: HTMLTextAreaElement) => a.readOnly),
        true,
      );
      assert.equal(
        await page.evaluate(() => document.querySelector("#app")?.closest(".view-only") !== null),
        true,
        "the canvas is read-only",
      );
      const text = await code(page);
      await page.locator(".code-input").click();
      await page.keyboard.press("Control+End");
      await page.keyboard.type("typed", { delay: 2 });
      for (const key of [
        "Enter",
        "Tab",
        "Backspace",
        "Control+z",
        "Control+y",
        "Shift+Alt+F",
        "F2",
      ]) {
        await page.keyboard.press(key);
      }
      assert.equal(await code(page), text, "nothing was typed");
      // The completion list opens, to read; choosing from it changes nothing.
      await caretAfter(page, "using commerce {\n  ");
      await page.keyboard.press("Control+Space");
      await page.locator(".code-popup:not([hidden])").waitFor({ timeout: 5000 });
      await page.keyboard.press("Enter");
      assert.equal(await code(page), text, "the suggestion was not inserted");
      assert.equal(await page.locator(".code-popup:not([hidden])").count(), 0);
      // Every method of the page that edits refuses, whoever calls it: the buttons are only the first guard.
      // (A script as text: the runner's transpiler adds helpers to functions that a page cannot see.)
      const calls = (await page.evaluate(`(async () => {
        const p = window.meltemiPlayground;
        const snapshot = () =>
          JSON.stringify([...p.files()].map(([k, v]) => [k, typeof v === "string" ? v : "bytes"]));
        const before = snapshot();
        const late = [];
        const edits = new Map([[p.studio.open, [{ start: 0, end: 0, newText: "// x\\n" }]]]);
        const methods = [
          ["applyEdits", [edits]],
          ["format", []],
          ["rename", [0, "renamed"]],
          ["openLocal", [[new File(["x"], "extra.meltemi")]]],
          ["addLocalFiles", [[new File(["x"], "extra.meltemi")], "diagrams"]],
          ["importArchive", [new File(["x"], "project.zip")]],
          ["pickImage", []],
          ["createLocal", [p.templates[0], "flow"]],
          ["restorePrevious", []],
          ["undo", []],
          ["redo", []],
        ];
        for (const [name, args] of methods) {
          // None may wait for a dialog or a file chooser: a refusal comes back at once.
          const done = await Promise.race([
            Promise.resolve(p[name].apply(p, args)).then(() => "returned"),
            new Promise((resolve) => setTimeout(() => resolve("late"), 500)),
          ]);
          if (done === "late") late.push(name);
        }
        return {
          same: snapshot() === before,
          dialogs: document.querySelectorAll("dialog[open]").length,
          late,
        };
      })()`)) as { same: boolean; dialogs: number; late: string[] };
      assert.equal(calls.same, true, "no method changed the project");
      assert.equal(calls.dialogs, 0, "no dialog opened");
      assert.deepEqual(calls.late, [], "each refused at once");
      for (const name of ["Open", "Import"]) {
        assert.equal(
          await page.getByRole("button", { name, exact: true }).first().isDisabled(),
          true,
          name,
        );
      }
      // The explorer lists the project and offers nothing that changes it.
      assert.equal(await page.locator(".explorer-bar button:not([hidden])").count(), 0);
      assert.equal(await page.locator(".tree-more:visible").count(), 0);
      assert.equal(await page.locator(".switcher-rename").isHidden(), true);
      await page.locator('.tree li[data-key="d:diagrams"] > .tree-row').click({ button: "right" });
      assert.equal(await page.locator(".pg-menu.context").count(), 0, "no menu of actions");
      const viewedPanel = await projectsPanel(page);
      assert.equal(await viewedPanel.getByRole("button", { name: "New project…" }).count(), 0);
      assert.equal(await viewedPanel.getByRole("button", { name: "Import project…" }).count(), 0);
      assert.equal(
        await viewedPanel.getByRole("button", { name: "Export project (.zip)" }).count(),
        1,
      );
      await page.keyboard.press("Escape");
      // The story plays on the canvas, as it does for the person who wrote it.
      await openFile(page, "stories/purchase.meltemi");
      await until(page, "the story offered", () => {
        const select = document.querySelector(
          '#app select[aria-label="Story"]',
        ) as HTMLSelectElement | null;
        return select !== null && !select.hidden && select.options.length > 1;
      });
      await page
        .locator("#app")
        .getByRole("combobox", { name: "Story" })
        .selectOption({ index: 1 });
      await until(
        page,
        "the story's timeline",
        () => (document.querySelector("#app .timeline") as HTMLElement | null)?.hidden === false,
      );
      // The export works as always.
      const svg = readFileSync(await exportWith(page, { format: "svg" }), "utf8");
      assert.match(svg, /^<svg|^<\?xml/);
      // Nothing was kept, no socket, nothing but reads.
      assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), before);
      assert.deepEqual([...new Set(asked)], ["GET"]);
      assert.equal(
        await page.evaluate(async () =>
          (await indexedDB.databases()).some((d) => d.name === "meltemi-cloud"),
        ),
        false,
      );
      assert.equal(
        await page.evaluate(
          () =>
            (window as unknown as { meltemiPlayground: { cloud?: unknown } }).meltemiPlayground
              .cloud,
        ),
        undefined,
      );
      await page.screenshot({ path: join(output, "view-mode.png") });
    },
  },
  {
    name: "makes a copy of a viewed project as the page's own project, which then edits and is kept",
    async setup({ context }) {
      await shareByLink(context, { found: true });
    },
    async run({ page, url }) {
      await page.goto(`${url}?project=${SHARED_ID}`);
      await ready(page);
      await page.locator(".view-copy").click();
      await until(
        page,
        "view mode to end",
        () => document.querySelector("#playground")?.getAttribute("data-viewing") === null,
      );
      assert.equal(await page.locator(".view-actions").isHidden(), true);
      assert.equal(
        new URL(page.url()).searchParams.get("project"),
        null,
        "the address stops naming it",
      );
      assert.equal(await page.locator(".privacy").isVisible(), true);
      assert.match(
        await page.locator(".status-text").innerText(),
        /Made a copy of Shared purchase/,
      );
      await page.locator(".code-input").click();
      await page.keyboard.press("Control+End");
      await page.keyboard.type("\n// mine");
      assert.ok((await code(page)).endsWith("// mine"));
      await page.waitForTimeout(700);
      const kept = JSON.parse(
        (await page.evaluate(() => localStorage.getItem("meltemi-playground:project:v1")))!,
      ) as { files: Record<string, string> };
      assert.ok(
        Object.values(kept.files).some((text) => text.endsWith("// mine")),
        "kept as usual",
      );
      assert.equal(
        Object.keys(kept.files).length,
        Object.keys(templates.find((t) => t.name === "purchase")!.files).length,
      );
    },
  },
  {
    name: "says a project that is not found was not found, offers sign-in, and opens the page's own project",
    allowedErrors: [/status of 404/],
    async setup({ context }) {
      await shareByLink(context, { found: false });
    },
    async run({ page, url }) {
      const own = await code(page);
      await page.goto(`${url}?project=${SHARED_ID}&invite=abc`);
      await ready(page);
      assert.match(
        await page.locator(".status-text").innerText(),
        /Sign in to accept the invitation/,
      );
      assert.equal(new URL(page.url()).searchParams.get("invite"), "abc", "the invitation stays");
      const signIn = decodeURIComponent(
        (await page.locator(".topbar a.sign-in").getAttribute("href"))!,
      );
      assert.ok(signIn.includes(`project=${SHARED_ID}&invite=abc`), signIn);
      await page.goto(`${url}?project=${SHARED_ID}`);
      await ready(page);
      assert.match(await page.locator(".status-text").innerText(), /project was not found/);
      assert.equal(await page.locator(".view-badge").count(), 0);
      assert.equal(await code(page), own, "the page's own project");
      assert.equal(
        await page.evaluate(
          () =>
            (window as unknown as { meltemiPlayground: { studio: { readOnly: boolean } } })
              .meltemiPlayground.studio.readOnly,
        ),
        false,
      );
    },
  },
  signedIn({
    name: "opens a #p= link as the anonymous project for a person signed in, and the switcher offers to save it to the cloud",
    async run({ page, context, url }) {
      await context.route(/\/api\/projects(\?.*)?$/, (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ projects: [] }),
        }),
      );
      const flow = templates.find((t) => t.name === "flow")!;
      const value = await encodeShare({
        open: "diagrams/linked.meltemi",
        files: {
          ...flow.files,
          "diagrams/linked.meltemi": 'diagram linked: flow {\n  title "Linked"\n}\n',
        },
      });
      await page.goto(`${url}#p=${value}`);
      await ready(page);
      assert.match(await code(page), /diagram linked: flow/);
      assert.equal(
        new URL(page.url()).hash,
        "",
        "the link's project is opened, then the address is clean",
      );
      assert.equal(new URL(page.url()).searchParams.get("project"), null);
      // The anonymous project: not a cloud project, and kept in the browser as usual.
      assert.equal(await page.locator(".cloud-status").isHidden(), true);
      assert.notEqual(await page.locator("#playground").getAttribute("data-cloud"), "open");
      assert.equal(await page.locator(".view-actions").count(), 0);
      assert.equal(await page.locator(".privacy").isVisible(), true);
      await page.locator(".switcher-button").click();
      const save = page
        .locator(".switcher-panel")
        .getByRole("button", { name: "Save this project to the cloud" });
      await save.waitFor();
      assert.equal(await save.isVisible(), true);
    },
  }),
  ...contextActionTests({ output, analysed, until }),
  ...diagramStarterTests({ output, templates, analysed, openTemplate, expectOpen }),
  ...importDialogTests({ output, analysed, expectOpen }),
  ...exportDialogTests({ output, analysed }),
  ...storyLifecycleTests({ output, until }),
  ...connectorSelectionTests({ output, analysed }),
  importedConnectorEditingTest({ output, analysed }),
  ...storyReorderTests({ output }),
  ...storyPlayerExportTests({ download }),
  ...storyWorkspaceTests({ output }),
  {
    name: "code notes: a code block takes a pasted fragment, keeps it after a reload, and Copy code gives it back",
    async setup({ context, origin }) {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    },
    async run({ page }) {
      const fragment = [
        "exports.onExecutePostLogin = async (event, api) => {",
        '  if (event.client.client_id !== "CLIENT_ID_WEB") {',
        "    return;",
        "  }",
        "",
        "  // Aplicar lógica específica de la app web.",
        "};",
      ].join("\n");
      const written =
        'note note1 "exports.onExecutePostLogin = async (event, api) => {\\n  if (event.client.client_id !== \\"CLIENT_ID_WEB\\") {\\n    return;\\n  }\\n\\n  // Aplicar lógica específica de la app web.\\n};"';
      await page
        .locator(".code-input")
        .fill(
          'language "0.2"\n\ndiagram s: free {\n  layout manual\n  box a "A"\n  placement {\n    place a at (126, 112)\n  }\n}\n',
        );
      await analysed(page);
      await page.locator('#app .content g[data-id="a"][data-role="element"]').first().waitFor();
      // Code block from the note tool's menu: a note with its format, its editor open on the word.
      await page.locator('#app .toolbar [data-split="note"] button[data-note-kinds]').click();
      await page.getByRole("menuitem", { name: "Code block" }).click();
      await until(page, "the code block written into the code", () =>
        /\n {2}note note1 "Code"\n[\s\S]*style note1 \{ textFormat code \}/.test(
          (document.querySelector(".code-input") as HTMLTextAreaElement).value,
        ),
      );
      const inline = page.locator("#app textarea.inline");
      await inline.waitFor();
      assert.equal(await inline.inputValue(), "Code");
      // A paste from an editor replaces the selected word; Ctrl+Enter keeps it.
      await page.evaluate((text) => navigator.clipboard.writeText(text), fragment);
      await page.keyboard.press("Control+V");
      assert.equal(await inline.inputValue(), fragment);
      await page.keyboard.press("Control+Enter");
      await until(
        page,
        "the fragment written as the note's label",
        (label) =>
          (document.querySelector(".code-input") as HTMLTextAreaElement).value.includes(label),
        written,
      );
      // Saved in the browser: a reload draws the same lines, indentation kept.
      await page.waitForTimeout(700);
      await page.reload();
      await ready(page);
      assert.ok((await code(page)).includes(written), "the label after a reload");
      const lines = page.locator('#app .content g[data-id="note1"][data-role="element"] text');
      await until(
        page,
        "the block drawn",
        () =>
          document.querySelectorAll('#app .content g[data-id="note1"][data-role="element"] text')
            .length === 7,
      );
      assert.equal(await lines.nth(2).textContent(), "    return;");
      assert.equal(await lines.nth(2).getAttribute("xml:space"), "preserve");
      await page
        .locator("#app .main")
        .screenshot({ path: join(output, "code-block-playground.png") });
      // Copy code puts the text back on the clipboard as it was pasted.
      await page.evaluate(() => navigator.clipboard.writeText(""));
      const body = (await lines.first().boundingBox())!;
      await page.mouse.click(body.x + body.width / 2, body.y + body.height / 2);
      await page.mouse.click(body.x + body.width / 2, body.y + body.height / 2, {
        button: "right",
      });
      await page.getByRole("menuitem", { name: "Copy code" }).click();
      // The host writes the clipboard once the session has answered.
      let copied = "";
      for (let i = 0; i < 40 && copied === ""; i++) {
        await page.waitForTimeout(50);
        copied = await page.evaluate(() => navigator.clipboard.readText());
      }
      // The page writes line feeds; Windows keeps text on its clipboard with CR LF.
      assert.equal(copied.replace(/\r\n/g, "\n"), fragment);
    },
  },
];

/** A project somebody shared by its link (its metadata and its files, for anybody), or one that is not found. */
const SHARED_ID = "sharedproject0123456";
async function shareByLink(context: BrowserContext, answer: { found: boolean }): Promise<void> {
  const purchase = templates.find((t) => t.name === "purchase")!;
  // This server has no rooms: a socket to one fails at once, as a room that cannot be reached does,
  // and a visitor reads the snapshot instead (the cloud suite follows a real room).
  await context.routeWebSocket(/\/rooms\//, (socket) => void socket.close({ code: 1011 }));
  await context.route(new RegExp(`/api/projects/${SHARED_ID}(/files)?$`), (route) => {
    if (!answer.found) {
      return route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ code: "project.not-found", message: "No such project." }),
      });
    }
    const files = route.request().url().endsWith("/files");
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        files
          ? { revision: 1, files: purchase.files, binaries: {}, collisions: [] }
          : {
              id: SHARED_ID,
              name: "Shared purchase",
              description: "",
              updated_at: "2026-10-15T10:00:00.000Z",
              thumbnail: null,
              role: "viewer",
            },
      ),
    });
  });
}

async function main(): Promise<void> {
  const { server, origin } = await serve();
  const browser: Browser = await chromium.launch({ executablePath: browserPath(), headless: true });
  let failed = 0;
  // Texts separated by `|`: the tests whose name holds any of them.
  const filters = (process.env["PLAYGROUND_TEST_FILTER"] ?? "").split("|").filter((f) => f !== "");
  const named =
    filters.length > 0
      ? tests.filter((test) => filters.some((filter) => test.name.includes(filter)))
      : tests;
  // PLAYGROUND_TEST_PART=k/n runs the k-th of n runs of consecutive tests, to split the suite.
  const part = /^(\d+)\/(\d+)$/.exec(process.env["PLAYGROUND_TEST_PART"] ?? "");
  const size = part ? Math.ceil(named.length / Number(part[2])) : named.length;
  const chosen = part ? named.slice((Number(part[1]) - 1) * size, Number(part[1]) * size) : named;
  try {
    for (const test of chosen) {
      const context = await browser.newContext({
        acceptDownloads: true,
        viewport: test.viewport ?? { width: 1440, height: 900 },
        ...(test.touch ? { hasTouch: true, isMobile: true } : {}),
        colorScheme: test.dark ? "dark" : "light",
        locale: test.locale ?? "en-US",
      });
      await context.addInitScript(() => {
        // The print dialog would wait for a person.
        window.print = () => undefined;
      });
      if (test.init) await context.addInitScript(test.init);
      const page = await context.newPage();
      // A request issued before its frame exists comes from a frame being made, never from the
      // page's main frame, and Playwright throws when asked for that frame.
      const fromMainFrame = (request: Request) => {
        try {
          return request.frame() === page.mainFrame();
        } catch {
          return false;
        }
      };
      const pageOrigin = test.hostedOrigin ?? origin;
      const url = `${pageOrigin}/index.html`;
      if (test.hostedOrigin) {
        // Exercise the actual staging origin with built local bytes: no DNS, TLS or network call.
        await context.route(`${test.hostedOrigin}/**`, async (route) => {
          const path = decodeURIComponent(new URL(route.request().url()).pathname);
          const file = normalize(join(dist, path.endsWith("/") ? `${path}index.html` : path));
          if (!file.startsWith(dist + sep) || !existsSync(file))
            return route.fulfill({ status: 404 });
          return route.fulfill({
            path: file,
            contentType: TYPES[extname(file)] ?? "application/octet-stream",
          });
        });
      }
      const outside: string[] = [];
      const errors: string[] = [];
      context.on("request", (request) => {
        const target = request.url();
        // The browser's own pages (its downloads list) are not the page's requests.
        const expectedNavigation =
          request.isNavigationRequest() &&
          fromMainFrame(request) &&
          test.expectedNavigations?.includes(target);
        if (
          /^(https?|wss?|ftp):/.test(target) &&
          !target.startsWith(`${pageOrigin}/`) &&
          !expectedNavigation
        )
          outside.push(target);
      });
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      try {
        await test.setup?.({ page, context, origin: pageOrigin });
        await page.goto(url);
        await ready(page);
        await test.run({ page, context, url });
        const unexpected = errors.filter(
          (message) => !test.allowedErrors?.some((allowed) => allowed.test(message)),
        );
        assert.deepEqual(unexpected, [], "no errors");
        assert.deepEqual(outside, [], "no request leaves the page's origin");
        console.log(`  ✓ ${test.name}`);
      } catch (error) {
        failed++;
        console.log(`  ✗ ${test.name}\n    ${(error as Error).message.split("\n").join("\n    ")}`);
        await page
          .screenshot({ path: join(output, `failed-${tests.indexOf(test)}.png`) })
          .catch(() => undefined);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(
    `\n${chosen.length - failed} passed, ${failed} failed${ffprobe ? "" : " (FFmpeg not found: videos checked without ffprobe)"}`,
  );
  if (failed > 0) process.exitCode = 1;
}

await main();
