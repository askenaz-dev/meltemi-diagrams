# Importar Mermaid

[English](../../import/mermaid.md)

<!-- Generado por `pnpm import:docs` a partir de packages/import/src/coverage.ts; no editar. -->

Escrito para Mermaid 11. `meltemi-diagrams import` y los comandos de VS Code informan de cada
construcción que no se convierte exactamente: las **aproximadas** conservan su significado con
otro dibujo; las **descartadas** se omiten. Una importación que descarta una construcción
esencial (un elemento, una relación, un mensaje, una entidad o una línea que no puede leer) es
`partial`.

## Común

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| front matter `title:` | `title`, y el id del diagrama | convertido |  |
| front matter `config:` | — | descartado | En un diagrama de Gantt se leen `displayMode`, `config.gantt.displayMode` y `config.gantt.topAxis`; cualquier otra opción se informa. |
| front matter `config.look: handDrawn` | `theme "sketch.light"`, o `sketch.dark` con `theme: dark` | convertido |  |
| front matter `config.theme: dark` | `theme "technical.dark"` | convertido |  |
| otro front matter | — | descartado |  |
| `%%{init: …}%%` | — | descartado |  |
| `%% text` | `// text` antes de la siguiente instrucción | convertido |  |
| `accTitle: text` | `title` | convertido |  |
| `accDescr: text`, `accDescr { … }` | `description` | convertido | Las vistas C4 no tienen descripción; allí se descarta. |
| HTML en las etiquetas (`<b>`, `<i>`) | texto sin formato | aproximado | `<br>` se convierte en un salto de línea. |
| cadenas Markdown ``"`**bold**`"`` | texto sin formato | aproximado |  |
| `fa:fa-name` en las etiquetas | el texto sin el icono | aproximado |  |
| `classDiagram` | — | descartado | `import.unsupported-diagram`. |
| `classDiagram-v2` | — | descartado | `import.unsupported-diagram`. |
| `stateDiagram` | — | descartado | `import.unsupported-diagram`. |
| `stateDiagram-v2` | — | descartado | `import.unsupported-diagram`. |
| `erDiagram` | — | descartado | `import.unsupported-diagram`. |
| `journey` | — | descartado | `import.unsupported-diagram`. |
| `pie` | — | descartado | `import.unsupported-diagram`. |
| `quadrantChart` | — | descartado | `import.unsupported-diagram`. |
| `requirementDiagram` | — | descartado | `import.unsupported-diagram`. |
| `gitGraph` | — | descartado | `import.unsupported-diagram`. |
| `mindmap` | — | descartado | `import.unsupported-diagram`. |
| `timeline` | — | descartado | `import.unsupported-diagram`. |
| `sankey-beta` | — | descartado | `import.unsupported-diagram`. |
| `sankey` | — | descartado | `import.unsupported-diagram`. |
| `xychart-beta` | — | descartado | `import.unsupported-diagram`. |
| `xychart` | — | descartado | `import.unsupported-diagram`. |
| `packet-beta` | — | descartado | `import.unsupported-diagram`. |
| `packet` | — | descartado | `import.unsupported-diagram`. |
| `radar-beta` | — | descartado | `import.unsupported-diagram`. |
| `treemap-beta` | — | descartado | `import.unsupported-diagram`. |
| `treemap` | — | descartado | `import.unsupported-diagram`. |
| `C4Deployment` | — | descartado | `import.unsupported-diagram`. |
| `zenuml` | — | descartado | `import.unsupported-diagram`. |
| `info` | — | descartado | `import.unsupported-diagram`. |
| `venn-beta` | — | descartado | `import.unsupported-diagram`. |
| `ishikawa-beta` | — | descartado | `import.unsupported-diagram`. |
| `wardley-beta` | — | descartado | `import.unsupported-diagram`. |
| `cynefin-beta` | — | descartado | `import.unsupported-diagram`. |
| `treeView-beta` | — | descartado | `import.unsupported-diagram`. |
| `eventmodeling` | — | descartado | `import.unsupported-diagram`. |
| `railroad-beta` | — | descartado | `import.unsupported-diagram`. |
| `railroad-ebnf-beta` | — | descartado | `import.unsupported-diagram`. |
| `railroad-abnf-beta` | — | descartado | `import.unsupported-diagram`. |
| `railroad-peg-beta` | — | descartado | `import.unsupported-diagram`. |
| una palabra clave de diagrama desconocida | — | descartado | `import.unsupported-diagram`. |
| un texto sin diagrama | — | descartado | `import.unsupported-diagram`. |

