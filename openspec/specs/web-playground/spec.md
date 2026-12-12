# web-playground Specification

## Purpose
The playground: a static web page with in-memory projects and templates, visible code with language services beside the shared canvas, one undo history, import, share links, kept work, no account and no network.

## Requirements

### Requirement: Templates and projects in the browser
The page SHALL hold a project in memory: `project.json` and its files under one root, compiled by
the same project compiler as the CLI and the editor (imports, models, themes, stories, assets,
profiles, plugins, limits). The explorer (`project-explorer`) SHALL list the project's files as
folders and diagrams, switch between them, and create, rename, move, duplicate and delete files and
folders; its **New project** SHALL open the `init` templates `flow`, `c4`, `sequence`, `free` and
`purchase` with the `project.json` that `init` writes. **Open** SHALL open files the person
chooses: `.meltemi` files, images and a `project.json` are added beside the open file; a project
`.zip` goes to the import dialog, which never replaces the open project without that choice. A new
visit with no kept work and no link SHALL open the `flow` template.

#### Scenario: Reference example
- **WHEN** the person opens the `purchase` template
- **THEN** the explorer lists its five `.meltemi` files under `diagrams`, `models` and `stories`, shows `diagrams/architecture.meltemi` with no error, and its story plays in the canvas

#### Scenario: Opening a project archive
- **WHEN** the person opens a `.zip` holding `project.json` and `diagrams/a.meltemi` with **Open**
- **THEN** the import dialog names the archive and its one diagram, and after This browser is chosen the page shows `diagrams/a.meltemi`

### Requirement: Importing Mermaid and PlantUML

The page SHALL import Mermaid, PlantUML or Markdown text, pasted or from a chosen file, with the same importer as `meltemi-diagrams import`. It SHALL create one new `.meltemi` file per successful submission, open the file, close the input dialog and show the import status. When the import has findings, the status SHALL provide access to the findings and the Markdown report. A source that cannot be imported SHALL add nothing and leave the input dialog open with the reason.

#### Scenario: Mermaid flowchart

- **WHEN** the person pastes `flowchart LR\n  a[Shop] --> b[(Orders)]` and imports it
- **THEN** a new file opens with a flow diagram of `a` and `b`, the input dialog closes and the status reads complete

#### Scenario: Successful conversion with findings

- **WHEN** a Mermaid source converts to a sheet and the importer reports unsupported syntax
- **THEN** the file opens once, the input dialog closes, and the findings and download are available from the import result

#### Scenario: Conversion cannot produce a sheet

- **WHEN** the submitted source cannot be converted
- **THEN** the input dialog remains open with the submitted text and diagnostic, and no file is created

### Requirement: Visible code with language services
The page SHALL show the source of the open file beside the canvas, editable as text, with line
numbers, highlighting (keywords, ids, strings, numbers, comments, arrows) and the editor's language
services: diagnostics underlined and listed with their lines; completion (Ctrl+Space, and while
typing a word); hover with the keyword's or element's documentation and the diagnostics there;
quick fixes (Ctrl+.); formatting (Shift+Alt+F); rename (F2) through the edit planner; and go to
definition (F12), across files of the project. Tab and Shift+Tab SHALL indent and unindent, and
Enter SHALL keep the line's indentation. Analysis SHALL follow typing after a pause of 250 ms.

#### Scenario: Diagnostic in the code
- **WHEN** the person types `style missing { fill "#fff" }` in a flow diagram without `missing`
- **THEN** after the pause `missing` is underlined, the problems list names `ref.unknown-element` with its line, and the canvas shows the last drawable state as stale

#### Scenario: Completion
- **WHEN** the caret is after `shape ` in a `style` block and Ctrl+Space is pressed
- **THEN** a list of shapes opens, and Enter writes the chosen one

### Requirement: The same canvas
The page SHALL draw and edit the open file with the canvas of `@meltemi/diagrams-canvas` and a
`CanvasSession`, as VS Code does: palette, selection, moves, routes, labels, inspector, minimap,
grid and snapping, layout actions, sequence and C4 tools, effects and story playback. Plans from the
canvas SHALL become text edits of the open file; selecting in the canvas SHALL select the element's
text in the code pane, and moving the caret in the code SHALL highlight the element in the canvas. The
canvas's icon chooser SHALL search the Tabler pack; its image chooser SHALL add the chosen image to
the project beside the file. Copy and paste SHALL use the system clipboard when the browser allows
it, and the page's own otherwise.

#### Scenario: Canvas edit writes code
- **WHEN** the person drags an element of a `layout manual` diagram on the canvas
- **THEN** its `place` line in the code pane changes to the new position

#### Scenario: Caret highlights
- **WHEN** the caret moves into the id of an element in the code pane
- **THEN** the canvas highlights that element

### Requirement: One undo history
Every change of a file (typing, canvas edits, quick fixes, formatting, renames, imports) SHALL go
through one history per file. Ctrl+Z SHALL undo, and Ctrl+Shift+Z and Ctrl+Y redo, wherever the
focus is in the page, so that a canvas edit and the typing around it undo in order. Typing SHALL
coalesce into one step until a pause of 700 ms or a line break. In a cloud project the history
SHALL hold the person's own transactions only, grouped by the same rules, and changes that
arrive from the room SHALL never be undone by the person.

#### Scenario: Undo a canvas edit from the code
- **WHEN** the person moves an element on the canvas, focuses the code pane and presses Ctrl+Z
- **THEN** the element's previous position is back in the text and on the canvas

#### Scenario: Only one's own edits in a cloud project
- **WHEN** a remote change arrives after the person's edit and the person presses Ctrl+Z
- **THEN** the person's edit is undone and the remote change stays

### Requirement: Share links
For the anonymous project the page SHALL make a link that carries the project's text files in
the URL fragment (`#p=` followed by the base64url of the raw-deflated JSON `{ v: 1, open,
files }`), copied to the clipboard, with the size shown and a warning above 32 KiB. Images SHALL
not travel in links, and the dialog SHALL say so. Opening a link SHALL decompress at most 4 MiB,
refuse more files than the project limit, keep the work it replaces as the previous project the
person can restore, and open the linked project as the anonymous project, whether or not the
person is signed in. A link that cannot be read SHALL leave the work as it is and say why. For a
cloud project the share action SHALL open the sharing dialog with the project's own link instead
(`project-sharing`).

