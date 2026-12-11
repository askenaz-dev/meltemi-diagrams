# Spec Delta

## MODIFIED Requirements

### Requirement: Same requests as the CLI
The page's export dialog SHALL build the same `ExportRequest`s as the CLI and the editor, for the
open diagram or a story of the file: format, theme, font policy, static or animated, instant,
scenario, scale, size, background (`transparent`, a colour or a token), link, embed, autoplay,
loop, frames per second and duration, with the CLI's defaults wherever the person chose nothing
and the dialog remembers nothing ("Remembered export options"); the one field it adds beyond the
CLI's, `branding: "none"`, SHALL be sent only by a person entitled to it who asked for it
("Exports without the branding"). It SHALL produce them with the same `produceExport`, so texts,
pictures and frames match the CLI's for the same source. It SHALL list the export profiles of the
file and run each one as `meltemi-diagrams export --profile` would, the output named as the
profile says. Problems SHALL be shown with the CLI's wording, and an export SHALL wait until every
font and icon it reads has been fetched.

#### Scenario: Same SVG
- **WHEN** the `flow` template's diagram is exported as SVG with embedded fonts in the page and with `meltemi-diagrams export`
- **THEN** both SVG texts are identical

#### Scenario: Profile
- **WHEN** the person runs the `purchase` template's `sheet` profile
- **THEN** the page produces the PDF the profile describes, named as the profile names it

#### Scenario: No branding field without the choice
- **WHEN** an entitled person exports with the **Meltemi branding** switch on, and a person who is not entitled exports anything
- **THEN** the requests have no `branding` field and the SVGs equal the CLI's for the same source

### Requirement: Exports without the branding
The export dialog SHALL show a switch **Meltemi branding** under its preview, for every format and
target, on each time the dialog opens, with a hint saying what turning it off leaves out (the
strip at the foot of the sheet: the Meltemi mark, the wordmark and the title) and that the
catalog's pictures follow. The switch SHALL work when the page's session is a cookie session whose
answer says `user.entitlements.unbranded` is `true`, and in a local workspace (a session answer
with `mode: "local-single-user"`). Turned off, the request SHALL carry `branding: "none"` and the
export SHALL be laid out with the frame override of `flow-svg-export` ("Styles and themes"): no
`frame` group and no mark gradient in the SVG, in the PNG and PDF pictures, in every view the HTML
player bundles and in every frame of a GIF, WebM or MP4, with the theme's other tokens unchanged;
the preview SHALL follow the switch; the status line after the download SHALL add "Without the
Meltemi branding." after the download's message; and the catalog downloaded from the same dialog
SHALL be built with the same override for its pictures, its footer "Built with Meltemi Diagrams
<version>" and its generator meta unchanged. For every other session the switch SHALL be shown on
and locked, with a lock mark and one line that says how the permission is obtained: for a cookie
session whose answer carries `support`, "Donate to export without the Meltemi branding", with a
link to `support.url` opening in a new tab and a hint that a donation made with the GitHub account
linked to this one is recognised when the account panel is opened; for a cookie session without
`support`, that an administrator of the service grants it; for anybody who is not signed in, a
link to sign in, the same navigation the header offers. A locked switch SHALL NOT change, and no
request made while it is locked SHALL carry `branding`. The file's profiles SHALL be unaffected by
the switch, and a published catalog SHALL be built without the override. The words SHALL be in the
interface language.

#### Scenario: An entitled person exports an SVG without the strip
- **WHEN** a person whose session answer carries `user.entitlements: { "unbranded": true }` turns the switch off and exports the `flow` template's diagram as SVG
- **THEN** the downloaded SVG has no `<g data-role="frame">`, no `meltemi-wind` gradient, the same `width` as the branded one and a `height` 44 px smaller, the same fonts and background, and the status line reads "Downloaded flow.svg. Without the Meltemi branding."

#### Scenario: The hint under the box
- **WHEN** the entitled person opens the dialog
- **THEN** under the switch a hint reads "Off leaves out the strip at the foot of the sheet: the Meltemi mark, the wordmark and the title; the catalog's pictures follow."