## flowchart

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `flowchart TB\|TD\|BT\|LR\|RL`, `graph …`, `direction` | `direction`; `layout auto` | convertido |  |
| `flowchart-elk` | un diagrama de flujo | aproximado |  |
| una cabecera mal formada | — | descartado | `import.syntax`. |
| `A[text]` | `node` | convertido |  |
| `A(text)` | `node` | convertido |  |
| `A{text}` | `decision` | convertido |  |
| `A[(text)]` | `data` | convertido |  |
| `A([text])` | `node` con `shape pill` | convertido |  |
| `A[[text]]` | `node` con `shape framed` | convertido |  |
| `A((text))` | `node` con `shape circle` | convertido |  |
| `A(((text)))` | `node` con `shape circle` | aproximado | El doble anillo no se dibuja. |
| `A>text]` | `node` con `shape flag` | convertido |  |
| `A{{text}}` | `node` con `shape hexagon` | convertido |  |
| `A[/text/]` | `node` con `shape parallelogram` | convertido |  |
| `A[\text\]` | `node` con `shape parallelogram` | aproximado | La forma reflejada no se dibuja. |
| `A[/text\]` | `node` con `shape trapezoid` | convertido |  |
| `A[\text/]` | `node` con `shape trapezoid` | aproximado | La forma reflejada no se dibuja. |
| `A@{ shape: doc }`, `document` | `node` con `shape document` | convertido |  |
| `A@{ shape: tri }`, `extract`, `triangle` | `node` con `shape triangle` | convertido |  |
| `A@{ shape: cloud }` | `node` con `shape cloud` | convertido |  |
| `A@{ shape: person }` | `node` con `shape person` | convertido |  |
| `A@{ shape: notch-pent }`, `loop-limit`, `notched-pentagon` | `node` con `shape pentagon` | aproximado | La muesca, las líneas, la pila o la etiqueta de la forma no se dibujan. |
| `A@{ shape: lin-doc }`, `lined-document` | `node` con `shape document` | aproximado | La muesca, las líneas, la pila o la etiqueta de la forma no se dibujan. |
| `A@{ shape: docs }`, `documents`, `st-doc`, `stacked-document` | `node` con `shape document` | aproximado | La muesca, las líneas, la pila o la etiqueta de la forma no se dibujan. |
| `A@{ shape: tag-doc }`, `tagged-document` | `node` con `shape document` | aproximado | La muesca, las líneas, la pila o la etiqueta de la forma no se dibujan. |
| `@{ shape: das }`, `lin-cyl`, `bow-rect` y otras formas de datos almacenados | `data` | aproximado |  |
| `@{ shape: text }`, `comment`, `brace` | `note` | aproximado |  |
| otros nombres de `@{ shape: … }` | `node` | aproximado | Los nombres de las formas clásicas se convierten como en las filas anteriores. |
| `A@{ shape: datastore }`, `data-store` | `data` | aproximado |  |
| `@{ icon, form, pos, h }` | `icon`, con `shape icon` o la forma del `form` | convertido | Se conserva cuando el proyecto tiene el paquete del icono, o para `tabler`; `pos: "t"` pone la etiqueta arriba y `h` queda entre 8 y 128. |
| `fa:fa-name` en la etiqueta de un nodo, cuando el icono se puede dibujar | el `icon` del nodo | convertido | Se conserva cuando el proyecto tiene el paquete del icono, o para `tabler`; `pos: "t"` pone la etiqueta arriba y `h` queda entre 8 y 128. |
| `@{ img, w, constraint }` | — | descartado |  |
| `subgraph id [title] … end`, anidados | `group` | convertido | Un nodo pertenece al subgrafo más interno que lo menciona. |
| `direction` dentro de un subgrafo | — | descartado |  |
| `-->`, `--->` | `->` | convertido |  |
| `---`, `-.-`, `===` | la línea `--` para `---` y `===` (con `width 3`), la línea discontinua `---` para `-.-` | convertido |  |
| `-.->` | `-->` | convertido |  |
| `==>` | `->` con `width 3` | convertido |  |
| `-->\|text\|`, `-- text -->` | la etiqueta de la relación | convertido |  |
| `--o`, `o--o` | `arrowhead circle`; `<->` con ella para `o--o` | convertido |  |
| `--x`, `x--x` | `arrowhead cross`; `<->` con ella para `x--x` | convertido |  |
| `<-->`, `<-.->`, `<==>` | `<->`, `<-->`, `<->` con `width 3` | convertido |  |
| `~~~` | — | descartado |  |
| `A e1@--> B` | `as e1` | convertido |  |
| `e1@{ animate: true }`, `animation: fast\|slow` | `animate e1 { effect flow }` | convertido |  |
| `e1@{ step: 1 }` | `animate e1 { effect trace; repeat 1 }`, con el retraso de los pasos anteriores | aproximado | Cada paso se reproduce una vez, tras los anteriores; Mermaid los repite en bucle. |
| front matter `config.flowchart.stepDuration` | la duración de cada paso | convertido |  |
| `e1@{ curve: … }` | `routing polyline` (`linear`), `orthogonal` (`step…`) o `bezier` (otras curvas) | convertido |  |
| otros atributos `e1@{ … }` | — | descartado |  |
| `A --> B --> C`, `A & B --> C` | una relación por par | convertido |  |
| `classDef name …` | `class name { … }`; `classDef default` pasa a ser `rule node`, `rule decision`, `rule data` | convertido |  |
| `class a,b name`, `a:::name` | `class name` en el bloque del elemento | convertido |  |
| `style id …` | `style id { … }` | convertido |  |
| `linkStyle 0,1 …`, `linkStyle default …` | `style e<n> { … }`, `rule relation { … }` | convertido |  |
| `linkStyle … interpolate` | `routing polyline`, `orthogonal` o `bezier`, como para `curve` | convertido |  |
| CSS distinto de `fill`, `stroke`, `color`, `stroke-width`, `stroke-dasharray` | — | descartado |  |
| `click id "https://…"`, `click id href "…"` | `url` en el bloque del nodo | convertido | Solo direcciones `http:` y `https:`; la descripción emergente o el destino del enlace se descartan, aproximado. |
| `click` con una función u otra dirección, `callback`, `call` | — | descartado |  |
| `end` sin `subgraph` | — | descartado | `import.syntax`. |
| líneas ilegibles | — | descartado | `import.syntax`, esencial; se conserva como comentario. |