#### Scenario: Round trip
- **WHEN** a link made from a two-file project is opened in a new page
- **THEN** the page shows the same two files with the same text, and the same file open

#### Scenario: Oversized link
- **WHEN** a link whose content decompresses beyond 4 MiB is opened
- **THEN** the page keeps its current work and reports that the link is too large

#### Scenario: A fragment link while signed in
- **WHEN** a signed-in person opens a `#p=` link
- **THEN** it opens as the anonymous project and the switcher's panel offers to save it to the cloud

### Requirement: Work kept in the browser
The page SHALL keep the anonymous project in the browser's storage after each change, text
files and images up to 512 KiB each, and open it on the next visit. It SHALL work when storage
is unavailable or full, saying that the work will not be kept. "New from template" SHALL ask
before replacing work that differs from every template. Cloud projects SHALL be kept as their
documents in IndexedDB, so a cloud project opens from there when the room cannot be reached, and
the anonymous project and the cloud projects SHALL never replace each other. The page itself
does not load without a connection (it has no service worker).

#### Scenario: Next visit
- **WHEN** the person edits a file and reloads the page
- **THEN** the edited text is open

#### Scenario: A cloud project reopens offline
- **WHEN** a signed-in person had a cloud project open, the connection to the room drops, and the person reloads the page or opens the project again
- **THEN** the project opens from IndexedDB with its last state and the status line says offline

#### Scenario: Storage full
- **WHEN** the browser refuses to store the anonymous project
- **THEN** the page keeps working and says the work will not be kept

### Requirement: Continuing locally
The page SHALL download the project as a `.zip` with `project.json` and every file at its path,
which `meltemi-diagrams validate` and VS Code open as is, and SHALL show how to continue: the CLI's
`init`, `validate`, `export`, `build catalog` and `skill install` commands (the last labelled
"Give your coding agents the skill", in the page's language) and the VS Code extension.

#### Scenario: Archive validates
- **WHEN** the `c4` template is downloaded as `.zip` and extracted
- **THEN** `meltemi-diagrams validate` on the folder reports no diagnostic

#### Scenario: The skill in the commands
- **WHEN** the Continue locally dialog opens, in English and then in Spanish
- **THEN** its commands list ends with `meltemi-diagrams skill install` under "Give your coding agents the skill" and under "Dar la skill a tus agentes de programación"

#### Scenario: A project without a manifest
- **WHEN** the dialog opens on a project whose files hold no `project.json`
- **THEN** the commands name the folder `diagrams` and still list `skill install`, which takes no folder

### Requirement: Accessible and responsive page
The page SHALL use landmarks and labelled controls, keep a visible focus, reach every action by
keyboard, announce changes in the problems of the open file and export outcomes in a polite live
region, follow the system's light or dark scheme with a switch that the page remembers, use no
transitions or animations of its own when reduced motion is asked (exported players honour it as
they do everywhere), and work at 375 pixels wide by showing the code and the canvas as tabs, the
Canvas tab first.

#### Scenario: Narrow screen
- **WHEN** the page is 375 pixels wide
- **THEN** the code and the canvas are tabs, the Canvas tab is shown with its drawing fitted to
  its stage, and the page does not scroll sideways

### Requirement: Notices and versions
The page SHALL show its version and the generator's name, and an About dialog with the licence of
the product (MIT) and of every bundled component, linking to `NOTICES.md`: EPL-2.0 for elkjs with
its source link, OFL-1.1 for the fonts, Apache-2.0 for `@meltemi/ocean`, MIT for the others. It
SHALL link "Drawing with coding agents", in the page's language, to that language's agent setup
page by a relative address (`agent-setup/`, `es/agent-setup/`) that resolves under the Worker and
under a static server's sub-path. `pnpm licenses:inventory --check` SHALL cover the bundled
packages.

#### Scenario: Notices
- **WHEN** `NOTICES.md` of the built site is read
- **THEN** it names elkjs under EPL-2.0 with a link to its source, Inter under OFL-1.1 and `@meltemi/ocean` under Apache-2.0

#### Scenario: A bundled package missing from the notices
- **WHEN** `@meltemi/ocean` is bundled into the page and the inventory does not list it
- **THEN** `pnpm licenses:inventory --check` fails naming the package, and so does the build

#### Scenario: The agents link
- **WHEN** the About dialog opens
- **THEN** it holds a link named "Drawing with coding agents" whose `href` is `agent-setup/`, and `agent-setup/prompt.md` fetched from the page's origin starts with `# Set up Meltemi Diagrams for a coding agent`

#### Scenario: The agents link in Spanish
- **WHEN** the About dialog opens in the Spanish interface
- **THEN** its link is named "Dibujar con agentes de programación" and its `href` is `es/agent-setup/`

#### Scenario: The list cannot be read
- **WHEN** `notices.json` cannot be fetched or is not JSON
- **THEN** the dialog says the list could not be read and points at `NOTICES.md`, and the agents link is still there

### Requirement: Browser test suite
`pnpm playground:test-browser` SHALL build the site, serve it on the loopback interface and drive it
in the installed Edge or Chrome through `playwright-core`, checking templates and the New project
cards, the explorer (the tree, its actions, drag and drop, Show all files, the switcher, import and
export), the code pane and its services, canvas edits in both directions, undo, import, share
links, kept work, every export format, keyboard access, the narrow layout, and that no request
leaves the page's origin.

#### Scenario: Suite
- **WHEN** `pnpm playground:test-browser` runs on a machine with Edge or Chrome
- **THEN** every check passes and the suite prints the number of checks

### Requirement: A static page, an optional account, one origin
`pnpm playground:build` SHALL write a static site to `packages/playground/dist/` that any static
server can serve: `index.html`, the bundles, the stylesheets, `templates.json`, the font, icon and
runtime assets, `NOTICES.md`, and `api/session` holding `{ "user": null }`. The page SHALL need
no account and no server code: served by a static server it SHALL work entirely as a local
page. Served by the cloud Worker (`packages/cloud`), it SHALL offer sign-in through the
family's identity service as a navigation, and the account SHALL add to the page without
taking anything away. Its Content-Security-Policy SHALL be `default-src 'none'` with scripts,
styles, fonts and connections from the page's own origin only (plus `data:` and `blob:` images
and fonts, inline styles for drawn SVG, and the providers' avatar hosts
`https://avatars.githubusercontent.com` and `https://*.googleusercontent.com` in `img-src`),
`frame-src 'self'`, `base-uri 'none'` and `form-action 'self'` plus the origin of the identity
service the page was built with (`PLAYGROUND_IDENTITY`, default `https://id.meltemi.dev`). The
page SHALL make no request to another origin, whatever the project holds; signing in and out
are navigations, not requests the page makes.