#### Scenario: The preview follows the switch
- **WHEN** the entitled person turns the switch off
- **THEN** the preview is redrawn without the strip, and the size under it is 44 px less in height

#### Scenario: Every format
- **WHEN** the same person exports the `purchase` template's story as an HTML player and as a GIF with the switch off
- **THEN** no view embedded in the player holds a `frame` group, and the first GIF frame has the height of the unframed scene

#### Scenario: The catalog from the dialog
- **WHEN** the entitled person turns the switch off and exports the catalog from the dialog
- **THEN** no picture of the downloaded catalog holds a `frame` group or a `meltemi-wind` gradient, and the page's footer still reads "Built with Meltemi Diagrams <version>." with its generator meta

#### Scenario: Unchecked at each opening
- **WHEN** the person exported with the switch off, closes the dialog and opens it again
- **THEN** the switch is on again, so exporting without the branding is not chosen, and the next export carries the branding

#### Scenario: A local workspace
- **WHEN** the page is served by the local entry point, whose session answer has `mode: "local-single-user"`, and the person turns the switch off and exports an SVG
- **THEN** the switch is not locked, the SVG has no `frame` group, and the status line ends with "Without the Meltemi branding."

#### Scenario: Nothing on a static server
- **WHEN** the page is served by the playground suite's static server, whose `/api/session` answers `{ "user": null }`
- **THEN** nothing can be turned off: the switch is shown on with a lock mark, cannot be turned by pointer or keyboard, the line under it reads "Sign in with an account that may export without the branding." with the link the header's sign-in has, and the SVG carries the strip

#### Scenario: Nothing for a plain person
- **WHEN** a signed-in person whose session answer carries `user.entitlements: { "unbranded": false }` and no `support`, or a `user` with no `entitlements`, opens the export dialog
- **THEN** nothing can be turned off: the switch is locked, the line under it reads "An administrator of this service grants exports without the branding." with no link, and the SVG carries the strip

#### Scenario: A hostile answer entitles nobody
- **WHEN** `/api/session` answers a `user` whose `entitlements` is `{ "unbranded": "yes" }` or a string
- **THEN** the page treats the person as not entitled, the switch is locked, and no request carries `branding`

#### Scenario: A locked switch sends nothing
- **WHEN** the switch is locked and its state is changed from the browser's tools before an export
- **THEN** the request has no `branding` field and the SVG carries the strip

#### Scenario: Profiles keep the branding
- **WHEN** the entitled person turns the switch off and runs the file's `sheet` profile from the dialog
- **THEN** the profile's output carries the strip its theme gives, as `meltemi-diagrams export --profile sheet` writes it

#### Scenario: In Spanish
- **WHEN** the interface language is Spanish and the entitled person opens the dialog
- **THEN** the switch reads "Marca de Meltemi", its hint "Apagada omite la franja al pie de la hoja: la marca de Meltemi, el nombre y el título; las imágenes del catálogo la siguen.", the status line after an unbranded download ends with "Sin la marca de Meltemi.", and the locked lines read "Inicia sesión con una cuenta que pueda exportar sin la marca." and "Un administrador de este servicio concede exportar sin la marca."

#### Scenario: The donation line
- **WHEN** a signed-in person whose session answer carries `"unbranded": false` and `"support": { "url": "https://github.com/sponsors/askenaz" }` opens the dialog
- **THEN** the switch is locked and the line under it reads "Donate to export without the Meltemi branding" linking that address with `target="_blank"` and `rel="noopener"`, and the SVG carries the strip; in Spanish the line reads "Dona para exportar sin la marca de Meltemi"

#### Scenario: A hostile support address
- **WHEN** `/api/session` answers `"support": { "url": "javascript:alert(1)" }` or a `support` that is not an object with an `https:` URL
- **THEN** the page shows no link, and the locked switch's line is the one of a service without `support`

## ADDED Requirements

### Requirement: Export dialog layout
The export dialog SHALL have two areas side by side: one with a preview of the picture, the
output's size, the **Meltemi branding** switch and the language; the other with one of three
views chosen by tabs: **This diagram** (what to export, the format and its options), **Profiles**
(offered only when the file has export profiles) and **Catalog**. The language and the switch
SHALL apply to the three views.