## sequenceDiagram

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `participant A as Label` | `participant` | convertido |  |
| `actor A as Label` | `actor` | convertido |  |
| `participant A@{ "type": "boundary" }` | `boundary` | convertido |  |
| `participant A@{ "type": "control" }` | `control` | convertido |  |
| `participant A@{ "type": "entity" }` | `entity` | convertido |  |
| `participant A@{ "type": "database" }` | `database` | convertido |  |
| `participant A@{ "type": "collections" }` | `collections` | convertido |  |
| `participant A@{ "type": "queue" }` | `queue` | convertido |  |
| otros tipos de participante | `participant` | aproximado |  |
| `box [colour] title … end` | `group` | convertido |  |
| colores de `box` | — | descartado |  |
| `create participant B` | `create b` | convertido |  |
| `destroy B` | `destroy b` después del siguiente mensaje de B | convertido |  |
| `activate A` | `activate a` | convertido |  |
| `deactivate A` | `deactivate a` | convertido |  |
| `A->>+B`, `B-->>-A` | `activate b`, `deactivate b` | convertido |  |
| `A->>B: text` | `a -> b: "text"` | convertido |  |
| `A-->>B` | `a --> b` | convertido |  |
| `A-)B` | `a -> b { kind async }` | convertido |  |
| `A--)B` | `a --> b { kind async }` | convertido |  |
| `A->B` (sin punta) | `a -> b as m1` con `arrowhead none` | convertido |  |
| `A-->B` (sin punta) | `a --> b as m1` con `arrowhead none` | convertido |  |
| `A-xB` | `a -> b as m1` con `arrowhead cross` | convertido |  |
| `A--xB` | `a --> b as m1` con `arrowhead cross` | convertido |  |
| medias flechas `A-\|\B`, `A-\|/B`, `A-\\B`, `A-//B`, sus formas inversas y punteadas | `a -> b` o `a --> b`, de derecha a izquierda para una flecha inversa | aproximado | Se dibuja con la punta propia del mensaje; una media flecha inversa se escribe del participante de la derecha al de la izquierda. |
| conexiones centrales `A->>()B`, `A()->>B` | `arrowhead circle` o `arrowtail circle` | aproximado | Un círculo en el extremo marcado, en lugar de la punta de ese extremo. |
| `participant A@{ "type": "…", "alias": "Label" }` | `participant a "Label"`; `as` prevalece | convertido |  |
| `A<<->>B` | `a <-> b` | convertido |  |
| `A<<-->>B` | `a <--> b` | convertido |  |
| `Note left of\|right of\|over A[,B]: text` | `note … "text"` | convertido |  |
| `loop text` | `loop loop1 "text" { … }` | convertido |  |
| `alt text` | `alt alt1 "text" { … }` | convertido |  |
| `else text` | `} else "text" {` | convertido |  |
| `opt text` | `opt opt1 "text" { … }` | convertido |  |
| `par text` | `par par1 "text" { … }` | convertido |  |
| `and text` | `} and "text" {` | convertido |  |
| `critical text` | `critical critical1 "text" { … }` | convertido |  |
| `option text` | `} option "text" {` | convertido |  |
| `break text` | `break break1 "text" { … }` | convertido |  |
| `rect rgb(…) … end` | `region` con un estilo `fill` | convertido |  |
| `autonumber [start]` | `autonumber` | convertido |  |
| `autonumber start step`, valores decimales | `autonumber` con la parte entera del inicio | aproximado |  |
| `autonumber off` | — | descartado |  |
| `title text` | `title` | convertido |  |
| `link`, `links` | — | descartado |  |
| `properties`, `details` | — | descartado |  |
| `end` sin bloque | — | descartado | `import.syntax`. |
| líneas ilegibles | — | descartado | `import.syntax`, esencial; se conserva como comentario. |

