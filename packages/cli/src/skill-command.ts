import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { argumentsError, messages } from "./messages/index.js";

/** What the skill command needs from the CLI. */
export interface SkillContext {
  readonly name: string;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly cwd: string;
  /** A path as printed: relative to the working folder. */
  readonly display: (path: string) => string;
  /** The command line's version, which the mark of a copy names. */
  readonly version: string;
  /** The person's home folder, where `--user` installs; the system's by default. */
  readonly home?: string;
  /** Renames a folder; the system's by default (a test makes it fail). */
  readonly rename?: (from: string, to: string) => void;
}

/**
 * The agents the skill installs for, with the folder under the project (or the home folder) each
 * reads skills from, as the vendors' pages name them (decision 0063): Claude Code reads
 * `.claude/skills`; Codex, Cursor, GitHub Copilot, Gemini CLI and Devin Desktop (once Windsurf)
 * read the cross-agent `.agents/skills`, which `agents` names for any other agent that reads it.
 */
export const SKILL_AGENTS = {
  claude: ".claude/skills",
  codex: ".agents/skills",
  cursor: ".agents/skills",
  copilot: ".agents/skills",
  gemini: ".agents/skills",
  windsurf: ".agents/skills",
  devin: ".agents/skills",
  agents: ".agents/skills",
} as const;
export type SkillAgent = keyof typeof SKILL_AGENTS;

/** The agents' names and `all`, as the help and the refusal list them. */
const AGENT_NAMES = [...Object.keys(SKILL_AGENTS), "all"];

/** The skill the package ships. */
export const SKILL_NAME = "meltemi-diagrams";

/** The folder of the shipped skills: `skills/` beside `src/` and `dist/`. */
const SKILL_ROOT = fileURLToPath(new URL("../skills/", import.meta.url));

/** The shipped skill's own folder. */
export const SHIPPED_SKILL = join(SKILL_ROOT, SKILL_NAME);

/** The agent setup prompt the package ships, which `skill prompt` prints and the site serves. */
const PROMPT = fileURLToPath(new URL("../agent-setup/prompt.md", import.meta.url));

/**
 * The mark `skill install` leaves in each copy: which skill, which version and the fingerprint of
 * the files it wrote, so `skill update` can tell an unchanged copy from one the person changed
 * (change runtime-portatil-y-skills-al-dia).
 */
export const SKILL_MARK = ".meltemi-skill.json";

export interface SkillMark {
  readonly skill: string;
  readonly version: string;
  readonly fingerprint: string;
}

const EXIT_OK = 0;
const EXIT_FAILED = 1;
const EXIT_USAGE = 2;

const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

/** A file's bytes with every CRLF read as LF: a checkout that converts line ends changes nothing. */
const lineFeeds = (bytes: Buffer) =>
  Buffer.from(bytes.toString("latin1").replaceAll("\r\n", "\n"), "latin1");

/**
 * A copy's fingerprint: `sha256:` and the SHA-256 of one line per file other than the mark,
 * `<SHA-256 of its bytes, CRLF read as LF>  <path relative to the copy, with />`, each ending in a
 * line feed, sorted by the path's UTF-8 bytes. An entry that is neither file nor folder adds
 * `other  <path>`.
 */
export function skillFingerprint(folder: string): string {
  const lines: { path: Buffer; line: string }[] = [];
  const visit = (dir: string, relative: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = relative ? `${relative}/${entry.name}` : entry.name;
      if (!relative && entry.name === SKILL_MARK) continue;
      if (entry.isDirectory()) visit(join(dir, entry.name), path);
      else if (entry.isFile()) {
        const digest = sha256(lineFeeds(readFileSync(join(dir, entry.name))));
        lines.push({ path: Buffer.from(path), line: `${digest}  ${path}\n` });
      } else lines.push({ path: Buffer.from(path), line: `other  ${path}\n` });
    }
  };
  visit(folder, "");
  lines.sort((a, b) => Buffer.compare(a.path, b.path));
  return `sha256:${sha256(lines.map((entry) => entry.line).join(""))}`;
}

/** A copy's mark, or undefined when it has none this command can read. */
export function readSkillMark(copy: string): SkillMark | undefined {
  try {
    const mark = JSON.parse(readFileSync(join(copy, SKILL_MARK), "utf8")) as Partial<SkillMark>;
    if (
      mark.skill === SKILL_NAME &&
      typeof mark.version === "string" &&
      typeof mark.fingerprint === "string" &&
      /^sha256:[a-f0-9]{64}$/.test(mark.fingerprint)
    ) {
      return { skill: mark.skill, version: mark.version, fingerprint: mark.fingerprint };
    }
  } catch {
    // No mark, or not JSON: the copy has none.
  }
  return undefined;
}

