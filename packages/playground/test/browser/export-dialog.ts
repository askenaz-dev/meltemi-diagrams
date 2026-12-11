// The export dialog in the browser (`playground-exports`, "Export dialog layout" and the
// requirements after it): the preview that follows the options, the formats in groups and by
// keyboard, More options and a refused value inside it, copying the picture, and remembered options.
import assert from "node:assert/strict";
import { join } from "node:path";
import type { BrowserContext, Locator, Page } from "playwright-core";

interface Helpers {
  output: string;
  analysed(page: Page): Promise<void>;
}

interface Scenario {
  readonly name: string;
  readonly locale?: string;
  readonly dark?: boolean;
  readonly viewport?: { width: number; height: number };
  /** A phone: a touch screen and a mobile browser. */
  readonly touch?: boolean;
  readonly run: (t: { page: Page; context: BrowserContext; url: string }) => Promise<void>;
}

/** Waits for a dialog's opening animation, so that its boxes are where they stay. */
async function settle(dialog: Locator): Promise<void> {
  await dialog.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null)),
    );
  });
}

/** Opens the export dialog and waits for its first preview. */
async function open(page: Page, button = "Export"): Promise<Locator> {
  await page.locator(".topbar").getByRole("button", { name: button, exact: true }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.locator(".export-preview[data-preview=picture]").waitFor();
  await settle(dialog);
  return dialog;
}

/** The address of the preview's picture, which changes each time it is drawn again. */
const pictureOf = (dialog: Locator) => dialog.locator(".export-picture").getAttribute("src");

/** Waits until the preview is drawn again after `before`. */
async function redrawn(dialog: Locator, before: string | null): Promise<string> {
  const page = dialog.page();
  await page.waitForFunction((old) => {
    const image = document.querySelector("dialog[open] .export-picture") as HTMLImageElement;
    return image.getAttribute("src") !== old && !image.hidden;
  }, before);
  return (await pictureOf(dialog))!;
}

/**
 * The preview's picture as the page draws it: its natural size and the colour of a pixel near its
 * top left corner, read through a canvas (the page's policy refuses fetching a `blob:` address).
 */
const previewPixels = (dialog: Locator) =>
  dialog.locator(".export-picture").evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const [r, g, b] = context.getImageData(4, 4, 1, 1).data;
    return { width: image.naturalWidth, height: image.naturalHeight, corner: [r!, g!, b!] };
  });