## C4

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `title text` | el `title` de la vista | convertido |  |
| `Person(alias, label, …)` | `person` | convertido |  |
| `Person_Ext(alias, label, …)` | `person` con `external` | convertido |  |
| `System(alias, label, …)` | `system` | convertido |  |
| `System_Ext(alias, label, …)` | `system` con `external` | convertido |  |
| `SystemDb(alias, label, …)` | `system` | aproximado | Un sistema de base de datos se dibuja como un sistema. |
| `SystemDb_Ext(alias, label, …)` | `system` con `external` | aproximado | Un sistema de base de datos se dibuja como un sistema. |
| `SystemQueue(alias, label, …)` | `system` | aproximado | Un sistema de cola se dibuja como un sistema. |
| `SystemQueue_Ext(alias, label, …)` | `system` con `external` | aproximado | Un sistema de cola se dibuja como un sistema. |
| `Container(alias, label, …)` | `container` | convertido |  |
| `ContainerDb(alias, label, …)` | `datastore` | convertido |  |
| `ContainerQueue(alias, label, …)` | `container` | aproximado | Un contenedor de cola se dibuja como un contenedor. |
| `Container_Ext(alias, label, …)` | `container` | aproximado | Solo las personas y los sistemas se marcan como externos. |
| `ContainerDb_Ext(alias, label, …)` | `datastore` | aproximado | Solo las personas y los sistemas se marcan como externos. |
| `ContainerQueue_Ext(alias, label, …)` | `container` | aproximado | Un contenedor de cola se dibuja como un contenedor; solo las personas y los sistemas se marcan como externos. |
| `Component(alias, label, …)` | `component` | convertido |  |
| `ComponentDb(alias, label, …)` | `component` | aproximado | Un componente de base de datos se dibuja como un componente. |
| `ComponentQueue(alias, label, …)` | `component` | aproximado | Un componente de cola se dibuja como un componente. |
| `Component_Ext(alias, label, …)` | `component` | aproximado | Solo las personas y los sistemas se marcan como externos. |
| `ComponentDb_Ext(alias, label, …)` | `component` | aproximado | Un componente de base de datos se dibuja como un componente; solo las personas y los sistemas se marcan como externos. |
| `ComponentQueue_Ext(alias, label, …)` | `component` | aproximado | Un componente de cola se dibuja como un componente; solo las personas y los sistemas se marcan como externos. |
| `Boundary(alias, label) { … }` | aplanado: se conservan sus elementos | aproximado | Con `$type="system"` o `"container"` se lee como ese límite. |
| `Enterprise_Boundary(alias, label) { … }` | aplanado: se conservan sus elementos | aproximado |  |
| `System_Boundary(alias, label) { … }` | el `system` que contiene sus contenedores; el ámbito de la vista | convertido |  |
| `Container_Boundary(alias, label) { … }` | el `container` que contiene sus componentes; el ámbito de la vista | convertido | Alrededor de contenedores sin componentes se lee como el límite de su sistema (aproximado). |
| `Rel(from, to, label, techn)` | una relación del modelo con `technology` | convertido |  |
| `Rel_Back(…)`, `Rel_Back_Neighbor(…)` | la relación invertida | convertido |  |
| `Rel_U`, `Rel_D`, `Rel_L`, `Rel_R`, `Rel_Up`… `Rel_Neighbor` | una relación | aproximado | Las direcciones quedan a cargo de la disposición. |
| `BiRel(…)` y sus direcciones | dos relaciones | aproximado |  |
| `RelIndex(n, from, to, …)` | una relación | aproximado | Los números de paso no se dibujan. |
| `$descr` de una relación | — | descartado |  |
| `$tags` | — | descartado |  |
| `$sprite` | — | descartado |  |
| `$link` | — | descartado |  |
| `LAYOUT_LEFT_RIGHT()` | `direction LR` | convertido |  |
| `LAYOUT_LANDSCAPE()` | `direction LR` | convertido |  |
| `LAYOUT_TOP_DOWN()` | `direction TB` | convertido |  |
| un nivel sin su ámbito | el nivel inmediatamente superior | aproximado |  |
| diagramas dinámicos | una vista de contenedores | aproximado | Los números de paso no se dibujan. |
| personas o sistemas dentro de un límite | entidades de primer nivel | aproximado |  |
| componentes fuera de un límite de contenedor | un contenedor que los contiene | aproximado |  |
| contenedores fuera de un límite de sistema | el sistema del ámbito, o uno con el nombre del diagrama | aproximado |  |
| `Container(…)` | `container` | convertido | Fuera de un límite de sistema va al sistema del alcance o a uno con el nombre del diagrama (aproximado). |
| `Deployment_Node`, `Node`, `Node_L`, `Node_R` | — | descartado | Esencial: los diagramas de despliegue no se importan. |
| `Node(…)` | — | descartado | Esencial. |
| otras macros | — | descartado | Esencial. |
| líneas ilegibles | — | descartado | `import.syntax`, esencial. |
| `{` `}` desequilibradas | — | descartado | `import.syntax`. |
| un alias declarado dos veces | — | descartado | `import.syntax`; se conserva la primera declaración. |
| `AddElementTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddRelTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddBoundaryTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddPersonTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddSystemTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddContainerTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddComponentTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddExternalPersonTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddExternalSystemTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddExternalContainerTag(…)` | — | descartado | Solo afecta al dibujo. |
| `AddExternalComponentTag(…)` | — | descartado | Solo afecta al dibujo. |
| `UpdateElementStyle(…)` | — | descartado | Solo afecta al dibujo. |
| `UpdateRelStyle(…)` | — | descartado | Solo afecta al dibujo. |
| `UpdateBoundaryStyle(…)` | — | descartado | Solo afecta al dibujo. |
| `UpdateContainerBoundaryStyle(…)` | — | descartado | Solo afecta al dibujo. |
| `UpdateSystemBoundaryStyle(…)` | — | descartado | Solo afecta al dibujo. |
| `UpdateEnterpriseBoundaryStyle(…)` | — | descartado | Solo afecta al dibujo. |
| `UpdateLayoutConfig(…)` | — | descartado | Solo afecta al dibujo. |
| `UpdateLegendTitle(…)` | — | descartado | Solo afecta al dibujo. |
| `UpdateSkinparamsAndLegendEntry(…)` | — | descartado | Solo afecta al dibujo. |
| `SHOW_LEGEND(…)` | — | descartado | Solo afecta al dibujo. |
| `SHOW_FLOATING_LEGEND(…)` | — | descartado | Solo afecta al dibujo. |
| `LAYOUT_WITH_LEGEND(…)` | — | descartado | Solo afecta al dibujo. |
| `LAYOUT_AS_SKETCH(…)` | — | descartado | Solo afecta al dibujo. |
| `HIDE_STEREOTYPE(…)` | — | descartado | Solo afecta al dibujo. |
| `HIDE_PERSON_SPRITE(…)` | — | descartado | Solo afecta al dibujo. |
| `SHOW_PERSON_SPRITE(…)` | — | descartado | Solo afecta al dibujo. |
| `SHOW_PERSON_PORTRAIT(…)` | — | descartado | Solo afecta al dibujo. |
| `SHOW_PERSON_OUTLINE(…)` | — | descartado | Solo afecta al dibujo. |
| `SHOW_ELEMENT_DESCRIPTIONS(…)` | — | descartado | Solo afecta al dibujo. |
| `SHOW_INDEX(…)` | — | descartado | Solo afecta al dibujo. |
| `HIDE_LEGEND(…)` | — | descartado | Solo afecta al dibujo. |
| `SetDefaultLegendEntries(…)` | — | descartado | Solo afecta al dibujo. |
| `Lay_U(…)` | — | descartado | Solo afecta al dibujo. |
| `Lay_Up(…)` | — | descartado | Solo afecta al dibujo. |
| `Lay_D(…)` | — | descartado | Solo afecta al dibujo. |
| `Lay_Down(…)` | — | descartado | Solo afecta al dibujo. |
| `Lay_L(…)` | — | descartado | Solo afecta al dibujo. |
| `Lay_Left(…)` | — | descartado | Solo afecta al dibujo. |
| `Lay_R(…)` | — | descartado | Solo afecta al dibujo. |
| `Lay_Right(…)` | — | descartado | Solo afecta al dibujo. |
| `Lay_Distance(…)` | — | descartado | Solo afecta al dibujo. |
| `increment(…)` | — | descartado | Solo afecta al dibujo. |
| `setIndex(…)` | — | descartado | Solo afecta al dibujo. |