#### Scenario: Only its own origin
- **WHEN** the browser test opens the page, loads every template, exports every format, opens a share link, and (against the Worker) signs in with a session minted with a `picture` under the Worker's own origin
- **THEN** every request the page made, the avatar included, went to the page's own origin

#### Scenario: Policy in the page
- **WHEN** `dist/index.html` is read after a build with the default identity origin
- **THEN** it declares a Content-Security-Policy starting with `default-src 'none'`, no `connect-src` other than `'self'`, and `form-action 'self' https://id.meltemi.dev`

#### Scenario: Without a server
- **WHEN** the page is opened from a static server with no `/api` route
- **THEN** `api/session` answers the static `{ "user": null }`, every feature of this specification works, and the header offers sign-in as a link the page built from the identity origin it was built with

### Requirement: Asset problems are shown
The playground SHALL count and list the diagnostics of `Workspace.assets()` with the problems of the project: each on the asset file or folder it concerns (`assets/licenses.json`, a pack file or folder, a font file), in the explorer's badge of the file when it is shown and of its folders (a folder counting its own problems with its children's), with the existing offer to show hidden files that have problems, and in the problems list of an asset file when it is open, with its code and hint. The counts SHALL refresh when anything under `assets/` changes, including files added by the Add icon dialog, dropped into the explorer or imported from an archive.

#### Scenario: Missing licence shown
- **WHEN** a project with `assets/icons/brand/logo.svg` and no `brand` entry in `assets/licenses.json` is opened
- **THEN** the explorer's `brand` and `assets` folders carry the count of `asset.missing-license`, whose hint shows the entry to add

#### Scenario: Unsafe icon dropped into the explorer
- **WHEN** `bad.svg` holding a `<script>` is dropped into `assets/icons/brand/`
- **THEN** within the next analysis the file's row and its folders count `asset.unsafe-svg`, and the other icons of `brand` keep working

#### Scenario: Problem resolved
- **WHEN** the missing `brand` entry is added to `assets/licenses.json`
- **THEN** the diagnostic disappears from the list and the badge

### Requirement: Collapsible code pane
On a wide screen the playground SHALL fold the code pane to a 36 px rail and unfold it again: a
button at the right end of the code-path bar (**Hide the code**, titled "Hide the code (Ctrl+J)",
`aria-keyshortcuts="Control+J"`, `aria-expanded`, drawing a frame with code chevrons inside) and a
double click on the divider fold it; the rail SHALL hold one button (**Show the code**, titled
"Show the code (Ctrl+J)", `aria-keyshortcuts="Control+J"`, `aria-expanded`,
`aria-controls="code-pane"`, the same glyph) that unfolds it, and beneath it the open file's
error count when the file has errors, with the problems' summary as its title, and nothing
otherwise. Ctrl+J (Cmd+J) SHALL toggle the pane from anywhere in the page, the code's own
textarea included, except while a dialog is open or the focus is in a native input, a select, a
contenteditable field or a textarea other than the code's, claiming the key from the browser as
Ctrl+S is claimed. Whether the pane is folded SHALL be kept with the page's settings beside the code's
share, read as folded only when the kept value is a boolean `true`; unfolding SHALL restore the
kept share. Folding from inside the pane SHALL move the focus to the rail's button and unfolding
SHALL put it in the code. The grid's columns SHALL move with the page's transition and none under
reduced motion; the canvas SHALL keep its viewport (no fit, no zoom) as its pane grows or shrinks;
the divider SHALL keep its column, hidden and inert, while the pane is folded. A reveal that asks
for the focus (**Go to code** from the canvas's menus, go to definition, a problem's line, a
quick fix) SHALL unfold the pane; opening a file from the explorer and a canvas selection SHALL
leave it folded. Go to definition, Ctrl+click and the problems list live inside the pane and fire
only while it is open. On a narrow screen the code SHALL stay the Code
tab, whole, whatever is kept, the bar button and the rail SHALL not be shown, and Ctrl+J SHALL
show the Code tab when another is shown and the Canvas tab otherwise.

#### Scenario: Fold from the bar and keep it
- **WHEN** the code-path bar's **Hide the code** button is pressed and the page is reloaded
- **THEN** the code pane is a 36 px rail with one button and the canvas takes the width, the canvas's zoom and offset are what they were, and after the reload the pane is still a rail

#### Scenario: The fold buttons' names and titles
- **WHEN** the code pane is open
- **THEN** the bar's button has `aria-label` "Hide the code", title "Hide the code (Ctrl+J)" and `aria-keyshortcuts` "Control+J", and once folded the rail's button has "Show the code", "Show the code (Ctrl+J)" and "Control+J"; in Spanish "Ocultar el código", "Ocultar el código (Ctrl+J)" and "Mostrar el código", "Mostrar el código (Ctrl+J)"

#### Scenario: Ctrl+J unfolds and focuses the code
- **WHEN** Ctrl+J is pressed on a folded pane
- **THEN** the pane is open at its kept share, the divider's `aria-valuenow` is that share and the code's textarea has the focus

