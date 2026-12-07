import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { CLI_VERSION } from "../src/cli.js";
import { run } from "../src/index.js";
import {
  SHIPPED_SKILL,
  SKILL_AGENTS,
  SKILL_MARK,
  type SkillContext,
  readSkillMark,
  skillCommand,
  skillFingerprint,
  skillFolders,
} from "../src/skill-command.js";

const SKILL = fileURLToPath(new URL("../skills/meltemi-diagrams/", import.meta.url));
const PROMPT = fileURLToPath(new URL("../agent-setup/prompt.md", import.meta.url));

const scratch = mkdtempSync(join(tmpdir(), "mdg-skill-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function mdg(cwd: string, ...args: string[]) {
  let stdout = "";
  let stderr = "";
  const code = run(args, {
    stdout: (t) => (stdout += t),
    stderr: (t) => (stderr += t),
    cwd,
  });
  return { code, stdout, stderr };
}

/** Relative paths of every file under a folder, sorted. */
function tree(dir: string): string[] {
  const found: string[] = [];
  const visit = (current: string) => {
    for (const entry of readdirSync(current).sort()) {
      const path = join(current, entry);
      if (statSync(path).isDirectory()) visit(path);
      else found.push(relative(dir, path).split("\\").join("/"));
    }
  };
  visit(dir);
  return found;
}

const fresh = (name: string) => {
  const folder = join(scratch, name);
  return folder;
};

describe("skill install", () => {
  it("writes the skill into the two folders the agents read, and nothing else", () => {
    const project = fresh("both");
    mdg(scratch, "init", "both");
    const before = tree(project);
    const { code, stdout } = mdg(project, "skill", "install");
    expect(code).toBe(0);
    expect(stdout).toBe(
      "Wrote .claude/skills/meltemi-diagrams\nWrote .agents/skills/meltemi-diagrams\n",
    );
    const skillFiles = tree(SKILL);
    const installedFiles = [SKILL_MARK, ...skillFiles].sort();
    expect(tree(project)).toEqual(
      [
        ...before,
        ...installedFiles.map((file) => `.agents/skills/meltemi-diagrams/${file}`),
        ...installedFiles.map((file) => `.claude/skills/meltemi-diagrams/${file}`),
      ].sort(),
    );
    for (const agent of [".claude", ".agents"]) {
      const installed = join(project, agent, "skills", "meltemi-diagrams");
      expect(tree(installed)).toEqual(installedFiles);
      const skill = readFileSync(join(installed, "SKILL.md"), "utf8");
      expect(skill).toContain("mdg validate path/to/sheet.meltemi");
      expect(skill).toContain("`mdg preview` serves the folder");
      expect(skill).toContain("`mdg --version`");
      const cloud = readFileSync(join(installed, "reference", "cloud.md"), "utf8");
      expect(cloud).toContain("`mdg login`");
      expect(cloud).toContain("`mdg push <folder> --create`");
      // Every file is the package's own, byte for byte.
      for (const file of skillFiles) {
        expect(readFileSync(join(installed, file)), file).toEqual(readFileSync(join(SKILL, file)));
      }
    }
  });

  it("writes a folder shared by several agents once", () => {
    const project = fresh("shared");
    const { code, stdout } = mdg(
      scratch,
      "skill",
      "install",
      "shared",
      "--agent",
      "codex,cursor,copilot",
    );
    expect(code).toBe(0);
    expect(stdout).toBe("Wrote shared/.agents/skills/meltemi-diagrams\n");
    expect(readdirSync(project)).toEqual([".agents"]);
  });

  it("takes --agent more than once, writing in the table's order", () => {
    const project = fresh("repeated");
    const { code, stdout } = mdg(
      scratch,
      "skill",
      "install",
      "repeated",
      "--agent",
      "codex",
      "--agent",
      "claude",
    );
    expect(code).toBe(0);
    expect(stdout).toBe(
      "Wrote repeated/.claude/skills/meltemi-diagrams\n" +
        "Wrote repeated/.agents/skills/meltemi-diagrams\n",
    );
    expect(readdirSync(project).sort()).toEqual([".agents", ".claude"]);
  });

  it("names every agent's folder in the table", () => {
    expect(SKILL_AGENTS).toEqual({
      claude: ".claude/skills",
      codex: ".agents/skills",
      cursor: ".agents/skills",
      copilot: ".agents/skills",
      gemini: ".agents/skills",
      windsurf: ".agents/skills",
      devin: ".agents/skills",
      agents: ".agents/skills",
    });
    expect(skillFolders(["all"])).toEqual({ folders: [".claude/skills", ".agents/skills"] });
    expect(skillFolders(["devin", "windsurf"])).toEqual({ folders: [".agents/skills"] });
    expect(skillFolders(["claude", ""])).toEqual({ unknown: "" });
  });

  it("names the repository's command only in the one sentence about the repository", () => {
    const project = fresh("rewritten");
    expect(mdg(scratch, "skill", "install", "rewritten", "--agent", "codex").code).toBe(0);
    const installed = join(project, ".agents", "skills", "meltemi-diagrams");
    const left = tree(installed).flatMap((file) =>
      readFileSync(join(installed, file), "utf8")
        .split("\n")
        .filter((line) => line.includes("pnpm"))
        .map((line) => `${file}: ${line.trim()}`),
    );
    expect(left).toEqual([
      "SKILL.md: inside the Meltemi Diagrams repository `pnpm mdg <command>` runs it from the sources. New",
    ]);
    expect(existsSync(join(project, ".claude"))).toBe(false);
  });

  it("installs into the person's own folders with --user", () => {
    const home = fresh("home");
    let stdout = "";
    const code = skillCommand(["install", "--agent", "gemini", "--user"], {
      name: "meltemi-diagrams",
      stdout: (t) => (stdout += t),
      stderr: () => undefined,
      cwd: scratch,
      display: (path) => relative(scratch, path).split("\\").join("/"),
      version: CLI_VERSION,
      home,
    });
    expect(code).toBe(0);
    expect(stdout).toBe("Wrote home/.agents/skills/meltemi-diagrams\n");
    expect(existsSync(join(home, ".agents", "skills", "meltemi-diagrams", "SKILL.md"))).toBe(true);
    expect(existsSync(join(home, ".claude"))).toBe(false);
  });

  it("keeps a copy already there, and replaces only it with --force", () => {
    const project = fresh("again");
    expect(mdg(scratch, "skill", "install", "again").code).toBe(0);
    const skill = join(project, ".claude", "skills", "meltemi-diagrams", "SKILL.md");
    writeFileSync(skill, "my own notes");
    const beside = join(project, ".claude", "skills", "mine.md");
    writeFileSync(beside, "a skill of mine");
    const refused = mdg(scratch, "skill", "install", "again");
    expect(refused.code).toBe(2);
    expect(refused.stderr).toContain(
      "again/.claude/skills/meltemi-diagrams already holds the skill",
    );
    expect(readFileSync(skill, "utf8")).toBe("my own notes");
    const forced = mdg(scratch, "skill", "install", "again", "--force");
    expect(forced.code).toBe(0);
    expect(readFileSync(skill, "utf8")).toContain("name: meltemi-diagrams");
    expect(readFileSync(beside, "utf8")).toBe("a skill of mine");
  });

  it("refuses an unknown or an empty agent, writing nothing", () => {
    const listed =
      "the agents are claude, codex, cursor, copilot, gemini, windsurf, devin, agents, all.";
    const project = fresh("refused");
    const unknown = mdg(scratch, "skill", "install", "refused", "--agent", "cline");
    expect(unknown.code).toBe(2);
    expect(unknown.stderr).toContain(`There is no agent \`cline\`; ${listed}`);
    const empty = mdg(scratch, "skill", "install", "refused", "--agent", "claude,");
    expect(empty.code).toBe(2);
    expect(empty.stderr).toContain(`An agent's name is empty; ${listed}`);
    expect(existsSync(project)).toBe(false);
  });

  it("refuses a folder with --user and an unknown subcommand", () => {
    expect(mdg(scratch, "skill", "install", "x", "--user").code).toBe(2);
    const unknown = mdg(scratch, "skill", "remove");
    expect(unknown.code).toBe(2);
    expect(unknown.stderr).toContain("skill install [folder], skill update [folder], skill prompt");
    const help = mdg(scratch, "skill", "--help").stdout;
    expect(help).toContain("Usage: skill install");
    expect(help).toContain("skill update [folder] [options]");
    expect(help).toContain("skill prompt");
  });
});

const sha256 = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");
const REPO = fileURLToPath(new URL("../../../", import.meta.url));

/** Runs `skill` with a context of our own: another version, a failing rename. */
function skill(args: string[], extra: Partial<SkillContext> = {}) {
  let stdout = "";
  let stderr = "";
  const code = skillCommand(args, {
    name: "meltemi-diagrams",
    stdout: (t) => (stdout += t),
    stderr: (t) => (stderr += t),
    cwd: scratch,
    display: (path) => relative(scratch, path).split("\\").join("/"),
    version: CLI_VERSION,
    ...extra,
  });
  return { code, stdout, stderr };
}

/** Every file of a folder with its bytes, to compare before and after. */
const snapshot = (dir: string) =>
  Object.fromEntries(
    tree(dir).map((file) => [file, readFileSync(join(dir, file)).toString("hex")]),
  );

/**
 * Makes an installed copy look as an earlier command line left it: other files, marked with
 * that version and their own fingerprint, so nobody changed them since.
 */
function asInstalledBy(copy: string, version: string) {
  writeFileSync(join(copy, "SKILL.md"), `${readFileSync(join(copy, "SKILL.md"), "utf8")}\nOld.\n`);
  writeFileSync(
    join(copy, SKILL_MARK),
    JSON.stringify({ skill: "meltemi-diagrams", version, fingerprint: skillFingerprint(copy) }),
  );
}

describe("the mark of an installed copy", () => {
  it("names the command line's version and the fingerprint of the shipped skill", () => {
    const project = fresh("marked");
    expect(mdg(scratch, "skill", "install", "marked", "--agent", "claude").code).toBe(0);
    const copy = join(project, ".claude", "skills", "meltemi-diagrams");
    const mark = JSON.parse(readFileSync(join(copy, SKILL_MARK), "utf8"));
    expect(mark).toEqual({
      skill: "meltemi-diagrams",
      version: CLI_VERSION,
      fingerprint: skillFingerprint(SHIPPED_SKILL),
    });
    expect(skillFingerprint(copy)).toBe(mark.fingerprint);
    expect(readSkillMark(copy)).toEqual(mark);
  });

  it("fingerprints one line per file, sorted by path, with CRLF read as LF", () => {
    const folder = fresh("fingerprint");
    mkdirSync(join(folder, "sub"), { recursive: true });
    writeFileSync(join(folder, "b.txt"), "x\r\ny");
    writeFileSync(join(folder, "sub", "a.md"), "z");
    writeFileSync(join(folder, SKILL_MARK), "ignored");
    const expected = `${sha256("x\ny")}  b.txt\n` + `${sha256("z")}  sub/a.md\n`;
    expect(skillFingerprint(folder)).toBe(`sha256:${sha256(expected)}`);
  });

  it("does not count line ends, but counts a file added to the copy", () => {
    const project = fresh("line-ends");
    mdg(scratch, "skill", "install", "line-ends", "--agent", "codex");
    const copy = join(project, ".agents", "skills", "meltemi-diagrams");
    const mark = readSkillMark(copy)!;
    for (const file of tree(copy).filter((f) => f !== SKILL_MARK)) {
      const text = readFileSync(join(copy, file), "utf8");
      writeFileSync(join(copy, file), text.replaceAll("\n", "\r\n"));
    }
    expect(skillFingerprint(copy)).toBe(mark.fingerprint);
    writeFileSync(join(copy, "notes.md"), "mine");
    expect(skillFingerprint(copy)).not.toBe(mark.fingerprint);
  });

  it.each([
    ["not JSON", "{"],
    [
      "another skill",
      JSON.stringify({ skill: "other", version: "1.0.0", fingerprint: `sha256:${"a".repeat(64)}` }),
    ],
    [
      "no fingerprint",
      JSON.stringify({ skill: "meltemi-diagrams", version: "1.0.0", fingerprint: "x" }),
    ],
  ])("counts a mark that is %s as none", (_, text) => {
    const copy = fresh("unreadable");
    mkdirSync(copy, { recursive: true });
    writeFileSync(join(copy, SKILL_MARK), text);
    expect(readSkillMark(copy)).toBeUndefined();
  });

  it("is never in the repository's or the package's own copies", () => {
    for (const copy of [
      ".claude/skills/meltemi-diagrams",
      ".agents/skills/meltemi-diagrams",
      "plugins/meltemi-diagrams/skills/meltemi-diagrams",
      "packages/cli/skills/meltemi-diagrams",
      "skills/meltemi-diagrams",
    ]) {
      expect(existsSync(join(REPO, copy, "SKILL.md")), copy).toBe(true);
      expect(existsSync(join(REPO, copy, SKILL_MARK)), copy).toBe(false);
    }
  });
});

describe("skill update", () => {
  it("updates an older copy nobody changed, and marks it with this version", () => {
    const project = fresh("outdated");
    mdg(scratch, "skill", "install", "outdated", "--agent", "claude");
    const copy = join(project, ".claude", "skills", "meltemi-diagrams");
    asInstalledBy(copy, "1.10.40");
    const { code, stdout } = mdg(scratch, "skill", "update", "outdated");
    expect(code).toBe(0);
    expect(stdout).toBe(
      `Updated outdated/.claude/skills/meltemi-diagrams from 1.10.40 to ${CLI_VERSION}\n`,
    );
    expect(snapshot(copy)).toEqual({
      ...snapshot(SKILL),
      [SKILL_MARK]: snapshot(copy)[SKILL_MARK],
    });
    expect(readSkillMark(copy)).toEqual({
      skill: "meltemi-diagrams",
      version: CLI_VERSION,
      fingerprint: skillFingerprint(SHIPPED_SKILL),
    });
    // Nothing is left beside it.
    expect(readdirSync(join(project, ".claude", "skills"))).toEqual(["meltemi-diagrams"]);
  });

  it("leaves a copy the person changed, naming it, while it updates another", () => {
    const project = fresh("changed");
    mdg(scratch, "skill", "install", "changed");
    const claude = join(project, ".claude", "skills", "meltemi-diagrams");
    const agents = join(project, ".agents", "skills", "meltemi-diagrams");
    asInstalledBy(claude, "1.10.40");
    asInstalledBy(agents, "1.10.40");
    writeFileSync(join(agents, "SKILL.md"), "my own version of the skill");
    const before = snapshot(agents);
    const { code, stdout } = mdg(scratch, "skill", "update", "changed");
    expect(code).toBe(0);
    expect(stdout).toBe(
      `Updated changed/.claude/skills/meltemi-diagrams from 1.10.40 to ${CLI_VERSION}\n` +
        "Left changed/.agents/skills/meltemi-diagrams: changed since it was installed (1.10.40); " +
        `skill install --force replaces it with ${CLI_VERSION}\n`,
    );
    expect(snapshot(agents)).toEqual(before);
    expect(skillFingerprint(claude)).toBe(skillFingerprint(SHIPPED_SKILL));
  });

  it("never replaces a copy newer than the command line", () => {
    const project = fresh("newer");
    mdg(scratch, "skill", "install", "newer", "--agent", "claude");
    const copy = join(project, ".claude", "skills", "meltemi-diagrams");
    asInstalledBy(copy, "99.0.0");
    const before = snapshot(copy);
    const { code, stdout } = mdg(scratch, "skill", "update", "newer");
    expect(code).toBe(0);
    expect(stdout).toBe(
      `Left newer/.claude/skills/meltemi-diagrams: 99.0.0 is newer than this command line, ${CLI_VERSION}; ` +
        "npm install --global @meltemi/diagrams-cli@latest updates the command line\n",
    );
    expect(snapshot(copy)).toEqual(before);
  });

  it("marks a copy without a mark that is this version's skill, and leaves one that is not", () => {
    const project = fresh("unmarked");
    mdg(scratch, "skill", "install", "unmarked");
    const claude = join(project, ".claude", "skills", "meltemi-diagrams");
    const agents = join(project, ".agents", "skills", "meltemi-diagrams");
    rmSync(join(claude, SKILL_MARK));
    rmSync(join(agents, SKILL_MARK));
    writeFileSync(join(agents, "SKILL.md"), "---\nmetadata:\n  version: 1.9.0\n---\nOld\n");
    const before = snapshot(agents);
    const { code, stdout } = mdg(scratch, "skill", "update", "unmarked");
    expect(code).toBe(0);
    expect(stdout).toBe(
      `Marked unmarked/.claude/skills/meltemi-diagrams: it is the skill of ${CLI_VERSION}\n` +
        "Left unmarked/.agents/skills/meltemi-diagrams: it has no install mark (1.9.0); " +
        `skill install --force replaces it with ${CLI_VERSION}\n`,
    );
    expect(readSkillMark(claude)?.version).toBe(CLI_VERSION);
    expect(snapshot(agents)).toEqual(before);
  });

  it("with --check --json writes nothing and reports each copy for a program", () => {
    const project = fresh("check");
    mdg(scratch, "skill", "install", "check");
    const claude = join(project, ".claude", "skills", "meltemi-diagrams");
    asInstalledBy(claude, "1.10.40");
    const before = snapshot(project);
    const { code, stdout } = mdg(scratch, "skill", "update", "check", "--check", "--json");
    expect(code).toBe(0);
    expect(snapshot(project)).toEqual(before);
    expect(JSON.parse(stdout)).toEqual({
      version: CLI_VERSION,
      applied: false,
      copies: [
        {
          path: claude,
          folder: ".claude/skills",
          state: "outdated",
          installed: "1.10.40",
          action: "update",
        },
        {
          path: join(project, ".agents", "skills", "meltemi-diagrams"),
          folder: ".agents/skills",
          state: "current",
          installed: CLI_VERSION,
          action: "none",
        },
      ],
    });
    const text = mdg(scratch, "skill", "update", "check", "--check");
    expect(text.stdout).toBe(
      `Would update check/.claude/skills/meltemi-diagrams from 1.10.40 to ${CLI_VERSION}\n` +
        `Up to date: check/.agents/skills/meltemi-diagrams (${CLI_VERSION})\n`,
    );
    expect(snapshot(project)).toEqual(before);
  });

  it("says where there is no copy, and updates the person's own folders with --user", () => {
    const empty = fresh("none");
    mkdirSync(empty);
    const none = mdg(scratch, "skill", "update", "none");
    expect(none.code).toBe(0);
    expect(none.stdout).toBe("No copy of the skill here; skill install writes one.\n");
    expect(readdirSync(empty)).toEqual([]);
    const home = fresh("home-update");
    expect(skill(["install", "--user", "--agent", "gemini"], { home }).code).toBe(0);
    const copy = join(home, ".agents", "skills", "meltemi-diagrams");
    asInstalledBy(copy, "1.10.40");
    const updated = skill(["update", "--user"], { home });
    expect(updated.stderr).toBe("");
    expect(updated.code).toBe(0);
    expect(updated.stdout).toBe(
      `Updated home-update/.agents/skills/meltemi-diagrams from 1.10.40 to ${CLI_VERSION}\n`,
    );
  });

  it.each([1, 2])(
    "keeps the copy as it was when rename %i of the swap fails, and exits 1",
    (failing) => {
      const project = fresh("swap");
      mdg(scratch, "skill", "install", project, "--agent", "claude");
      const copy = join(project, ".claude", "skills", "meltemi-diagrams");
      asInstalledBy(copy, "1.10.40");
      const before = snapshot(copy);
      let calls = 0;
      const rename = (from: string, to: string) => {
        if (++calls === failing) throw new Error("the folder is in use");
        renameSync(from, to);
      };
      const { code, stdout, stderr } = skill(["update", project], { rename });
      expect(code).toBe(1);
      expect(stdout).toBe("");
      expect(stderr).toContain(`Could not update ${relative(scratch, copy).split("\\").join("/")}`);
      expect(stderr).toContain("the folder is in use");
      expect(snapshot(copy)).toEqual(before);
      expect(readdirSync(join(project, ".claude", "skills"))).toEqual(["meltemi-diagrams"]);
    },
  );

  it("refuses --force, an unknown agent, and --check with install, writing nothing", () => {
    const project = fresh("wrong");
    const force = mdg(scratch, "skill", "update", "wrong", "--force");
    expect(force.code).toBe(2);
    expect(force.stderr).toContain("skill update never replaces a copy that was changed");
    expect(mdg(scratch, "skill", "update", "wrong", "--agent", "cline").code).toBe(2);
    const install = mdg(scratch, "skill", "install", "wrong", "--check");
    expect(install.code).toBe(2);
    expect(install.stderr).toContain("--check and --json go with skill update.");
    expect(mdg(scratch, "skill", "update", "x", "--user").code).toBe(2);
    expect(existsSync(project)).toBe(false);
  });

  it("speaks Spanish with --lang es", () => {
    const project = fresh("es");
    mdg(scratch, "skill", "install", "es", "--agent", "claude");
    asInstalledBy(join(project, ".claude", "skills", "meltemi-diagrams"), "1.10.40");
    const { stdout } = mdg(scratch, "skill", "update", "es", "--check", "--lang", "es");
    expect(stdout).toBe(
      `Se actualizaría es/.claude/skills/meltemi-diagrams de 1.10.40 a ${CLI_VERSION}\n`,
    );
  });
});

describe("skill prompt", () => {
  it("prints the agent setup prompt byte for byte", () => {
    const { code, stdout, stderr } = mdg(scratch, "skill", "prompt");
    expect(code).toBe(0);
    expect(stderr).toBe("");
    expect(stdout).toBe(readFileSync(PROMPT, "utf8"));
  });

  it("takes no argument", () => {
    for (const args of [["es"], ["--agent", "claude"], ["--force"]]) {
      const refused = mdg(scratch, "skill", "prompt", ...args);
      expect(refused.code).toBe(2);
      expect(refused.stdout).toBe("");
      expect(refused.stderr).toContain("skill prompt takes no argument");
    }
  });
});