## architecture-beta

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `group id(icon)[Label] [in parent]` | `group` con un estilo `icon` | convertido |  |
| `service id(icon)[Label] [in group]` | `node` con un estilo `icon` | convertido |  |
| `align row\|column a b …` | `row a, b` o `column a, b` en `placement` | convertido |  |
| `junction id [in group]` | un `node` sin texto | aproximado |  |
| `cloud`, `database`, `disk`, `internet`, `server`, `pack:name` | `tabler:cloud`, `tabler:database`, `tabler:device-floppy`, `tabler:world`, `tabler:server`; `pack:name` cuando el proyecto tiene el paquete | convertido | Los iconos de paquetes que el proyecto no tiene se descartan. |
| `a:R -- L:b` | la línea con nombre `a -- b` con su ruta | convertido |  |
| `a:R --> L:b`, `a:R <-- L:b` | una relación en el sentido de la flecha | convertido |  |
| `a:R <--> L:b` | `a <-> b` | convertido |  |
| los lados `L`, `R`, `T`, `B` | `route e<n> from a.east to b.west` | convertido | Las posiciones quedan a cargo de ELK; los lados se conservan como puertos. |
| `a{group}:R -- L:b` | una relación desde el grupo de `a` | convertido |  |
| `in` que nombra algo que no es un grupo | — | descartado |  |
| `in` que nombra algo que no es un grupo | — | descartado |  |
| `in` que nombra algo que no es un grupo | — | descartado |  |
| `title text` | `title` | convertido |  |
| líneas ilegibles | — | descartado | `import.syntax`, esencial. |