function writeSkillMark(copy: string, version: string, fingerprint: string): void {
  const mark: SkillMark = { skill: SKILL_NAME, version, fingerprint };
  writeFileSync(join(copy, SKILL_MARK), `${JSON.stringify(mark, null, 2)}\n`);
}

/**
 * Copies the shipped skill to `destination` as it is: its text names the installed command
 * (`mdg <command>`), so every way of installing it gives the same files (decision 0080). The mark
 * names the command line's version.
 */
function writeSkill(destination: string, version: string): void {
  mkdirSync(destination, { recursive: true });
  cpSync(SHIPPED_SKILL, destination, { recursive: true });
  writeSkillMark(destination, version, skillFingerprint(SHIPPED_SKILL));
}

/**
 * Renames a folder, trying again for about two seconds while Windows answers EPERM, EACCES or
 * EBUSY: a virus scanner often holds files that were just written.
 */
export function renameFolder(from: string, to: string): void {
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? "";
      if (attempt >= 20 || !["EPERM", "EACCES", "EBUSY"].includes(code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}

/**
 * Replaces `copy` with the shipped skill: written beside it, then swapped in, so a failure leaves
 * the copy as it was.
 */
export function replaceSkill(
  copy: string,
  version: string,
  rename: (from: string, to: string) => void = renameFolder,
): void {
  const stage = join(dirname(copy), `.${SKILL_NAME}.update-${process.pid}`);
  const previous = join(dirname(copy), `.${SKILL_NAME}.previous-${process.pid}`);
  rmSync(stage, { recursive: true, force: true });
  rmSync(previous, { recursive: true, force: true });
  try {
    writeSkill(stage, version);
    rename(copy, previous);
    try {
      rename(stage, copy);
    } catch (error) {
      rename(previous, copy);
      throw error;
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  rmSync(previous, { recursive: true, force: true });
}

/**
 * The skill folders the named agents read, each once, in the table's order; `all` names every
 * folder. The first name that is empty or unknown otherwise.
 */
export function skillFolders(
  names: readonly string[],
): { folders: string[] } | { unknown: string } {
  const wanted = new Set<string>();
  for (const name of names) {
    if (name === "all") Object.values(SKILL_AGENTS).forEach((folder) => wanted.add(folder));
    else if (Object.hasOwn(SKILL_AGENTS, name)) wanted.add(SKILL_AGENTS[name as SkillAgent]);
    else return { unknown: name };
  }
  return { folders: [...new Set(Object.values(SKILL_AGENTS))].filter((f) => wanted.has(f)) };
}

/** What `skill update` finds in a copy. */
export type SkillCopyState = "current" | "outdated" | "changed" | "newer" | "unmarked";
/** What `skill update` does, or would do with `--check`, to a copy. */
export type SkillCopyAction = "none" | "update" | "mark" | "leave";

export interface SkillCopy {
  /** The copy's absolute path. */
  readonly path: string;
  /** The agents' folder it is in, such as `.claude/skills`. */
  readonly folder: string;
  readonly state: SkillCopyState;
  /** The mark's version, or the copy's `metadata.version` without a mark, or null. */
  readonly installed: string | null;
  readonly action: SkillCopyAction;
}

/** Whether `a` is a later `x.y.z` version than `b`; false when either is not one. */
function laterVersion(a: string, b: string): boolean {
  const parse = (v: string) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split(".").map(Number) : undefined);
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!;
  return false;
}

/** The `metadata.version` a copy's `SKILL.md` says, or null. */
function metadataVersion(copy: string): string | null {
  try {
    const text = readFileSync(join(copy, "SKILL.md"), "utf8");
    return /^ {2}version: (\S+)\s*$/m.exec(text)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** What a copy is, against the shipped skill's fingerprint and the command line's version. */
export function inspectSkillCopy(
  path: string,
  folder: string,
  shipped: string,
  version: string,
): SkillCopy {
  const mark = readSkillMark(path);
  const found = skillFingerprint(path);
  if (!mark) {
    const action = found === shipped ? "mark" : "leave";
    return { path, folder, state: "unmarked", installed: metadataVersion(path), action };
  }
  const copy = { path, folder, installed: mark.version };
  if (found !== mark.fingerprint) return { ...copy, state: "changed", action: "leave" };
  if (found === shipped) return { ...copy, state: "current", action: "none" };
  if (laterVersion(mark.version, version)) return { ...copy, state: "newer", action: "leave" };
  return { ...copy, state: "outdated", action: "update" };
}

/** `meltemi-diagrams skill install`, `skill update` and `skill prompt`. */
export function skillCommand(args: readonly string[], context: SkillContext): number {
  const fail = (message: string) => {
    context.stderr(`${context.name} skill: ${message}\n`);
    return EXIT_USAGE;
  };
  let options: {
    agent?: string[];
    user: boolean;
    force: boolean;
    check: boolean;
    json: boolean;
    help: boolean;
  };
  let positionals: string[];
  try {
    const parsed = parseArgs({
      args: [...args],
      options: {
        agent: { type: "string", multiple: true },
        user: { type: "boolean", default: false },
        force: { type: "boolean", default: false },
        check: { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
      allowPositionals: true,
      strict: true,
    });
    options = parsed.values as typeof options;
    positionals = parsed.positionals;
  } catch (error) {
    return fail(argumentsError(error));
  }
  const t = messages().skill;
  if (options.help) {
    context.stdout(messages().help.skill);
    return EXIT_OK;
  }
  const [subcommand, folder, ...extra] = positionals;
  if (subcommand === "prompt") {
    const given =
      options.agent !== undefined || options.user || options.force || options.check || options.json;
    if (folder !== undefined || given) return fail(t.promptArguments);
    // Byte for byte: the text is written for the installed command and is never rewritten.
    context.stdout(readFileSync(PROMPT, "utf8"));
    return EXIT_OK;
  }
  if (subcommand !== "install" && subcommand !== "update") {
    return fail(t.subcommand(subcommand ?? ""));
  }
  if (extra.length > 0) return fail(t.tooMany);
  if (options.user && folder !== undefined) return fail(t.userWithFolder);
  if (subcommand === "install" && (options.check || options.json)) return fail(t.installOptions);
  if (subcommand === "update" && options.force) return fail(t.updateForce);
  const names = (options.agent ?? ["all"]).flatMap((value) =>
    value.split(",").map((name) => name.trim()),
  );
  const chosen = skillFolders(names);
  if ("unknown" in chosen) return fail(t.unknownAgent(chosen.unknown, AGENT_NAMES));
  const base = options.user ? (context.home ?? homedir()) : resolve(context.cwd, folder ?? ".");
  const destinations = chosen.folders.map((agentFolder) => ({
    folder: agentFolder,
    path: join(base, agentFolder, SKILL_NAME),
  }));
  if (subcommand === "update") {
    return updateCopies(destinations, options, context);
  }
  // Nothing is written when any destination holds a copy, unless asked to replace it.
  if (!options.force) {
    const existing = destinations.find(({ path }) => existsSync(path));
    if (existing) return fail(t.exists(context.display(existing.path)));
  }
  for (const { path } of destinations) {
    // Only the skill's own folder is replaced; the folders beside it stay.
    if (options.force) rmSync(path, { recursive: true, force: true });
    writeSkill(path, context.version);
    context.stdout(`${t.wrote(context.display(path))}\n`);
  }
  return EXIT_OK;
}

/** `skill update`: each copy found, updated, marked or left, and reported. */
function updateCopies(
  destinations: readonly { folder: string; path: string }[],
  options: { check: boolean; json: boolean },
  context: SkillContext,
): number {
  const t = messages().skill;
  const shipped = skillFingerprint(SHIPPED_SKILL);
  const copies = destinations
    .filter(({ path }) => existsSync(join(path, "SKILL.md")) || existsSync(join(path, SKILL_MARK)))
    .map(({ folder, path }) => inspectSkillCopy(path, folder, shipped, context.version));
  // A copy whose write failed keeps its files; its error replaces its line.
  const errors = new Map<string, string>();
  if (!options.check) {
    for (const copy of copies) {
      try {
        if (copy.action === "update") replaceSkill(copy.path, context.version, context.rename);
        else if (copy.action === "mark") writeSkillMark(copy.path, context.version, shipped);
      } catch (error) {
        errors.set(copy.path, (error as Error).message);
        context.stderr(
          `${context.name} skill: ${t.updateFailed(context.display(copy.path), (error as Error).message)}\n`,
        );
      }
    }
  }
  if (options.json) {
    const report = {
      version: context.version,
      applied: !options.check,
      copies: copies.map((copy) =>
        errors.has(copy.path) ? { ...copy, error: errors.get(copy.path) } : copy,
      ),
    };
    context.stdout(`${JSON.stringify(report, null, 2)}\n`);
  } else if (copies.length === 0) context.stdout(`${t.noCopy}\n`);
  else {
    for (const copy of copies) {
      if (errors.has(copy.path)) continue;
      const line = t.copyLine(
        context.display(copy.path),
        copy.state,
        copy.action,
        copy.installed,
        context.version,
        options.check,
      );
      context.stdout(`${line}\n`);
    }
  }
  return errors.size > 0 ? EXIT_FAILED : EXIT_OK;
}
