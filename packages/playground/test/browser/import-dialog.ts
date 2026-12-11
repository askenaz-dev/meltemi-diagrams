// The import dialog in the browser (`web-playground`, "Import precheck" and the requirements after
// it): the state of the source as it is pasted, typed, dropped or linked, the name and the path it
// proposes, the picture of the result, and the button that says why it cannot import.
import assert from "node:assert/strict";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import type { Locator, Page } from "playwright-core";

interface Helpers {
  output: string;
  analysed(page: Page): Promise<void>;
  expectOpen(page: Page, path: string): Promise<void>;
}

interface Scenario {
  readonly name: string;
  readonly locale?: string;
  readonly viewport?: { width: number; height: number };
  readonly run: (t: { page: Page }) => Promise<void>;
}

const SEQUENCE = [
  "sequenceDiagram",
  "    autonumber",
  "    Alice->>+John: Hello John, how are you?",
  "    Alice->>+John: John, can you hear me?",
  "    John-->>-Alice: Hi Alice, I can hear you!",
  "    John-->>-Alice: I feel great!",
  "",
].join("\n");

/** Opens the import dialog and gives its parts. */
async function open(page: Page, button = "Import", title = "Import Mermaid or PlantUML") {
  await page.getByRole("button", { name: button, exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: title });
  await dialog.waitFor();
  return {
    dialog,
    source: dialog.locator("textarea.import-source"),
    status: dialog.locator(".import-status"),
    name: dialog.locator(".import-check input[type=text]"),
    path: dialog.locator(".import-path code"),
    preview: dialog.locator(".import-preview"),
    submit: dialog.locator(".dialog-actions .primary"),
  };
}

/** Pastes text into the source as a person does: one insertion that the page reads as a paste. */
async function paste(source: Locator, text: string): Promise<void> {
  await source.focus();
  await source.evaluate((area: HTMLTextAreaElement, value) => {
    area.select();
    area.value = value;
    area.dispatchEvent(new InputEvent("input", { inputType: "insertFromPaste", bubbles: true }));
  }, text);
}

/** Waits for the status region to reach a state. */
async function state(status: Locator, expected: string): Promise<void> {
  await status
    .page()
    .waitForFunction(([element, value]) => (element as HTMLElement).dataset["state"] === value, [
      await status.elementHandle(),
      expected,
    ] as const);
}

/** Waits for the dialog's opening animation, so that its boxes are where they stay. */
async function settle(dialog: Locator): Promise<void> {
  await dialog.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null)),
    );
  });
}

/** A mermaid.live address that carries `code`. */
function liveLink(code: string): string {
  const json = JSON.stringify({ code, mermaid: '{"theme":"default"}' });
  const data = deflateSync(Buffer.from(json), { level: 9 })
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `https://mermaid.live/edit#pako:${data}`;
}

