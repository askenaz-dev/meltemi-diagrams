# Getting started

[Español](es/getting-started.md)

From nothing installed to a diagram drawn on the canvas and exported, in about ten minutes. You
can work locally without an account; cloud storage and collaboration are optional.

## Try it without installing

Open [Meltemi Diagrams](https://diagrams.meltemi.dev) in a browser tab: start a project from a
template's card, change the code or drag on the canvas, and export. The [web app guide](web-app.md)
explains its tools and browser-dependent exports. The explorer on the left lists
the project's folders and diagrams. When you want to keep going locally, **Export project** from the
Projects panel (the project's name at the top of the explorer) downloads it as an archive.
Extract the archive, then open the resulting folder with the CLI or the VS Code extension.

## Install

The command line needs Node 22.12 or later:

```bash
npm install --global @meltemi/diagrams-cli
```

```bash
meltemi-diagrams --version
```

The command is also available as `mdg`. PNG, PDF and video exports use an installed Edge, Chrome
or Chromium, and video also an installed FFmpeg ([compatibility](compatibility.md)). To see what
your machine has, run:

```bash
meltemi-diagrams doctor
```

It checks Node, the browser, FFmpeg, the agents' skill and the sign-in, and says what to install
for each thing that is missing, without changing anything ([command line](cli.md#checking-the-machine-doctor)).

On Windows without Node, every release also has a portable runtime: download
`meltemi-diagrams-runtime-Windows.zip` from the
[latest release](https://github.com/askenaz-dev/meltemi-diagrams/releases/latest), extract it into
a folder and run the command line with the Node it carries:

```powershell
.\node.exe node_modules\@meltemi\diagrams-cli\dist\bin.js --version
```

Its `runtime.json` names that Node and the command line, with their versions, the release's source
and every package inside; Meltemi Forge ships this folder. The release's manifest gives the
archive's SHA-256.

The editor is the **Meltemi Diagrams** extension for Visual Studio Code 1.95 or later, from the
Visual Studio Marketplace or Open VSX, or from a `.vsix` file:

```bash
code --install-extension meltemi.meltemi-diagrams-vscode
```

In an editor that uses Open VSX, search for **Meltemi Diagrams for VS Code** by **meltemi**.
For manual installation, download the VSIX from the
[latest release](https://github.com/askenaz-dev/meltemi-diagrams/releases/latest) and choose
**Extensions: Install from VSIX…** in the Command Palette.

## A first project

```bash
meltemi-diagrams init shop
```

`init` writes `shop/project.json` and `shop/diagrams/overview.meltemi`, a small flow diagram:

```text
language "0.2"

diagram overview: flow {
  title "Overview"
  description "How a request reaches the data"
  direction LR

  client["Client"]
  api["API"] { description "Handles requests" }
  db[("Database")]

  client -> api: "HTTPS" as request
  api -> db: "Reads and writes" as store
}
```

Other templates start from a C4 model, a sequence diagram, a slide or the complete purchase
example: `meltemi-diagrams init --list`.

Check it, then export it:

```bash
meltemi-diagrams validate shop
```

```bash
meltemi-diagrams export shop
```

`validate` prints each problem as `path:line:column: severity code message` and exits 1 on errors
([diagnostics](language/diagnostics.md)). `export` writes `shop/diagrams/overview.svg` beside the
source: one file with its fonts, ready for a document or a web page.

## See it while you write

```bash
meltemi-diagrams preview shop --open
```

`preview` serves the project's catalog on `http://127.0.0.1:4317/` and redraws it every time a file
changes. Edit `overview.meltemi` in any editor: add `cache[("Cache")]` and `api -> cache` and save.

## Draw on the canvas

Open the `shop` folder in VS Code and `overview.meltemi` in it. The canvas opens beside the code
(**Open Canvas to the Side** brings it back after you close it).

1. Drag the **Cache** box. The code gains a `placement` block with a `place` for every box and
   the line `layout assisted`: what is placed stays where it is, and new boxes are arranged
   around it.
2. Double-click the arrow's label **HTTPS** and type `HTTPS and JSON`. The string in the code
   changes, and nothing else.
3. Select **Client**, then drag from one of the dots beside it onto **Database**: a new
   `client -> db` line appears.
4. Undo (Ctrl+Z) in the code takes back each step, and the canvas follows.

Every gesture is a small edit of the text, so the diff of your change shows exactly what moved
([editor](editor.md)).

## Export for your audience

```bash
meltemi-diagrams export shop --format png
```

```bash
meltemi-diagrams export shop/diagrams/overview.meltemi --format pdf
```

PNG is drawn at twice the pixels by default (`--scale`), with an optional transparent background;
PDF is a vector page with selectable text. Diagrams with effects or stories also export as an
animated SVG, an HTML player, MP4, WebM or GIF; an `export` block in the file remembers a delivery
so that `--profiles` writes them all ([export](language/export.md)).

The whole project, with every diagram and story, becomes one offline page:

```bash
meltemi-diagrams build catalog shop
```

## Where to go next

- Keep the browser editor and agents together on your machine: [local Docker workspace](local-compose.md).
- Draw with your coding agent: [skill and MCP](agents.md), or [built-in AI assistance](assist.md)
  for a focused task in VS Code or the CLI.
- Coming from another tool: [Mermaid](tracks/from-mermaid.md), [PlantUML](tracks/from-plantuml.md)
  or a [visual editor](tracks/from-visual-editors.md).
- What else the product does: [features](features.md), the [gallery](../gallery/README.md) and the
  [purchase example](../examples/purchase/README.md).
- The language: [grammar](language/grammar-0.2.md), [layout](language/layout.md),
  [styles](language/styles.md), [stories](language/stories.md).
- Everything else: the [documentation index](README.md).