## kanban

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `kanban` | `preset board` y un grupo `board` con `layout row`; `layout auto` | convertido |  |
| una columna `id[Title]`, `[Title]` o `Title` | un grupo con `layout column` | convertido |  |
| una tarea con sangría bajo su columna | `sticky` | convertido |  |
| `@{ ticket, assigned, priority }` | la `description` de la nota, y `url` para el ticket | aproximado | Los valores presentes, unidos por ` · ` en este orden; la dirección del ticket sale de `config.kanban.ticketBaseUrl`. |
| front matter `config.kanban.ticketBaseUrl` | la dirección de cada ticket | convertido |  |
| otros campos de una tarea | — | descartado |  |
| líneas ilegibles | — | descartado | `import.syntax`, esencial; se conserva como comentario. |

## swimlane-beta

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `swimlane-beta [direction]` y sus carriles `subgraph` | un diagrama de flujo cuyos carriles son grupos | aproximado | Los carriles son grupos en el flujo, no franjas que cruzan la hoja. |

## agentflow

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `flow id["Title"] … end`, anidados | un grupo | convertido |  |
| `global … end` | nodos fuera de todo grupo | convertido |  |
| `@{ shape: task }` | `node` | convertido |  |
| `@{ shape: decision }` | `decision` | convertido |  |
| `@{ shape: tool }` | `node` con `shape framed` | convertido |  |
| `@{ shape: input }` | `node` con `shape parallelogram` | convertido |  |
| `@{ shape: action }` | `node` con `shape hexagon` | convertido |  |
| `@{ shape: refdoc }` | `node` con `shape document` | aproximado |  |
| `@{ description }` | `description` | convertido |  |
| `@{ view, model, instruction, … }` | — | descartado | Se informa una vez por elemento. |
| líneas `connector` | — | descartado |  |