export function importDialogTests({ output, analysed, expectOpen }: Helpers): Scenario[] {
  return [
    {
      name: "import precheck: a pasted sequence imports completely, named by its kind, with a picture",
      async run({ page }) {
        const { dialog, source, status, name, path, preview, submit } = await open(page);
        await settle(dialog);
        assert.equal(await status.getAttribute("data-state"), "waiting");
        assert.match(
          (await status.textContent()) ?? "",
          /Paste a source, drop a file or choose one/,
        );
        const before = await dialog.locator(".dialog-actions").boundingBox();
        await paste(source, SEQUENCE);
        await state(status, "complete");
        assert.match(
          (await status.textContent()) ?? "",
          /Mermaid · sequenceDiagram · imports completely.*9 mapped/s,
        );
        assert.equal(await name.inputValue(), "imported-sequence");
        assert.equal(await path.textContent(), "diagrams/imported-sequence.meltemi");
        await preview.locator("img.import-picture:not([hidden])").waitFor();
        assert.match(
          (await preview.locator("img").getAttribute("alt")) ?? "",
          /^What the import draws: /,
        );
        assert.equal(await submit.getAttribute("aria-disabled"), "false");
        // Nothing moved while the state changed.
        assert.deepEqual(await dialog.locator(".dialog-actions").boundingBox(), before);
        await page.screenshot({ path: join(output, "import-precheck-complete.png") });
        // Nothing was added to the project by the precheck.
        assert.equal(await page.locator(".tree-item").filter({ hasText: "imported" }).count(), 0);
        await submit.click();
        await dialog.waitFor({ state: "hidden" });
        await analysed(page);
        await expectOpen(page, "diagrams/imported-sequence.meltemi");
      },
    },
    {
      name: "import precheck: a partial source names its line and selects it",
      async run({ page }) {
        const { source, status } = await open(page);
        await paste(
          source,
          "sequenceDiagram\n    Alice->>John: Hello\n    Alice ~~~ John: what\n    John-->>Alice: Fine\n",
        );
        await state(status, "partial");
        const text = (await status.textContent()) ?? "";
        assert.match(text, /imports in part/);
        assert.match(text, /2 mapped, 1 dropped/);
        const entry = status.getByRole("button", { name: /^Line 3: Cannot read/ });
        await entry.click();
        const selected = await source.evaluate((area: HTMLTextAreaElement) =>
          area.value.slice(area.selectionStart, area.selectionEnd),
        );
        assert.equal(selected, "    Alice ~~~ John: what");
        await page.screenshot({ path: join(output, "import-precheck-partial.png") });
      },
    },
    {
      name: "import precheck: a kind that is not imported explains itself on Import",
      async run({ page }) {
        const { dialog, source, status, preview, submit } = await open(page);
        await paste(source, "classDiagram\n    class Animal\n");
        await state(status, "failed");
        const text = (await status.textContent()) ?? "";
        assert.match(text, /Cannot be imported/);
        assert.match(text, /Mermaid `classDiagram` diagrams are not imported\./);
        assert.match(text, /Supported: flowchart/);
        assert.match((await preview.textContent()) ?? "", /No preview/);
        assert.equal(await submit.getAttribute("aria-disabled"), "true");
        // The press is answered: focus goes to the reason, and nothing is added.
        await submit.focus();
        await page.keyboard.press("Enter");
        assert.equal(
          await page.evaluate(() => document.activeElement?.classList.contains("import-status")),
          true,
        );
        assert.equal(await dialog.isVisible(), true);
        assert.equal(await source.inputValue(), "classDiagram\n    class Animal\n");
        await page.screenshot({ path: join(output, "import-precheck-failed.png") });
      },
    },
    {
      name: "import precheck: the name follows the title and the file, and keeps what the person typed",
      async run({ page }) {
        const { source, status, name, path, dialog } = await open(page);
        await paste(source, "sequenceDiagram\n    title: Checkout flow\n    A->>B: Hi\n");
        await state(status, "complete");
        assert.equal(await name.inputValue(), "checkout-flow");
        // A dropped file names the import after itself.
        await dialog.evaluate((element) => {
          const transfer = new DataTransfer();
          transfer.items.add(
            new File(["flowchart LR\n  a --> b\n"], "payments.mmd", { type: "text/plain" }),
          );
          element.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
        });
        await page.waitForFunction(
          () =>
            (document.querySelector("dialog[open] .import-check input") as HTMLInputElement)
              .value === "payments",
        );
        assert.match(await source.inputValue(), /^flowchart LR/);
        // What the person types stays.
        await name.fill("billing");
        await paste(source, SEQUENCE);
        await state(status, "complete");
        assert.equal(await name.inputValue(), "billing");
        assert.equal(await path.textContent(), "diagrams/billing.meltemi");
        // A name with nothing a path keeps falls back to the proposed one.
        await name.fill("///");
        assert.equal(await path.textContent(), "diagrams/imported-sequence.meltemi");
      },
    },
    {
      name: "import precheck: a dropped picture is not read and the dialog says what it reads",
      async run({ page }) {
        const { dialog, source, status } = await open(page);
        await dialog.evaluate((element) => {
          const transfer = new DataTransfer();
          transfer.items.add(new File([new Uint8Array([137, 80, 78, 71])], "logo.png"));
          element.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
        });
        await state(status, "failed");
        assert.match(
          (await status.textContent()) ?? "",
          /reads Mermaid, PlantUML and Markdown files/,
        );
        assert.equal(await source.inputValue(), "");
      },
    },
    {
      name: "import precheck: a mermaid.live link becomes its diagram, with no request",
      async run({ page }) {
        const requests: string[] = [];
        page.on("request", (request) => requests.push(request.url()));
        const { source, status, name } = await open(page);
        const origin = new URL(page.url()).origin;
        await paste(source, liveLink("flowchart LR\n  shop[Shop] --> orders[(Orders)]"));
        await state(status, "complete");
        assert.equal(await source.inputValue(), "flowchart LR\n  shop[Shop] --> orders[(Orders)]");
        assert.equal(await name.inputValue(), "imported-flowchart");
        // A link whose data was cut stays as it is, with the reason.
        await paste(source, liveLink("flowchart LR\n  a --> b").slice(0, -10));
        await state(status, "failed");
        assert.match((await status.textContent()) ?? "", /mermaid\.live link could not be read/);
        assert.deepEqual(
          requests.filter((url) => !url.startsWith(origin) && !url.startsWith("blob:")),
          [],
        );
      },
    },
    {
      name: "import precheck: speaks Spanish",
      locale: "es-ES",
      async run({ page }) {
        const { source, status } = await open(page, "Importar", "Importar Mermaid o PlantUML");
        await paste(source, SEQUENCE);
        await state(status, "complete");
        const text = (await status.textContent()) ?? "";
        assert.match(text, /Mermaid · sequenceDiagram · se importa completo/);
        assert.match(text, /9 convertidos/);
      },
    },
  ];
}
