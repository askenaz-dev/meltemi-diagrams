/**
 * Exports without the Meltemi branding (`cloud-accounts`, "Entitlements"; `playground-exports`):
 * an administrator entitles an account through the Worker, the page offers the entitled person a
 * switch in the export dialog that everyone sees locked, and the pictures come out without the strip
 * at the foot of the sheet.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright-core";
import type { Person, Run, Scenario } from "./scenario.js";
import { makeProject, noDialog, openByLink } from "./cloud.js";
import { setLinkLevel } from "./sharing.js";
import { until } from "./support.js";
import { ADMIN_SUB } from "./worker.js";

/** The switch everyone sees under the preview: on keeps the strip; locked for who may not. */
const SWITCH = /^Meltemi branding/;
const NOTICE = "Without the Meltemi branding.";
const HEADING = "Exports without the Meltemi branding";

/** The account's permission `unbranded-exports`, set by the administrator through the Worker. */
async function entitle(admin: Person, account: string, unbranded = true): Promise<void> {
  const answer = await admin.api(
    "PUT",
    `/api/admin/accounts/${encodeURIComponent(account)}/permissions/unbranded-exports`,
    { granted: unbranded },
  );
  assert.equal(answer.status, 200, answer.text);
}

/** The person signed in has a row before anyone grants them anything. */
async function known(t: Run): Promise<void> {
  assert.equal((await t.api("GET", "/api/session")).status, 200);
}

/** Opens the export dialog of the page. */
async function openExport(page: Page) {
  await page.locator(".topbar").getByRole("button", { name: "Export", exact: true }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.locator(".format-groups").waitFor();
  return dialog;
}

/** Exports the open diagram as SVG, with the strip left out or not, and answers the file's text. */
async function exportSvg(page: Page, unbranded: boolean | null): Promise<string> {
  const dialog = await openExport(page);
  await dialog.locator(`.format-groups input[value="svg"]`).check();
  if (unbranded !== null) {
    await dialog.getByRole("switch", { name: SWITCH }).setChecked(!unbranded);
  }
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60_000 }),
    dialog.locator(".dialog-actions .primary").click(),
  ]);
  const svg = await readFile((await download.path()) ?? "", "utf8");
  await page.keyboard.press("Escape");
  await noDialog(page);
  return svg;
}

const heightOf = (svg: string) => Number(/<svg[^>]*\sheight="([\d.]+)"/.exec(svg)?.[1]);
const framed = (svg: string) => /data-role="frame"/.test(svg) || svg.includes("meltemi-wind");

/** Opens the product's Diagrams settings at Profile, rather than the central Meltemi account. */
async function openProfile(page: Page) {
  await page.locator(".topbar .account-button").click();
  await page
    .locator("#menu-account")
    .getByRole("menuitem", { name: "Diagrams settings", exact: true })
    .click();
  const panel = page.locator("dialog.settings[open]");
  await panel.waitFor();
  await panel.getByRole("tab", { name: "Profile" }).click();
  return panel;
}