#### Scenario: Double click on the divider
- **WHEN** the divider is double-clicked with the code at 60 % of the width
- **THEN** the pane folds, no share is written, and unfolding brings it back to 60 %

#### Scenario: Errors on the rail
- **WHEN** the pane is folded and the open file gains `style missing { fill "#fff" }` without `missing`
- **THEN** the rail shows 1 under its button, titled with the problems' summary, and the live region announces the summary; fixing the line removes the number

#### Scenario: A reveal with focus unfolds
- **WHEN** the pane is folded and **Go to code** is chosen in the canvas's context menu for `api`
- **THEN** the pane unfolds at its kept share and `api`'s declaration is selected in the code with the focus

#### Scenario: Opening a file leaves it folded
- **WHEN** the pane is folded and another diagram is opened from the explorer
- **THEN** the canvas shows that diagram and the pane stays a rail, its badge counting that file's errors

#### Scenario: A canvas selection leaves it folded
- **WHEN** the pane is folded and an element is selected on the canvas
- **THEN** the pane stays a rail, and its text is selected in the code when the pane unfolds

#### Scenario: Narrow screen keeps the tabs
- **WHEN** the page is 375 pixels wide with a kept folded state
- **THEN** the tabs are Files, Code and Canvas, the Code tab shows the whole code with no rail and no bar button, the page does not scroll sideways, and Ctrl+J shows the Canvas tab

#### Scenario: Reduced motion
- **WHEN** the system asks for reduced motion and the pane is folded
- **THEN** the columns change with a transition of 0 s, while without it they take 0.18 s

#### Scenario: A kept value that is not a boolean
- **WHEN** the kept settings hold `"code": { "collapsed": "yes" }`
- **THEN** the page opens with the code pane open and keeps working

#### Scenario: Ctrl+J in a native input
- **WHEN** Ctrl+J is pressed while the explorer's rename box or a dialog's field has the focus
- **THEN** the pane does not change and the field keeps its text