#### Scenario: A file with profiles
- **WHEN** the dialog opens on the `purchase` template, which has the `sheet` profile
- **THEN** it shows the tabs **This diagram**, **Profiles** and **Catalog**, the first one chosen, and the preview and the options are both visible without scrolling at 1280 × 800

#### Scenario: A file without profiles
- **WHEN** the dialog opens on a file with no `export` profile
- **THEN** only **This diagram** and **Catalog** are offered

#### Scenario: Tabs by keyboard
- **WHEN** focus is on a tab and the right arrow is pressed
- **THEN** the next view is shown and its tab has focus, and the preview, the language and the switch stay where they were

#### Scenario: A file that cannot be drawn
- **WHEN** the open file has no diagram or story that can be drawn
- **THEN** the dialog does not open and the status line says there is nothing to draw, as before

### Requirement: The export button names its work
The dialog's main button SHALL name what it does with the chosen format: **Export** followed by
the format for a picture or a page, **Record** followed by it for a video. It SHALL be offered in
the **This diagram** view only; the other two views SHALL offer **Close** and the buttons of
their own rows.

#### Scenario: The button follows the format
- **WHEN** the format goes from SVG to MP4 and then to HTML
- **THEN** the main button reads **Export SVG**, **Record MP4** and **Export HTML**

#### Scenario: The other views
- **WHEN** **Profiles** or **Catalog** is shown
- **THEN** the dialog offers **Close** and no main button, and each profile and the catalog keep their own **Export** button

#### Scenario: A format that cannot be made
- **WHEN** the chosen format is unavailable in this browser
- **THEN** the main button still names it and is unavailable, with the reason in view

### Requirement: Export preview
The preview SHALL show the picture the chosen target would be exported as with the chosen theme,
background, scenario, instant and branding, drawn by the same `produceExport` as the export and
shown as an image, never as markup of the page. It SHALL be redrawn within 150 ms of a change,
keep its frame's size while it changes, and give under it the output's size in pixels in tabular
figures. When the picture cannot be drawn, the frame SHALL show the problem in the export's words.

#### Scenario: A theme is chosen
- **WHEN** the person picks the theme `editorial.dark` for the `flow` template's diagram
- **THEN** the preview shows the diagram on that theme's background within 150 ms, in a frame of the size it had

#### Scenario: The size of a PNG
- **WHEN** a 480 × 300 diagram is previewed with the format PNG and the scale 2
- **THEN** the line under the preview reads "960 × 600 px"

#### Scenario: Page and video formats
- **WHEN** the format is HTML, GIF, WebM or MP4
- **THEN** the preview shows the target's picture at its start, and for a video the line under it gives the frame's size, the rate and the duration the export will take

#### Scenario: A value the export refuses
- **WHEN** the instant reads `soon`
- **THEN** the frame keeps its size and shows the problem the export would report for that instant, and no picture of an older request

#### Scenario: Nothing leaves the page
- **WHEN** the preview is drawn for a diagram with icons and fonts of the project
- **THEN** it is an image made from the export's own SVG, and the page made no request to another origin

### Requirement: Formats in groups
The format SHALL be chosen in one group of options labelled **Picture** (SVG, PNG, PDF), **Page**
(HTML) and **Video** (GIF, WebM, MP4), one chosen at a time and moved through with the arrow keys.
A format that the target or the browser does not allow SHALL stay listed and marked unavailable;
when it is chosen, the reason SHALL be shown beside the group and the main button SHALL be
unavailable.

#### Scenario: Seven formats, three labels
- **WHEN** the dialog opens on a diagram
- **THEN** the group lists SVG, PNG and PDF under **Picture**, HTML under **Page** and GIF, WebM and MP4 under **Video**, with SVG chosen unless another format is remembered

#### Scenario: By keyboard
- **WHEN** focus is on SVG and the right arrow is pressed three times
- **THEN** HTML is chosen and the options of the HTML player are shown

#### Scenario: A video the browser cannot make
- **WHEN** MP4 is chosen in a browser without an H.264 encoder
- **THEN** MP4 stays listed, the reason and the command line that makes the file are shown beside the group, and **Record MP4** is unavailable