export function exportDialogTests({ output, analysed }: Helpers): Scenario[] {
  return [
    {
      name: "export dialog: a preview beside the options, three views, and a button named for its work",
      async run({ page }) {
        const dialog = await open(page);
        const tabs = dialog.getByRole("tab");
        // The overview template has no export profile: this diagram and the catalog.
        assert.deepEqual(await tabs.allTextContents(), ["This diagram", "Catalog"]);
        assert.equal(await tabs.first().getAttribute("aria-selected"), "true");
        const actions = dialog.locator(".dialog-actions .primary");
        assert.equal(await actions.textContent(), "Export SVG");
        // Preview and options both in view at 1280 × 800.
        const viewport = page.viewportSize()!;
        for (const part of [".export-preview", ".format-groups", ".export-options"]) {
          const box = (await dialog.locator(part).first().boundingBox())!;
          assert.ok(box.y + box.height <= viewport.height, `${part} is in view`);
        }
        assert.match((await dialog.locator(".export-size").textContent()) ?? "", /^\d+ × \d+ px$/);
        await page.screenshot({ path: join(output, "export-dialog.png") });
        // By keyboard: the catalog, and back.
        await tabs.first().focus();
        await page.keyboard.press("ArrowRight");
        assert.equal(await tabs.nth(1).getAttribute("aria-selected"), "true");
        assert.equal(await actions.isVisible(), false);
        assert.equal(
          await dialog.locator(".dialog-actions .button:not(.primary)").last().textContent(),
          "Close",
        );
        await dialog.getByRole("button", { name: "Export the catalog of the project" }).waitFor();
        await page.keyboard.press("ArrowLeft");
        assert.equal(await actions.isVisible(), true);
        // The button follows the format.
        await dialog.locator('.format-groups input[value="mp4"]').check();
        assert.equal(await actions.textContent(), "Record MP4");
        await dialog.locator('.format-groups input[value="html"]').check();
        assert.equal(await actions.textContent(), "Export HTML");
      },
    },
    {
      name: "export dialog: the formats in three groups, moved through with the arrows",
      async run({ page }) {
        const dialog = await open(page);
        assert.deepEqual(await dialog.locator(".format-cluster-label").allTextContents(), [
          "Picture",
          "Page",
          "Video",
        ]);
        assert.deepEqual(
          await dialog
            .locator(".format-groups input")
            .evaluateAll((all) => all.map((input) => (input as HTMLInputElement).value)),
          ["svg", "png", "pdf", "html", "gif", "webm", "mp4"],
        );
        await dialog.locator('.format-groups input[value="svg"]').focus();
        for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
        assert.equal(await dialog.locator(".format-groups input:checked").inputValue(), "html");
        assert.equal(await dialog.getByLabel("Plays when it opens").isVisible(), true);
      },
    },
    {
      name: "export dialog: the preview follows the theme, the background and a transparent ground",
      async run({ page }) {
        const dialog = await open(page);
        let picture = (await pictureOf(dialog))!;
        const light = await previewPixels(dialog);
        await dialog.getByLabel("Theme", { exact: true }).selectOption("editorial.dark");
        picture = await redrawn(dialog, picture);
        // The dark theme's background, where the light one was nearly white.
        const dark = await previewPixels(dialog);
        const brightness = (c: number[]) => c.reduce((sum, v) => sum + v, 0) / 3;
        assert.ok(brightness(light.corner) > 200, `light corner ${light.corner}`);
        assert.ok(brightness(dark.corner) < 80, `dark corner ${dark.corner}`);
        await dialog.getByRole("radio", { name: "Transparent", exact: true }).check();
        await redrawn(dialog, picture);
        assert.equal(
          await dialog
            .locator(".export-preview")
            .evaluate((e) => e.classList.contains("transparent")),
          true,
        );
        await dialog.getByRole("radio", { name: "Custom", exact: true }).check();
        const custom = dialog.getByLabel("Custom background");
        assert.equal(await custom.isVisible(), true);
        await custom.fill("#12");
        await dialog.locator(".dialog-actions .primary").click();
        assert.match(
          (await dialog.locator(".export-background .field-problem").textContent()) ?? "",
          /The background takes transparent, a colour token or a CSS colour\./,
        );
        await page.screenshot({ path: join(output, "export-dialog-dark-theme.png") });
      },
    },
    {
      name: "export dialog: a refused value in More options opens it and is said beside the field",
      async run({ page }) {
        const dialog = await open(page);
        const more = dialog.locator("details.export-more");
        assert.equal(await more.evaluate((d) => (d as HTMLDetailsElement).open), false);
        await more.locator("summary").click();
        await dialog.getByLabel("Link", { exact: true }).fill("javascript:alert(1)");
        assert.equal(await more.locator("summary").textContent(), "More options · 1 changed");
        await more.locator("summary").click();
        assert.equal(await more.evaluate((d) => (d as HTMLDetailsElement).open), false);
        await dialog.locator(".dialog-actions .primary").click();
        assert.equal(await more.evaluate((d) => (d as HTMLDetailsElement).open), true);
        assert.equal(
          await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.type),
          "url",
        );
        assert.match(
          (await more.locator(".field-problem:not(:empty)").textContent()) ?? "",
          /The link takes an https:, http: or mailto: address/,
        );
        assert.equal(await dialog.isVisible(), true);
      },
    },
    {
      name: "export dialog: Copy image puts the PNG on the clipboard, and a refusal says how to download",
      async run({ page, context, url }) {
        const origin = new URL(url).origin;
        await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
        const dialog = await open(page);
        const size = dialog.locator(".export-size");
        const svgSize = await size.textContent();
        await dialog.locator('.format-groups input[value="png"]').check();
        // The size under the preview follows the format: the PNG at the dialog's scale.
        await page.waitForFunction(
          (old) => document.querySelector("dialog[open] .export-size")?.textContent !== old,
          svgSize,
        );
        const copy = dialog.getByRole("button", { name: "Copy image" });
        await copy.click();
        await page.locator(".status-text", { hasText: "Copied the picture." }).waitFor();
        const copied = await page.evaluate(async () => {
          const [item] = await navigator.clipboard.read();
          const blob = await item!.getType("image/png");
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const view = new DataView(bytes.buffer);
          return { type: blob.type, width: view.getUint32(16), height: view.getUint32(20) };
        });
        assert.equal(copied.type, "image/png");
        // At the dialog's scale: twice the picture's own size.
        const [width, height] = ((await size.textContent()) ?? "").match(/\d+/g)!.map(Number);
        const [svgWidth, svgHeight] = (svgSize ?? "").match(/\d+/g)!.map(Number);
        assert.deepEqual([copied.width, copied.height], [width, height]);
        assert.deepEqual([width, height], [svgWidth! * 2, svgHeight! * 2]);
        // Not offered for a page or a video.
        await dialog.locator('.format-groups input[value="html"]').check();
        assert.equal(await copy.isVisible(), false);
        await dialog.locator('.format-groups input[value="svg"]').check();
        // A browser that refuses the write: the dialog says how to download it.
        await page.evaluate(() => {
          navigator.clipboard.write = () => Promise.reject(new Error("denied"));
        });
        await copy.click();
        await dialog
          .getByText("The picture could not be copied. Export SVG downloads it.")
          .waitFor();
      },
    },
    {
      name: "export dialog: the format and the scale are remembered, the theme is not",
      async run({ page }) {
        let dialog = await open(page);
        await dialog.locator('.format-groups input[value="png"]').check();
        await dialog.getByLabel("Scale", { exact: true }).fill("3");
        await dialog.getByLabel("Theme", { exact: true }).selectOption("editorial.dark");
        const [file] = await Promise.all([
          page.waitForEvent("download"),
          dialog.locator(".dialog-actions .primary").click(),
        ]);
        assert.match(file.suggestedFilename(), /\.png$/);
        await dialog.waitFor({ state: "hidden" });
        await analysed(page);
        dialog = await open(page);
        assert.equal(await dialog.locator(".format-groups input:checked").inputValue(), "png");
        assert.equal(await dialog.getByLabel("Scale", { exact: true }).inputValue(), "3");
        assert.equal(await dialog.getByLabel("Theme", { exact: true }).inputValue(), "");
        assert.equal(
          await dialog.getByRole("switch", { name: /^Meltemi branding/ }).isChecked(),
          true,
        );
      },
    },
    {
      name: "export dialog: speaks Spanish",
      locale: "es-CL",
      async run({ page }) {
        const dialog = await open(page, "Exportar");
        assert.deepEqual(await dialog.getByRole("tab").allTextContents(), [
          "Este diagrama",
          "Catálogo",
        ]);
        assert.equal(
          await dialog.locator(".dialog-actions .primary").textContent(),
          "Exportar SVG",
        );
        const toggle = dialog.getByRole("switch", { name: /^Marca de Meltemi/ });
        assert.equal(await toggle.isDisabled(), true);
        assert.match(
          await dialog.innerText(),
          /Inicia sesión con una cuenta que pueda exportar sin la marca\./,
        );
      },
    },
    {
      name: "narrow screen: the export dialog fills a phone in one column, its button in view",
      viewport: { width: 390, height: 844 },
      touch: true,
      async run({ page }) {
        const dialog = await open(page);
        const box = (await dialog.boundingBox())!;
        assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 390, 844]);
        const preview = (await dialog.locator(".export-preview").boundingBox())!;
        const options = (await dialog.locator(".format-groups").boundingBox())!;
        assert.ok(preview.height <= 844 / 3, `the preview is ${preview.height} px tall`);
        assert.ok(preview.y < options.y, "the preview is above the options");
        const button = (await dialog.locator(".dialog-actions .primary").boundingBox())!;
        assert.ok(button.y + button.height <= 844, "Export SVG is in view");
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
          false,
        );
        await page.screenshot({ path: join(output, "export-dialog-phone.png") });
      },
    },
    {
      name: "narrow screen: the import dialog keeps the focused control above its buttons",
      viewport: { width: 390, height: 844 },
      async run({ page }) {
        await page.getByRole("button", { name: "Import", exact: true }).first().click();
        const dialog = page.getByRole("dialog", { name: "Import Mermaid or PlantUML" });
        await dialog.waitFor();
        await settle(dialog);
        const name = dialog.locator(".import-check input[type=text]");
        await name.focus();
        const field = (await name.boundingBox())!;
        const actions = (await dialog.locator(".dialog-actions").boundingBox())!;
        assert.ok(field.y + field.height <= actions.y, "the name field is above the buttons");
        await page.screenshot({ path: join(output, "import-dialog-phone.png") });
      },
    },
    {
      name: "touch screen: the controls of both dialogs are at least 44 px tall",
      touch: true,
      async run({ page }) {
        const short = async (dialog: Locator) =>
          dialog
            .locator(
              ".button, select, input[type=text], input[type=url], input[type=number], .segmented-option, .export-tab, .switch, summary",
            )
            .evaluateAll((all) =>
              all
                .filter((e) => (e as HTMLElement).offsetParent !== null)
                .filter((e) => e.getBoundingClientRect().height < 44)
                .map((e) => e.outerHTML.slice(0, 80)),
            );
        const exported = await open(page);
        assert.deepEqual(await short(exported), []);
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Import", exact: true }).first().click();
        const imported = page.getByRole("dialog", { name: "Import Mermaid or PlantUML" });
        await imported.waitFor();
        await settle(imported);
        assert.deepEqual(await short(imported), []);
      },
    },
    ...(["en-US", "es-CL"] as const).flatMap((locale) =>
      [false, true].map((dark): Scenario => ({
        name: `dialogs: captured in ${locale === "en-US" ? "English" : "Spanish"}, ${dark ? "dark" : "light"}`,
        locale,
        dark,
        async run({ page }) {
          const suffix = `${locale.slice(0, 2)}-${dark ? "dark" : "light"}`;
          const spanish = locale !== "en-US";
          const exported = await open(page, spanish ? "Exportar" : "Export");
          await exported.locator('.format-groups input[value="png"]').check();
          await exported.locator("details.export-more > summary").click();
          await settle(exported);
          await page.screenshot({ path: join(output, `export-dialog-${suffix}.png`) });
          await page.keyboard.press("Escape");
          await page
            .getByRole("button", { name: spanish ? "Importar" : "Import", exact: true })
            .first()
            .click();
          const imported = page.locator("dialog[open]");
          await imported.waitFor();
          await imported.locator("textarea.import-source").evaluate((area: HTMLTextAreaElement) => {
            area.value = "sequenceDiagram\n    Alice->>John: Hello\n    Alice ~~~ John: what\n";
            area.dispatchEvent(
              new InputEvent("input", { inputType: "insertFromPaste", bubbles: true }),
            );
          });
          await imported.locator(".import-status[data-state=partial]").waitFor();
          await imported.locator(".import-preview[data-preview=picture]").waitFor();
          await settle(imported);
          await page.screenshot({ path: join(output, `import-dialog-${suffix}.png`) });
        },
      })),
    ),
  ];
}