## usecase-beta

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `direction TB\|TD\|BT\|LR\|RL` | `direction`; `layout auto` | convertido |  |
| `actor A`, `actor A("Name")` | `node` con `shape person` | convertido |  |
| `id("text")`, `"text"`, un extremo no declarado | `node` con `shape ellipse` | convertido |  |
| `id[text]` | `node` | convertido |  |
| `systemBoundary … end` | un grupo | convertido |  |
| `end` sin un límite | — | descartado | `import.syntax`. |
| `note for x "text"` | `note`, unida con `---` | convertido |  |
| `<<stereotype>>` | `description "«stereotype»"` | aproximado |  |
| `-->`, `<--`, `--`, `--o`, `o--`, `--x`, `x--`, `--\|>`, etiquetas y `e1@` | relaciones con `arrowhead` o `arrowtail` en el extremo marcado | convertido |  |
| `A ..> : include B` | `A --> B: "«include»"` | convertido |  |
| `A ..> : extend B` | `A --> B: "«extend»"` | convertido |  |
| `e1@{ animate: true }`, `animation: fast\|slow` | `animate e1 { effect flow }` | convertido |  |
| otros campos de una relación | — | descartado |  |
| `classDef`, `class`, `:::name` | `class` | convertido |  |
| `style id …` | `style` | convertido |  |
| `actor A@{ … }` | — | descartado |  |
| tablas JSON | — | descartado |  |
| líneas ilegibles | — | descartado | `import.syntax`, esencial; se conserva como comentario. |

## block-beta

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `columns n` | una cuadrícula de celdas de 168 × 84 | convertido |  |
| `a` | `box` con `place` y `size` | convertido |  |
| `a[text]` | `shape rectangle` | convertido |  |
| `a(text)` | `shape rounded` | convertido |  |
| `a{text}` | `shape diamond` | convertido |  |
| `a[(text)]` | `shape cylinder` | convertido |  |
| `a([text])` | `shape pill` | convertido |  |
| `a[[text]]` | `shape framed` | convertido |  |
| `a((text))` | `shape circle` | convertido |  |
| `a(((text)))` | `shape circle` | aproximado | El doble anillo no se dibuja. |
| `a>text]` | `shape flag` | convertido |  |
| `a{{text}}` | `shape hexagon` | convertido |  |
| `a[/text/]` | `shape parallelogram` | convertido |  |
| `a[\text\]` | `shape parallelogram` | aproximado | La forma reflejada no se dibuja. |
| `a[/text\]` | `shape trapezoid` | convertido |  |
| `a[\text/]` | `shape trapezoid` | aproximado | La forma reflejada no se dibuja. |
| `a:2` | una caja que ocupa dos celdas | convertido |  |
| `space`, `space:n` | celdas vacías | convertido |  |
| `block:id:n … end` | un `group ""` sin título con sus propias columnas | convertido |  |
| `a<["text"]>(right)` | `shape arrow` | convertido |  |
| `a<["text"]>(left)`, `(up)`, `(down)`, `(x)`, `(y)` | `shape arrow`, apuntando a la derecha | aproximado |  |
| `a --> b`, `a -- text --> b` | relaciones | convertido |  |
| `classDef` | `class` | convertido |  |
| `class a name` | la clase en el bloque de la caja | convertido |  |
| `style a …` | `style a { … }` | convertido |  |
| otras propiedades CSS | — | descartado |  |
| `end` sin `block` | — | descartado | `import.syntax`. |
| elementos ilegibles | — | descartado | `import.syntax`, esencial. |

## gantt