export const unbrandedScenarios: Scenario[] = [
  {
    name: "unbranded exports: an entitled person sees the switch under the preview, exports the SVG without the strip, 44 px shorter, is told so, and Profile says it with the account id",
    signedIn: "u-ana-unbranded",
    async run(t) {
      const { page } = t;
      const admin = await t.person(ADMIN_SUB, { name: "Admin" });
      await known(t);
      await entitle(admin, t.me.sub);
      await t.open("/");

      // The switch, on, and its hint, under the preview.
      const dialog = await openExport(page);
      const toggle = dialog.getByRole("switch", { name: SWITCH });
      assert.equal(await toggle.isVisible(), true);
      assert.equal(await toggle.isEnabled(), true);
      assert.equal(await toggle.isChecked(), true);
      assert.match(await dialog.innerText(), /Off leaves out the strip at the foot of the sheet/);
      await page.keyboard.press("Escape");
      await noDialog(page);

      const branded = await exportSvg(page, false);
      const plain = await exportSvg(page, true);
      assert.equal(framed(branded), true, "the default keeps the strip");
      assert.equal(framed(plain), false, "the switch off leaves the strip out");
      assert.equal(heightOf(branded) - heightOf(plain), 44);
      await until(
        page,
        "the notice",
        (notice) => (document.querySelector(".status-text")?.textContent ?? "").endsWith(notice),
        NOTICE,
      );

      // The switch is on again when the dialog opens again.
      const again = await openExport(page);
      assert.equal(await again.getByRole("switch", { name: SWITCH }).isChecked(), true);
      await page.keyboard.press("Escape");
      await noDialog(page);

      // Profile shows the account id and what the account may do.
      const panel = await openProfile(page);
      assert.equal(await panel.locator(".account-id").textContent(), t.me.sub);
      assert.equal(await panel.getByRole("heading", { name: HEADING }).count(), 1);
    },
  },

  {
    name: "unbranded exports: a plain person sees the switch locked and no heading, but sees the account id; the administrator has it with no grant",
    signedIn: "u-ana-plain",
    async run(t) {
      const { page } = t;
      await t.open("/");
      const dialog = await openExport(page);
      // Locked, with the way to the permission this service offers: the branding stays.
      assert.equal(await dialog.getByRole("switch", { name: SWITCH }).isDisabled(), true);
      assert.match(
        await dialog.innerText(),
        /Donate to export without the Meltemi branding|An administrator of this service grants exports/,
      );
      await page.keyboard.press("Escape");
      await noDialog(page);
      const panel = await openProfile(page);
      assert.equal(await panel.locator(".account-id").textContent(), t.me.sub);
      assert.equal(await panel.getByRole("heading", { name: HEADING }).count(), 0);
      await page.keyboard.press("Escape");

      // The administrator's own page, through a second browser of theirs.
      const admin = await t.device({ as: await t.person(ADMIN_SUB, { name: "Admin" }) });
      await admin.page.goto(`${t.origin}/`);
      await admin.page.waitForFunction(
        () => document.querySelector("#app .content svg") !== null,
        undefined,
        { timeout: 30_000 },
      );
      const theirs = await openExport(admin.page);
      assert.equal(await theirs.getByRole("switch", { name: SWITCH }).isEnabled(), true);
    },
  },

  {
    name: "unbranded exports: the administrator grants by handle, lists, and revokes, and a reload locks the switch and takes the heading away",
    signedIn: "u-ana-handle",
    async run(t) {
      const { page } = t;
      const admin = await t.person(ADMIN_SUB, { name: "Admin" });
      await known(t);
      const chosen = await t.api("PATCH", "/api/account", { handle: "suite-unbranded" });
      assert.equal(chosen.status, 200, chosen.text);
      await entitle(admin, "@suite-unbranded");

      const listed = await admin.api("GET", "/api/admin/permissions/unbranded-exports");
      const accounts = (listed.json()["holders"] ?? []) as {
        sub: string;
        by: { sub: string };
      }[];
      const mine = accounts.find((account) => account.sub === t.me.sub);
      assert.ok(mine, "the list holds the person");
      assert.equal(mine.by.sub, ADMIN_SUB);

      await t.open("/");
      assert.equal(
        await (await openExport(page)).getByRole("switch", { name: SWITCH }).isEnabled(),
        true,
      );
      await page.keyboard.press("Escape");
      await noDialog(page);

      await entitle(admin, "@suite-unbranded", false);
      const after = await admin.api("GET", "/api/admin/permissions/unbranded-exports");
      const still = ((after.json()["holders"] ?? []) as { sub: string }[]).map((a) => a.sub);
      assert.equal(still.includes(t.me.sub), false);
      await t.open("/");
      assert.equal(
        await (await openExport(page)).getByRole("switch", { name: SWITCH }).isDisabled(),
        true,
      );
      await page.keyboard.press("Escape");
      await noDialog(page);
      const panel = await openProfile(page);
      assert.equal(await panel.getByRole("heading", { name: HEADING }).count(), 0);
    },
  },

  {
    name: "unbranded exports: in Spanish, the switch, its hint, the account id and the heading; Copy puts the id on the clipboard",
    signedIn: "u-ana-unbranded-es",
    locale: "es-CL",
    async run(t) {
      const { page, context, origin } = t;
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
      const admin = await t.person(ADMIN_SUB, { name: "Admin" });
      await known(t);
      await entitle(admin, t.me.sub);
      await t.open("/");

      await page.locator(".topbar").getByRole("button", { name: "Exportar", exact: true }).click();
      const dialog = page.locator("dialog[open]");
      assert.equal(
        await dialog.getByRole("switch", { name: /^Marca de Meltemi/ }).isEnabled(),
        true,
      );
      assert.match(await dialog.innerText(), /Apagada omite la franja al pie de la hoja/);
      await page.keyboard.press("Escape");
      await noDialog(page);

      await page.locator(".topbar .account-button").click();
      await page
        .locator("#menu-account")
        .getByRole("menuitem", { name: "Ajustes de Diagrams", exact: true })
        .click();
      const panel = page.locator("dialog.settings[open]");
      await panel.waitFor();
      await panel.getByRole("tab", { name: "Perfil" }).click();
      assert.equal(
        await panel.getByRole("heading", { name: "Identificador de la cuenta" }).count(),
        1,
      );
      assert.equal(
        await panel.getByRole("heading", { name: "Exportaciones sin la marca de Meltemi" }).count(),
        1,
      );
      await panel.getByRole("button", { name: "Copiar", exact: true }).click();
      await until(page, "the copy said", () =>
        [...document.querySelectorAll("dialog.settings[open] .field-hint")].some(
          (hint) => hint.textContent === "Copiado.",
        ),
      );
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), t.me.sub);
    },
  },

  {
    name: "unbranded exports: an entitled viewer of a shared project exports it without the strip, and the catalog downloaded with the switch off has no strip in its pictures",
    signedIn: "u-ana-unbranded-viewer",
    async run(t) {
      const { page, origin } = t;
      const admin = await t.person(ADMIN_SUB, { name: "Admin" });
      const owner = await t.person("u-beto-unbranded-owner", { name: "Beto" });
      await known(t);
      await entitle(admin, t.me.sub);
      const project = await makeProject(owner, "Shared to view", { template: "flow" });
      await setLinkLevel(owner, project.id, "view");

      await openByLink(page, origin, project.id);
      const plain = await exportSvg(page, true);
      assert.equal(framed(plain), false);

      // The catalog follows the switch.
      const dialog = await openExport(page);
      await dialog.getByRole("switch", { name: SWITCH }).uncheck();
      await dialog.getByRole("tab", { name: "Catalog" }).click();
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 60_000 }),
        dialog.getByRole("button", { name: "Export the catalog of the project" }).click(),
      ]);
      const html = await readFile((await download.path()) ?? "", "utf8");
      assert.doesNotMatch(html, /"role":"frame"/);
      assert.match(html, /Meltemi Diagrams/);
    },
  },
];