### Requirement: Agent setup page
`pnpm playground:build` SHALL write `agent-setup/index.html` (English) and `es/agent-setup/index.html` (Spanish) to `dist/`, from `packages/playground/agent-setup/en.html` and `es.html`, beside `agent-setup/agent-setup.css`, `agent-setup/copy-prompt.js` and `agent-setup/prompt.md` (the command line's prompt, copied unchanged). Each page SHALL remain readable without JavaScript and load only the same-origin copy module, with no inline script/style or resource from another origin, a `meta` Content-Security-Policy of exactly `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'`, its `lang`, `rel="alternate"` links to its twin and the product version in its generator meta. Each SHALL hold, in its language, what the skill does, the one-line prompt in a `pre > code` block, the commands `npm install --global @meltemi/diagrams-cli` and `npx @meltemi/diagrams-cli@latest skill install --agent <names>`, a table of the agents with their `--agent` names and folders equal to the command line's `SKILL_AGENTS`, what the agent never does, and links to `prompt.md`, to the documentation for agents and to the playground; every `pre > code` block of the page SHALL be a fenced block of `docs/agents.md`; the two twins SHALL hold the same code blocks and the same external links; the page SHALL not scroll sideways at 375 pixels. Served by the cloud Worker, all five files SHALL carry `Content-Security-Policy: frame-ancestors 'self'` and `X-Content-Type-Options: nosniff` from the build's `_headers`, and `prompt.md` SHALL be served as `text/markdown; charset=utf-8`.

#### Scenario: The build writes the page
- **WHEN** `pnpm playground:build` runs
- **THEN** `dist/agent-setup/index.html`, `dist/es/agent-setup/index.html`, `dist/agent-setup/agent-setup.css`, `dist/agent-setup/copy-prompt.js` and `dist/agent-setup/prompt.md` exist, the two pages declare the policy above and only their copy module, and `prompt.md` equals `packages/cli/agent-setup/prompt.md`

#### Scenario: The page in the browser
- **WHEN** the browser suite opens `agent-setup/` and `es/agent-setup/`
- **THEN** each shows its heading and the one-line prompt, links `prompt.md`, logs no console error, and at 375 pixels wide does not scroll sideways

#### Scenario: Served by the Worker
- **WHEN** `/agent-setup/`, `/es/agent-setup/`, `/agent-setup/prompt.md`, `/agent-setup/agent-setup.css` and `/agent-setup/copy-prompt.js` are requested on the Worker's origin
- **THEN** each answers `200` with `Content-Security-Policy: frame-ancestors 'self'` and `X-Content-Type-Options: nosniff`, and the prompt is served as `text/markdown; charset=utf-8` with the package's file as its body

#### Scenario: The page's commands are the documentation's
- **WHEN** the agent-setup test reads `en.html` and `docs/agents.md`
- **THEN** every `pre > code` block of the page is one of the page's fenced blocks, the one-line prompt and `npx @meltemi/diagrams-cli@latest skill install --agent <names>` among them, and the agents table's rows are `SKILL_AGENTS`'s names and folders

#### Scenario: A command the documentation does not have
- **WHEN** `en.html` gains a `pre > code` block whose text is in no fenced block of `docs/agents.md`, or a row of its agents table names a folder `SKILL_AGENTS` does not
- **THEN** the agent-setup test fails naming the page and the block or the row

#### Scenario: A twin that differs
- **WHEN** the English page's one-line prompt block gains a word the Spanish page's does not, or a page gains an external link its twin lacks
- **THEN** the agent-setup test fails naming the two files and the block or the link

#### Scenario: A script or an inline style in a page
- **WHEN** `en.html` gains a script other than the single copy module, an inline event handler or a `style=` attribute
- **THEN** the agent-setup test fails naming the file and the tag or attribute

### Requirement: Collapsible properties panel
Ctrl+Alt+B (Cmd+Alt+B) SHALL fold the canvas's properties panel to its rail or unfold it from anywhere in the page, the code's own textarea included, except while a dialog is open or the focus is in a native input, a select, a contenteditable field or a textarea other than the code's, claiming the key from the browser as Ctrl+J is claimed; on a narrow screen it SHALL fold or unfold the panel inside the Canvas tab without switching tabs. The page SHALL name the chord to the canvas, so the toolbar's **Show the properties** toggle and the panel's fold and rail buttons show "(Ctrl+Alt+B)" ("(Cmd+Alt+B)" on Apple systems) in their tooltips. Whether the panel is folded SHALL be kept with the canvas's state under the page's settings, as the toolbar's toggle is kept today, read as a boolean only; the page SHALL give the canvas `inspector: false` as its default when the window is narrower than 1100 px at load, so a first visit there starts with the rail, and a kept choice SHALL win over the default. The canvas SHALL keep its viewport (no fit, no zoom) as its stage grows or shrinks.

#### Scenario: Ctrl+Alt+B from the code
- **WHEN** the code's textarea has the focus and Ctrl+Alt+B is pressed, then pressed again
- **THEN** the properties panel is a 36 px rail after the first press, open after the second, the canvas's zoom and offset are what they were, and the toolbar's **Show the properties** toggle follows with `aria-pressed`

#### Scenario: The chord in the tooltips
- **WHEN** the pointer rests on the toolbar's **Show the properties** toggle
- **THEN** the bubble reads "Show the properties (Ctrl+Alt+B)" ("Mostrar las propiedades (Ctrl+Alt+B)" in Spanish) and the toggle's `aria-keyshortcuts` is "Control+Alt+B"

#### Scenario: Kept across a reload
- **WHEN** the panel is folded from its header button and the page is reloaded
- **THEN** the panel is still a rail and its button **Show the properties panel** is visible

#### Scenario: A first visit below 1100 px
- **WHEN** the page opens at 1000 px wide with nothing kept
- **THEN** the properties panel is a rail and the explorer is a rail; after the rail's button is pressed and the page reloaded at the same width, the panel is open

#### Scenario: Narrow screen
- **WHEN** the page is 375 px wide with a kept open panel and the Canvas tab is shown
- **THEN** the panel shows beside the stage, Ctrl+Alt+B folds it to the rail without changing the tab, and the page does not scroll sideways

#### Scenario: Ctrl+Alt+B in a native input
- **WHEN** Ctrl+Alt+B is pressed while the explorer's rename box, a dialog's field or a field of the inspector has the focus
- **THEN** the panel does not change and the field keeps its text

#### Scenario: A kept value that is not a boolean
- **WHEN** the kept settings hold `"canvas": { "inspector": "no" }`
- **THEN** the page opens with the panel shown on a wide window and keeps working

### Requirement: Tooltips of the page's controls
Every icon-only button of the page (the header's Undo, Redo, Format, theme switch and About, the explorer's bar, head and rail buttons, the project switcher's rename and close buttons and the tree rows' ⋯, the code bar's and the code rail's buttons) SHALL have an accessible name that says what it does without naming a key, a `title` equal to that name followed by the key in parentheses when the control has one, and `aria-keyshortcuts` holding the key as ARIA writes it ("Control+Z", "Control+Shift+Z", "Shift+Alt+F", "Control+B", "Control+J"; "Meta" for Cmd on Apple systems); the page SHALL draw their tooltips with the canvas's bubble, scoped so the canvas's own bubble keeps `#app`, shown 400 ms after the pointer rests and fading in, the control keeping its `title`. The theme switch SHALL be named per state, **Switch to the dark theme** while the page is light and **Switch to the light theme** while it is dark. The three pane glyphs SHALL differ: the explorer's a frame with a bar at the left, the code pane's a frame with code chevrons inside, the properties' a frame with a bar at the right holding two rows. Every word SHALL exist in English and Spanish.

#### Scenario: Undo's tooltip
- **WHEN** the pointer rests on the header's Undo button
- **THEN** no bubble shows at once, the page's bubble shows "Undo (Ctrl+Z)" within a second, the button's `aria-label` is "Undo", its `aria-keyshortcuts` "Control+Z", and the button still has its `title` after the pointer leaves

#### Scenario: Format without the key in its name
- **WHEN** the header is drawn
- **THEN** the Format button's `aria-label` is "Format the file", its title "Format the file (Shift+Alt+F)" and its `aria-keyshortcuts` "Shift+Alt+F"; in Spanish "Dar formato al archivo", "Dar formato al archivo (Mayús+Alt+F)" and "Shift+Alt+F"

#### Scenario: The theme switch says what it will do
- **WHEN** the page is light and the theme switch is pressed
- **THEN** the button was named "Switch to the dark theme" before the press and is named "Switch to the light theme" after it, with the sun glyph

#### Scenario: One bubble per region
- **WHEN** the pointer rests on the toolbar's Zoom in button inside the canvas
- **THEN** exactly one bubble shows, "Zoom in (+)", drawn by the canvas's own tooltips and not by the page's

#### Scenario: The pane glyphs differ
- **WHEN** the explorer's fold button, the code bar's fold button and the properties' fold button are drawn
- **THEN** their SVG path data are three different strings

#### Scenario: A button added without a name is caught
- **WHEN** an icon-only button of the header is drawn without an `aria-label` or a `title`
- **THEN** the browser suite's check of the header's buttons fails naming the button

### Requirement: Popular families on demand
The playground's built site SHALL carry every file of `bundledFontFiles()`, its startup set SHALL stay the files the templates measure with, and a family another text names (a theme's `font` or `mono`, a style's `font`) SHALL be fetched the first time a text needs it: the text is drawn when the files arrive, the picker's row for it is drawn in its face, and the About dialog's notices list the new packages under OFL-1.1. A family whose files cannot be fetched SHALL leave its text measured with the fallback families (Inter, then IBM Plex Sans), as the text of a family not yet fetched is, and the page SHALL keep working.

#### Scenario: A family fetched when named
- **WHEN** the page loads and `style api { font "Roboto" }` is typed in the code pane
- **THEN** no Roboto file was requested before the typing, the Roboto subset files the label needs are requested after it, and once they arrive `api` is drawn in Roboto with its box fitted to the measured width

#### Scenario: Startup set unchanged
- **WHEN** the page loads a template
- **THEN** the font files requested before the first render are the startup set (Inter and IBM Plex Sans complete files and their tables) and nothing of the thirteen new families

#### Scenario: A file that cannot be fetched
- **WHEN** the server answers 404 for Caveat's files and a sticky has `font "Caveat"`
- **THEN** the sticky is drawn with its text measured with Inter, its `font-family` still names Caveat first, and the rest of the diagram and the page work

### Requirement: Compact header on a narrow screen
Below 768 pixels wide the header SHALL be one row from 360 pixels wide: the logo and the buttons'
pictures, their words kept for assistive technology, and a **More** menu holding the theme switch,
About, the documentation's links and the language choices, which the row SHALL not show otherwise.
More SHALL not show on a wider screen, and its menu SHALL stay inside the screen. The canvas's
toolbar SHALL be one row there that scrolls sideways, its menus opening in view.

#### Scenario: One row on a phone
- **WHEN** the page is 360, 375 or 412 pixels wide
- **THEN** the header and the canvas's toolbar are one row each, and the page does not scroll
  sideways

#### Scenario: More
- **WHEN** More is pressed on a narrow screen
- **THEN** its menu lists the theme switch, About, the Docs menu's links, Automatic, English and
  Español, inside the screen, and choosing the theme switch changes the theme

#### Scenario: A wide screen
- **WHEN** the page is 1024 pixels wide
- **THEN** Docs, the theme switch, About and the language are buttons of the header, and More is
  not shown

### Requirement: The page's name
The page SHALL present itself as Meltemi Diagrams. Its title, description, loading and failure
lines, header, About and hints SHALL call it Meltemi Diagrams, "the app" ("la app") or "in the
browser" ("en el navegador"), and no visible word of the page or of the Worker's own pages, in
either language, SHALL call it a playground. About SHALL say that without an account nothing
written is sent anywhere, and that with one, projects can be kept in the cloud and shared.

#### Scenario: The title and About
- **WHEN** the page loads in English
- **THEN** the document title is "Meltemi Diagrams", the header's tag reads "Web", the About
  button is named "About Meltemi Diagrams", the dialog's title is the same and its first
  paragraph says that without an account nothing written is sent anywhere

#### Scenario: In Spanish
- **WHEN** the page loads in the Spanish interface
- **THEN** the document title is "Meltemi Diagrams", the About button and the dialog are
  "Acerca de Meltemi Diagrams" and the loading line is "Cargando Meltemi Diagrams…"

#### Scenario: The Worker's way out
- **WHEN** the Worker shows a person its approval page or an error page
- **THEN** the link out of the page reads "Back to Meltemi Diagrams" ("Volver a Meltemi
  Diagrams"), and the approval page's sentence names the account panel, not a playground, as
  where tokens are revoked

#### Scenario: A word slips back
- **WHEN** an entry of the page's or the Worker's message catalogues, in either language,
  contains "playground" in any case
- **THEN** the catalogue test fails naming the entry's path and its language

### Requirement: Copy the setup prompt

The One prompt block SHALL offer a keyboard-accessible copy icon at its upper-right in English
and Spanish. It SHALL copy exactly its `code` text, confirm success with a check icon and localized
live status, and reset afterward. Clipboard failure SHALL select the prompt, show localized manual
copy instructions and allow retry without claiming success. Without JavaScript the prompt SHALL
remain readable/selectable and the inactive button SHALL remain hidden.

#### Scenario: Copy with the keyboard

- **WHEN** the person activates the copy button with Enter
- **THEN** the clipboard equals the complete prompt text and localized copied feedback is announced

#### Scenario: Clipboard refusal and retry

- **WHEN** the browser refuses copying and the person later retries with clipboard access available
- **THEN** the refusal selects the prompt with manual-copy instructions, never claims success, and the retry copies the complete prompt

#### Scenario: JavaScript unavailable

- **WHEN** either setup page is opened with JavaScript disabled
- **THEN** the complete prompt remains readable and selectable and no inactive copy button is shown

### Requirement: Creating a diagram with no source open

With no `.meltemi` file open (no file, `project.json` or another file), the canvas SHALL offer every kind of diagram under its message. New diagram, from those buttons or the toolbar, SHALL write a source of that kind at the project's root, named by the kind apart from existing paths, open it and keep it. Any other canvas edit SHALL be refused with its reason. View mode SHALL offer and write nothing.

#### Scenario: An empty project

- **WHEN** the project has no files and the person presses Sequence diagram on the canvas
- **THEN** `sequence.meltemi` opens with a sequence diagram, the sea leaves, and the file is still there after a reload

#### Scenario: From project.json

- **WHEN** `project.json` is open, `sequence.meltemi` exists and the person chooses Sequence diagram in the toolbar's New diagram
- **THEN** `sequence-2.meltemi` is written and opened

#### Scenario: Another edit

- **WHEN** the canvas asks for any other edit while `project.json` is open
- **THEN** the canvas receives a rejection with its reason, and no file changes

### Requirement: Documentation from the header

The header SHALL have a Docs menu of links that open in a new tab: the documentation, getting started, installing in VS Code, drawing with coding agents and the command line at docs.meltemi.dev in the page's language (under `/es/` in Spanish), and the agent setup page. About SHALL link the documentation.

#### Scenario: The guides in English

- **WHEN** Docs is pressed
- **THEN** its links are `https://docs.meltemi.dev/diagrams/`, then `getting-started/`, `editor/#installing`, `agents/` and `cli/` under it, and `agent-setup/`, each with `target="_blank"` and `rel="noopener"`

#### Scenario: The guides in Spanish

- **WHEN** Docs is pressed in the Spanish interface
- **THEN** its links are under `https://docs.meltemi.dev/es/diagrams/`, the VS Code guide opens at `#instalación`, and the agent setup page is `es/agent-setup/`

### Requirement: Install scope on the agent setup page
Each agent setup page SHALL ask where the skill goes, with two radios: this project, checked by
default, and all my projects. Each choice SHALL show only its own prompt, with its own copy button;
the second SHALL also name the user folders, `mdg skill update --user` and the plugin's commands
for Claude Code and Codex. The choice SHALL work without JavaScript.

#### Scenario: The default
- **WHEN** a page opens
- **THEN** "This project" is checked, its prompt (`in this project only`) is shown and the every-project prompt is not

#### Scenario: Choosing every project
- **WHEN** the person chooses "All my projects"
- **THEN** the project prompt is hidden, the prompt with `skill install --user --agent <names>` is shown, and its button copies exactly that prompt

#### Scenario: The plugin's commands
- **WHEN** the every-project panel is read
- **THEN** it holds `/plugin marketplace add askenaz-dev/meltemi-diagrams` with `/plugin install meltemi-diagrams@meltemi`, and the two `codex plugin` commands, each a fenced block of `docs/agents.md`

#### Scenario: Without JavaScript
- **WHEN** the page is open with JavaScript off and the person checks "All my projects"
- **THEN** the every-project prompt is shown and the project prompt is hidden

#### Scenario: The keyboard
- **WHEN** focus is on "All my projects" and the person presses the left arrow key
- **THEN** "This project" is checked and its prompt is shown

#### Scenario: Reduced motion
- **WHEN** the system asks for reduced motion
- **THEN** the shown panel appears without its fade and the options change without their transition

### Requirement: Import precheck
While the import dialog is open the page SHALL run the importer on its source, adding no file, and
show the outcome in a status region beside it, in one of four states, each with its own icon and
words and never told by colour alone: waiting for a source, complete, partial, or cannot be
imported. It SHALL name the format and each diagram's kind and give the counts that
`meltemi-diagrams import --check` prints for the same source.

#### Scenario: A source that imports completely
- **WHEN** the person pastes a Mermaid `sequenceDiagram` with `autonumber`, two participants and four messages, for which `meltemi-diagrams import --check` prints `9 mapped, 0 approximated, 0 dropped` and `complete`
- **THEN** the region shows the complete state's icon, reads "Mermaid · sequenceDiagram · imports completely" and "9 mapped", and no file was added to the project

#### Scenario: A partial source names its lines
- **WHEN** the third line of a `sequenceDiagram` is `Alice ~~~ John: what`, which the importer reports as `import.syntax` on line 3 with the status `partial`
- **THEN** the region shows the partial state's icon, reads "imports in part" with "2 mapped, 1 dropped", and lists "Line 3: Cannot read `Alice ~~~ John: what`."; choosing that entry selects line 3 of the source

#### Scenario: A kind that is not imported
- **WHEN** the person pastes `classDiagram` followed by `class Animal`
- **THEN** the region shows the cannot-import state's icon and the importer's finding and hint, "Mermaid `classDiagram` diagrams are not imported." and the kinds that are

#### Scenario: Not a diagram
- **WHEN** the person pastes two lines of prose
- **THEN** the region shows the cannot-import state with the importer's `import.unknown-format` message and its hint

#### Scenario: Nothing yet
- **WHEN** the dialog opens, or the source is emptied
- **THEN** the region shows the waiting state, "Paste a source, drop a file or choose one."

#### Scenario: In Spanish
- **WHEN** the interface language is Spanish and the first source is pasted
- **THEN** the region reads "Mermaid · sequenceDiagram · se importa completo" and "9 convertidos", and the importer's findings are in Spanish

### Requirement: The precheck keeps pace with the person
The precheck SHALL run at once when a source is pasted, dropped or chosen, and 250 ms after typing
stops; the outcome of an older run SHALL never replace a newer one. The status region SHALL be
announced to assistive technology when its state changes and not on every keystroke, and SHALL
keep its height in its four states so that the dialog's other controls do not move.

#### Scenario: Typing does not flicker
- **WHEN** the person types `sequenceDia` without pausing
- **THEN** the region stays in the state it had, and 250 ms after the last key it shows the outcome for the text as it is

#### Scenario: Announced once
- **WHEN** the person adds a message to a source that already imported completely
- **THEN** the counts change in the region and nothing is announced, since the state is still complete

#### Scenario: A source that cannot be read keeps the layout
- **WHEN** the state goes from complete to cannot be imported
- **THEN** the name field and the dialog's buttons are where they were, and the change of state is announced once

### Requirement: The Import button says why
The dialog's **Import** button SHALL import what the precheck found when its state is complete or
partial. In the other two states, and in a page that turned read-only, it SHALL look unavailable
and say so to assistive technology while staying reachable by keyboard: pressing it SHALL add no
file, keep the dialog open with its text, and move focus to the status region, which holds the
reason.

#### Scenario: A press that cannot import explains itself
- **WHEN** the source is a `classDiagram` and the person presses **Import**, by pointer or with the keyboard
- **THEN** no file is created, the dialog stays open with the text, and focus is on the status region that reads the reason

#### Scenario: A partial source is still imported
- **WHEN** the state is partial and the person presses **Import**
- **THEN** the file opens once, the dialog closes, and the findings and the report are available from the import's status, as "Importing Mermaid and PlantUML" requires

#### Scenario: Read-only in the meantime
- **WHEN** the page turned read-only while the dialog was open and the person presses **Import**
- **THEN** nothing is added and the status region says the page is read-only

### Requirement: Suggested name of an import
Until the person edits the name field it SHALL follow the source: the chosen or dropped file's
name without its extension; else the name or title the source gives its first diagram, as a file
name; else `imported-<kind>`, the kind in lower case without a trailing `Diagram` or `-beta` and
`c4` for every C4 kind; `imported-diagrams` for several untitled diagrams; `imported` while
nothing is found. A name the person typed SHALL be kept.

#### Scenario: By kind
- **WHEN** an untitled Mermaid `sequenceDiagram` is pasted into a dialog whose name was not edited
- **THEN** the name reads `imported-sequence`

#### Scenario: By title
- **WHEN** the pasted source has `title: Checkout flow`
- **THEN** the name reads `checkout-flow`

#### Scenario: By file
- **WHEN** the file `payments.mmd` is chosen or dropped
- **THEN** the name reads `payments`

#### Scenario: Other kinds
- **WHEN** a `flowchart`, a `C4Container`, an `architecture-beta` and a `gantt` source are pasted in turn
- **THEN** the name reads `imported-flowchart`, `imported-c4`, `imported-architecture` and `imported-gantt`

#### Scenario: The person's name is kept
- **WHEN** the person typed `billing` in the name field and then pastes another source
- **THEN** the name still reads `billing`

#### Scenario: A name the importer cannot use
- **WHEN** the dialog's name is not edited and the source is a `classDiagram`, which is not imported
- **THEN** the name reads `imported`, and nothing is created under it

### Requirement: The path of the new file is shown
Under the name field the dialog SHALL show the path the new file will get, as the import will
write it: in `diagrams/`, with `-2`, `-3` and so on when the name is taken, and with the suggested
name when the field holds nothing that can name a file.

#### Scenario: A free name
- **WHEN** the name reads `imported-sequence` and the project has no such file
- **THEN** the line under the field reads `diagrams/imported-sequence.meltemi`

#### Scenario: A taken name
- **WHEN** the project already has `diagrams/imported-sequence.meltemi` and the name reads `imported-sequence`
- **THEN** the line under the field reads `diagrams/imported-sequence-2.meltemi`, and the import writes that file

#### Scenario: A name that is no file name
- **WHEN** the person clears the name field or types only `///`
- **THEN** the line under the field shows the path of the suggested name, and the import uses it

### Requirement: A pasted source claims no file
The page SHALL give the importer the dialog's name as the name of a source that has no file, and a
file name only when a file was chosen or dropped. The sheet of a pasted source SHALL therefore
name only the format in its header comment, and its first diagram SHALL take the dialog's name as
its id when the source gives none.

#### Scenario: Pasted text
- **WHEN** an untitled `sequenceDiagram` is pasted and imported with the suggested name
- **THEN** the new file starts with `language "0.2"` and a comment that names `mermaid` and no file, and declares `diagram imported_sequence: sequence`

#### Scenario: A chosen file
- **WHEN** `payments.mmd` is chosen and imported
- **THEN** the header comment names `payments.mmd (mermaid)` and the diagram is `payments`

#### Scenario: A name that cannot be an id
- **WHEN** the name field reads `2026-plan` and an untitled source is imported
- **THEN** the file is `diagrams/2026-plan.meltemi` and its diagram's id is the one the importer's rule for names gives, `n2026_plan`

### Requirement: Preview of an import
In the complete and partial states the dialog SHALL draw the first diagram the import would
create, compiled and laid out as the canvas draws the new file, scaled to fit a frame of fixed
size, and SHALL say how many more diagrams there are. The frame SHALL say that there is no preview
when nothing can be imported, SHALL never show the picture of an older source, and SHALL say that
the preview was skipped for a source over 100,000 characters, which is still prechecked.

#### Scenario: The picture of the result
- **WHEN** the `sequenceDiagram` of two participants and four messages is pasted
- **THEN** the frame shows a picture with the two heads, the four messages and their numbers, drawn with the page's theme for new files

#### Scenario: Several diagrams
- **WHEN** a Markdown source with three diagram blocks is pasted
- **THEN** the frame shows the first diagram and reads "and 2 more"

#### Scenario: Nothing to draw
- **WHEN** the state is cannot be imported
- **THEN** the frame keeps its size and reads "No preview"

#### Scenario: An old picture never returns
- **WHEN** a flowchart whose layout is still being computed is replaced by a `classDiagram`
- **THEN** the frame reads "No preview" and does not show the flowchart when its layout arrives

#### Scenario: A very large source
- **WHEN** a source of 120,000 characters is pasted
- **THEN** the status region shows its precheck and the frame reads "Preview skipped for a large source"

### Requirement: Dropped files and mermaid.live links
A file dropped on the import dialog SHALL be read as a chosen file is. A source that is a single
`https://mermaid.live/` address whose fragment holds `pako:` or `base64:` data SHALL be replaced
by the `code` of the state it carries, decoded in the browser with no request to any origin. Data
that does not decode to such a state, or that inflates past 1 MB, SHALL leave the text as it was,
and the status region SHALL say that the link could not be read.

#### Scenario: A dropped file
- **WHEN** `payments.mmd` is dropped on the dialog
- **THEN** its text is the source, the precheck runs at once and the name reads `payments`

#### Scenario: A link from the Mermaid live editor
- **WHEN** the person pastes `https://mermaid.live/edit#pako:` followed by the data of a state whose `code` is a flowchart
- **THEN** the source becomes that flowchart, the precheck shows it, and the page made no request to another origin

#### Scenario: A link that cannot be read
- **WHEN** the pasted address's data is cut short, is not the JSON of a state, or inflates past 1 MB
- **THEN** the address stays in the source and the status region reads "This mermaid.live link could not be read. Paste the diagram's text."

#### Scenario: A dropped picture
- **WHEN** a PNG is dropped on the dialog
- **THEN** nothing is read from it and the status region says which files the dialog reads

### Requirement: Dialogs on narrow and touch screens
In a viewport 720 px wide or narrower the import and the export dialogs SHALL fill the screen in
one column, with their preview at most a third of the height and their buttons kept in view at the
bottom; the control that has focus SHALL never be hidden behind those buttons. On a device whose
primary pointer is coarse, the buttons, switches, tabs, options and fields of both dialogs SHALL
be at least 44 px tall.

#### Scenario: A phone in portrait
- **WHEN** the export dialog is opened at 390 × 844
- **THEN** it fills the screen, the preview is above the options and no taller than 281 px, **Export SVG** is visible without scrolling, and nothing scrolls sideways

#### Scenario: Focus stays in view
- **WHEN** the person moves with the keyboard to the last option of the import dialog at 390 × 844
- **THEN** that control is wholly visible above the dialog's buttons

#### Scenario: A coarse pointer
- **WHEN** the page runs where `(pointer: coarse)` matches and either dialog is open
- **THEN** every button, switch, tab, option and field of the dialog is at least 44 px tall