| Origen | Meltemi | Estado | Notas |
| --- | --- | --- | --- |
| `title text` | `title` | convertido | Un `title` prevalece sobre el `title` del front matter, que prevalece sobre `accTitle`. |
| `dateFormat YYYY-MM-DD` | fechas escritas en ISO 8601 | convertido | Se lee cada token de dayjs que Mermaid documenta. La hora solo se escribe cuando no es medianoche. |
| `Z`, `ZZ`, `X` o `x` en `dateFormat` | fechas sin zona | aproximado | Las fechas de Meltemi no tienen zona horaria: la zona se descarta y una marca de tiempo Unix se lee como UTC. |
| `S`, `SS`, `SSS` o `x` con una fracción de segundo | fechas exactas al segundo | aproximado |  |
| un `dateFormat` sin año, como `HH:mm` | fechas en el día de la importación | aproximado | Lo que el formato omite sale del día de la importación (`ImportOptions.today`, por defecto el día de la máquina). |
| `axisFormat %d %b` | `axisFormat "%d %b"` | convertido | `%c`, `%x` y `%X` se escriben en sus formas de d3. |
| `%L`, `%Z` y otras directivas que Meltemi no tiene | el formato del eje sin ellas | aproximado |  |
| `tickInterval 1week` | `ticks 1w` | convertido |  |
| `tickInterval 100millisecond` | `ticks 1s` | aproximado |  |
| un `tickInterval` que no es `<n><unit>` | — | descartado |  |
| `weekday monday` | `weekStart monday` | convertido | `weekStart sunday`, el valor predeterminado de Mermaid, se escribe cuando las marcas son de semanas y no hay `weekday`. |
| `excludes weekends`, `excludes sunday`, `excludes 2026-12-25` | `exclude weekends`, `exclude sunday`, `exclude 2026-12-25` | convertido |  |
| un valor de `excludes` que no es un día de la semana, `weekends` ni una fecha | — | descartado |  |
| `weekend friday` | `exclude friday, saturday` en lugar de `weekends` | convertido |  |
| `includes 2026-06-06` | `include 2026-06-06` | convertido | Una fecha que nada excluye ya es hábil y no se escribe. |
| un valor de `includes` que no es una fecha | — | descartado |  |
| sin `todayMarker` | `today` | convertido | Mermaid dibuja la línea salvo con `todayMarker off`. |
| `todayMarker off` | sin `today` | convertido |  |
| `todayMarker stroke-width:5px,stroke:#0f0` | `today` | aproximado |  |
| `inclusiveEndDates` | fechas finales escritas tal cual | convertido |  |
| `topAxis`, `config.gantt.topAxis: true` | `axis both` | convertido |  |
| `displayMode: compact`, `config.gantt.displayMode: compact` | `display compact` | convertido |  |
| `section name` | `section <id> "name"` | convertido | Las tareas anteriores a la primera sección quedan en el nivel superior del diagrama. |
| `name : id, start, end` | `task id "name" from … for …` | convertido | Sin id, una tarea es `task<n>`; sin inicio, sigue a la tarea anterior. |
| una fecha de inicio en el `dateFormat` | `from <date>` | convertido |  |
| `after a b` | `after a, b` | convertido |  |
| `after` o `until` que nombra una tarea que el diagrama no tiene, o que cierra un bucle | — | descartado | La tarea sigue a la tarea anterior. |
| `after` o `until` que nombra una tarea `vert` | la fecha que dibuja Mermaid | aproximado |  |
| `until a b` | `until a, b` | convertido |  |
| una fecha final | `to` el último día | convertido | La fecha final de Mermaid es exclusiva: `to` es el día anterior, o la propia fecha con `inclusiveEndDates`. |
| `5d`, `1.5h`, `30m`, `10s`, `2w` | `for 5d`, `for 1.5h`, `for 30min`, `for 10s`, `for 2w` | convertido | Con días de la semana excluidos, una semana se escribe `7n d`, que es como la cuenta Mermaid. |
| `1500ms` | `for 2s` | aproximado | Una fracción de segundo se redondea hacia arriba. |
| `1M`, `1y` | `for <n>d`, los días que dibuja Mermaid | aproximado |  |
| una duración ilegible, cero o demasiado larga, o un final anterior al inicio | sin final: la tarea dura un día | aproximado |  |
| una tarea sin nada tras lo que empezar | `from` el día de la importación | aproximado |  |
| una tarea que Meltemi fecha de otro modo | las dos fechas en el hallazgo | aproximado | Se informa una vez por tarea, con las dos fechas. Un inicio en un día excluido se escribe como el siguiente día hábil. |
| `done`, `active`, `crit` | `done`, `active`, `critical` | convertido | Una tarea en curso y hecha a la vez se dibuja en curso, como hace Mermaid. |
| la etiqueta `milestone` | `milestone`, en la mitad de su intervalo | convertido |  |
| un hito después de una tarea, con duración | `milestone … after` | aproximado |  |
| la etiqueta `vert` | `marker … at` | convertido | `marker … after` cuando está donde termina una tarea, `at` en otro caso. |
| `crit`, `done` o `active` en una tarea `vert` | una marca sin estado | aproximado |  |
| `click id href "url"` | `url "…"` en el bloque de la tarea | convertido |  |
| `click id call callback(args)` | — | descartado | También se descartan un `click` sobre algo que no es una tarea y un enlace que no es http, https, mailto ni relativo. |
| una fecha de inicio que no se puede leer | — | descartado | `import.syntax`, esencial; la tarea se escribe sin su inicio. |
| líneas ilegibles | — | descartado | `import.syntax`, esencial; se conserva como comentario. |