#### Scenario: Every story
- **WHEN** the target is **Every story (2)**
- **THEN** HTML is chosen, and the other six formats are marked unavailable with the reason that every story goes into one HTML player

### Requirement: Less used options
The options a format takes SHALL be laid out in two columns. Instant, Link, Size and Frames per
second SHALL sit in a disclosure **More options**, closed at first, whose label SHALL say how many
of them hold a value (**More options · 1 changed**); the other options SHALL stay in view. An
export refused because of an option inside the disclosure SHALL open it and move focus to that
option, with the problem beside it.

#### Scenario: Closed at first
- **WHEN** the dialog opens on a diagram with the format SVG
- **THEN** Theme, Fonts, Effects and Background are in view in two columns, and **More options** is closed and holds Instant and Link

#### Scenario: The count of what was set
- **WHEN** the person opens **More options**, types `1.5s` as the instant and closes it
- **THEN** the disclosure reads **More options · 1 changed**

#### Scenario: A hidden option that is wrong
- **WHEN** the link reads `javascript:alert(1)`, the disclosure is closed and the person presses **Export SVG**
- **THEN** nothing is exported, the disclosure opens, focus is on the Link field, and the CLI's wording for a refused link is shown beside it

#### Scenario: Options a format does not take
- **WHEN** the format is PNG
- **THEN** the disclosure holds Instant and Size, and neither Link nor Frames per second is offered

### Requirement: Background choices
The background SHALL be chosen among **The theme's**, **Transparent** and **Custom**; the last
SHALL reveal the field that takes a colour or a token of the theme, as the CLI's `--background`
does. The preview SHALL follow the choice.

#### Scenario: Transparent
- **WHEN** **Transparent** is chosen for a PNG
- **THEN** the request's background is `transparent` and the preview shows the picture over a checkered ground

#### Scenario: A token
- **WHEN** **Custom** is chosen and `surface` is typed
- **THEN** the request's background is the token `surface` and the preview is drawn with it

#### Scenario: A colour that is not one
- **WHEN** **Custom** holds `#12` and the export is tried
- **THEN** nothing is exported and the CLI's wording for a refused background is shown beside the field

### Requirement: Copy the picture
For a diagram or a story with a picture format chosen, the dialog SHALL offer **Copy image**,
which puts on the clipboard the PNG the dialog's options give, at its scale, and says "Copied the
picture." in the status line. Where the browser cannot write images to the clipboard the action
SHALL NOT be offered. When the browser refuses the write, the dialog SHALL stay open and say that
the picture could not be copied and that the main button downloads it.

#### Scenario: Copied
- **WHEN** the person presses **Copy image** for a 480 × 300 diagram at the scale 2
- **THEN** the clipboard holds one `image/png` of 960 × 600 with the chosen theme, background and branding, and the status line reads "Copied the picture."

#### Scenario: Not for pages and videos
- **WHEN** the format is HTML or MP4
- **THEN** **Copy image** is not offered

#### Scenario: The browser refuses
- **WHEN** the clipboard write is rejected
- **THEN** the dialog stays open and reads "The picture could not be copied. Export SVG downloads it.", naming the main button as it reads

### Requirement: Remembered export options
The dialog SHALL open with the format, the font policy, the scale, the motion choice, the player's
options and the state of **More options** it had when it last exported in this browser. It SHALL
NOT remember the target, the theme, the language, the scenario, the instant, the size, the
background, the link, the duration or the branding switch. What opens the dialog with a format of
its own SHALL win over what is remembered, and a remembered value that is not valid SHALL be
ignored.

#### Scenario: The last format returns
- **WHEN** the person exports a PNG at the scale 3, closes the dialog and opens it on another file
- **THEN** PNG and the scale 3 are chosen, and the theme, the background and the branding switch are at their defaults

#### Scenario: The timeline asks for HTML
- **WHEN** PNG is remembered and the story timeline's **Export HTML** opens the dialog
- **THEN** HTML is chosen with the timeline's story

#### Scenario: A stored value that is not valid
- **WHEN** the browser's stored options hold the format `bmp` and the scale `99`
- **THEN** the dialog opens with SVG and the scale 2, and writes nothing until an export is made
