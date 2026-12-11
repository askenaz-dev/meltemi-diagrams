import { list, plural } from "@meltemi/diagrams-i18n";
import { accountPanel } from "./account-panel-es.js";
import { cloud } from "./cloud-es.js";
import { explorer } from "./explorer-es.js";
import { presence } from "./cloud-presence-es.js";
import { viewing } from "./cloud-view-es.js";
import type { en } from "./en.js";

const counts = (errors: number, warnings: number) =>
  `${errors} ${plural("es", errors, { one: "error", other: "errores" })}, ${warnings} ${plural("es", warnings, { one: "advertencia", other: "advertencias" })}`;

/** The playground's words in Spanish, entry for entry as in `en.ts`. */
export const es: typeof en = {
  page: {
    title: "Meltemi Diagrams",
    description:
      "Meltemi Diagrams: escribe diagramas como código, ajústalos en un lienzo y expórtalos, en tu navegador. Sin necesidad de cuenta.",
    loading: "Cargando Meltemi Diagrams…",
    failed: (reason) => `Meltemi Diagrams no pudo iniciarse: ${reason}`,
    templatesUnreadable: (status) => `No se pudieron leer las plantillas (${status}).`,
  },

  keys: {
    undo: "Ctrl+Z",
    redo: "Ctrl+Mayús+Z",
    format: "Mayús+Alt+F",
    explorer: "Ctrl+B",
    code: "Ctrl+J",
    inspector: "Ctrl+Alt+B",
  },
  header: {
    tag: "Web",
    actions: "Meltemi Diagrams",
    open: "Abrir",
    openTitle: "Abrir archivos o el .zip de un proyecto",
    import: "Importar",
    importTitle: "Importar Mermaid o PlantUML",
    undo: "Deshacer",
    redo: "Rehacer",
    format: "Dar formato al archivo",
    share: "Compartir",
    shareTitle: "Copiar un enlace al proyecto",
    export: "Exportar",
    exportTitle: "Exportar imágenes, reproductores y videos",
    download: "Descargar",
    themeToDark: "Cambiar al tema oscuro",
    themeToLight: "Cambiar al tema claro",
    about: "Acerca de Meltemi Diagrams",
    more: "Más",
    views: "Vista",
    code: "Código",
    canvas: "Lienzo",
  },

  language: {
    menu: "Idioma",
    button: (name) => `Idioma: ${name}`,
    auto: "Automático",
    autoDetail: (browser) => `Sigue al navegador: ${browser === "es" ? "español" : "inglés"}`,
    unavailable:
      "No se puede cambiar el idioma: este navegador no guarda el proyecto ni los ajustes entre visitas. Descarga el proyecto para conservarlo.",
    confirmTitle: "¿Cambiar el idioma?",
    confirmMessage: (images) =>
      `La página se vuelve a cargar en el nuevo idioma. El navegador no guarda las imágenes grandes, así que tendrás que volver a agregar ${list("es", images)}.`,
    confirm: "Cambiar el idioma",
  },

  account: {
    signIn: "Iniciar sesión",
    signInTitle: "Inicia sesión con tu cuenta de Meltemi",
    button: (name) => `Cuenta: ${name}`,
    menu: "Cuenta",
    account: "Ajustes de Diagrams",
    meltemiAccount: "Cuenta Meltemi",
    tokens: "Tokens de API",
    administration: "Administración",
    administrationInvitation: "Invitación a administrar",
    signOut: "Cerrar sesión",
  },

  localWorkspace: {
    label: "Espacio de trabajo local",
    setUpAgent: "Configurar mi agente",
    intro:
      "Pega este prompt en Claude Code o Codex en este equipo. Instala el plugin de Meltemi y conecta su MCP al proyecto que tienes abierto.",
    activation:
      "Tu agente verifica que sus herramientas estén activas. Si el cliente necesita recargarse o abrir otra sesión, te entrega la continuación para este proyecto.",
    promptLabel: "Prompt de configuración del agente",
    copy: "Copiar prompt",
    copied: "Se copió el prompt de configuración del agente.",
    select: "Selecciona el prompt y cópialo.",
    openProject: "Abre un proyecto del espacio de trabajo antes de configurar tu agente.",
    prompt: (instructions, id, url) =>
      `Instala el plugin de Meltemi Diagrams y configura su MCP local siguiendo ${instructions}. Meltemi ya corre en este equipo sin autenticación. Usa el proyecto ${id} (${url}). Verifica que el plugin y sus herramientas MCP nativas estén activos y después diagrama conmigo en ese proyecto. Conserva la configuración ajena del cliente y entrega la continuación exacta si la activación requiere recargar o abrir otra sesión.`,
    connecting: "Conectando al espacio de trabajo local…",
    connected: "Guardado en el espacio de trabajo local",
    gone: "Eliminado del espacio de trabajo local",
    synced: "Conectado de nuevo: tus cambios están guardados localmente.",
    projects: "Proyectos del espacio de trabajo",
    noProjects:
      "Aún no hay proyectos en el espacio de trabajo. Crea uno o guarda el proyecto abierto.",
    save: "Guardar en el espacio de trabajo local",
    saveLabel: "Nombre del proyecto",
    saving: (name) => `Guardando ${name} en el espacio de trabajo local…`,
    saved: (name) => `Se guardó ${name} en el espacio de trabajo local.`,
    inWorkspace: "En el espacio de trabajo local",
    inWorkspaceHint: "Guardado en este equipo y compartido con tus agentes conectados.",
    about: (version) =>
      `**Meltemi Diagrams ${version}** corre en este equipo. El navegador y tus agentes conectados editan los mismos proyectos en el espacio de trabajo local. Docker conserva sus fuentes, versiones y activos entre reinicios. No necesitas cuenta de Meltemi ni un servicio externo de identidad.\n\nMeltemi Diagrams es MIT. Los componentes incluidos conservan sus propias licencias, listadas a continuación.`,
  },

  tokens: {
    title: "Tokens de API",
    intro:
      "Un token permite que la línea de comandos y tus scripts actúen como tú. Guárdalo con el mismo cuidado que una contraseña; puedes revocarlo aquí cuando quieras.",
    loading: "Cargando tus tokens…",
    listLabel: "Tus tokens",
    none: "Todavía no tienes tokens de API.",
    count: (held, most) => `${held} de ${most} tokens`,
    createdAt: (when) => `Creado el ${when}`,
    lastUsedAt: (when) => `Último uso: ${when}`,
    neverUsed: "Nunca se ha usado",
    revoke: "Revocar",
    revokeToken: (name) => `Revocar el token ${name}`,
    revokeTitle: "¿Revocar el token?",
    revokeMessage: (name) =>
      `Todo lo que use el token ${name} dejará de funcionar al instante. No se puede deshacer.`,
    revokeConfirm: "Revocar el token",
    revoked: (name) => `Se revocó el token ${name}.`,
    alreadyGone: "Ese token ya estaba revocado.",
    createTitle: "Crear un token",
    name: "Nombre",
    nameHint: "Para qué sirve el token, por ejemplo mi equipo o CI.",
    create: "Crear",
    creating: "Creando el token…",
    made: (name) => `Se creó el token ${name}.`,
    copyNow: (name) => `Copia el token ${name} ahora: no se volverá a mostrar.`,
    tokenLabel: "Token de API",
    copy: "Copiar el token",
    copied: "Se copió el token.",
    selectIt: "Selecciona el token y cópialo.",
    needName: "Escribe un nombre para el token.",
    nameTooLong: (most) => `El nombre admite como máximo ${most} caracteres.`,
    nameControl: "El nombre no puede contener caracteres de control.",
    tryAgain: "Intentarlo de nuevo",
    unreachable: "No se pudo contactar con el servicio. Revisa la conexión e inténtalo de nuevo.",
    unexpected: "El servicio respondió algo que la página no puede leer.",
    signedOut: "La sesión ya no está iniciada. Vuelve a cargar la página e inicia sesión de nuevo.",
    quota: (most) =>
      `Una cuenta admite como máximo ${most} tokens. Revoca alguno que ya no uses y crea este.`,
    failed: (message, code) => `${message} (${code})`,
    failedStatus: (status) => `El servicio respondió con el estado ${status}.`,
  },

  status: {
    privacy: "Se ejecuta en tu navegador; nada de lo que escribes se envía a ningún sitio.",
  },

  templates: {
    titles: {
      flow: "Diagrama de flujo",
      c4: "Modelo C4",
      sequence: "Diagrama de secuencia",
      roadmap: "Hoja de ruta",
      free: "Diapositiva",
      kanban: "Tablero kanban",
      whiteboard: "Pizarra",
      purchase: "Ejemplo de compra",
    },
    contents: (counts) =>
      counts
        .map(([kind, n]) => {
          const [one, other] = {
            models: ["modelo", "modelos"],
            views: ["vista", "vistas"],
            diagrams: ["diagrama", "diagramas"],
            stories: ["historia", "historias"],
          }[kind];
          return `${n} ${plural("es", n, { one: one!, other: other! })}`;
        })
        .join(" · "),
    descriptions: {
      flow: "Un diagrama de flujo para empezar",
      c4: "Un modelo de arquitectura con una vista de contexto y una vista de contenedores",
      sequence: "Un diagrama de secuencia con un escenario para cada resultado",
      roadmap:
        "Una hoja de ruta de tres secciones de tareas con sus dependencias, un hito y una historia que la cuenta",
      free: "Una diapositiva de composición libre: texto, cajas, un icono y un grupo",
      kanban: "Un tablero de columnas y notas adhesivas",
      whiteboard:
        "Un tablero de estilo boceto con trazos, notas adhesivas y una historia que los dibuja",
      purchase:
        "El ejemplo de referencia: un modelo, sus vistas C4, una secuencia de pago, una diapositiva ejecutiva, una historia animada y perfiles de exportación",
    },
    confirmTitle: "¿Abrir la plantilla?",
    confirmMessage: (name) =>
      `La plantilla ${name} reemplaza el proyecto. Tu trabajo se guarda como el proyecto anterior, que el panel Proyectos restaura.`,
    confirm: "Abrir la plantilla",
    restored: "Se restauró el proyecto anterior.",
  },

  download: {
    source: "Archivo fuente",
    noFile: "Ningún archivo",
    project: "Proyecto (.zip)",
    projectDetail: "Todos los archivos, para la CLI y VS Code",
    model: "JSON del modelo",
    modelDetail: "Como lo escribe meltemi-diagrams convert",
    catalog: "Catálogo (HTML)",
    catalogDetail: "Todos los diagramas e historias, sin conexión",
    continue: "Continuar localmente…",
    continueDetail: "La CLI y la extensión de VS Code",
    downloaded: (name) => `Se descargó ${name}.`,
    projectDownloaded: (name) =>
      `Se descargó ${name}. Extráelo y ejecuta meltemi-diagrams validate en la carpeta.`,
    building: "Generando el catálogo…",
    catalogDownloaded: (name, entries, skipped) =>
      `Se descargó ${name}: ${entries} ${plural("es", entries, { one: "entrada", other: "entradas" })}.${skipped > 0 ? ` ${skipped} ${plural("es", skipped, { one: "no se pudo dibujar y quedó fuera", other: "no se pudieron dibujar y quedaron fuera" })}.` : ""}`,
  },

  project: {
    largeImages: (paths) => `No se guardaron las imágenes grandes: ${list("es", paths)}.`,
    openedShared:
      "Se abrió el proyecto compartido. Puedes restaurar tu trabajo anterior desde el panel Proyectos.",
    linkUnreadable: "No se pudo leer el enlace.",
    workUnchanged: (reason) => `${reason} Tu trabajo sigue como estaba.`,
    noRoom:
      "El navegador no tiene espacio para guardar este proyecto; descárgalo para conservarlo.",
    noStorage:
      "Este navegador no guarda los datos de las páginas; descarga el proyecto para conservarlo.",
    kept: "Guardado en este navegador.",
    keptHere: "Guardado en este navegador. Descarga el proyecto para conservarlo en otro lugar.",
    archiveUnreadable: (name) => `No se pudo leer ${name}.`,
    noneOpenable: "Ninguno de los archivos se puede abrir en la app.",
    replaceTitle: "¿Reemplazar archivos?",
    replaceMessage: (paths) =>
      `Se ${plural("es", paths.length, { one: "reemplazará", other: "reemplazarán" })} ${list("es", paths)}.`,
    replace: "Reemplazar",
    added: (paths) =>
      `Se ${plural("es", paths.length, { one: "agregó", other: "agregaron" })} ${list("es", paths)}.`,
  },

  files: {
    preview: (path, kilobytes, name) =>
      `${path} · ${kilobytes} KB · las imágenes las usan los diagramas que están junto a ellas, por ejemplo, image "${name}".`,
    noFile: "ningún archivo",
  },

  code: {
    help: "Tab aplica sangría; presiona Escape y luego Tab para salir. Ctrl+Espacio sugiere, Ctrl+Punto ofrece correcciones, Mayús+Alt+F da formato, F2 cambia el nombre y F12 va a la definición.",
    width: "Ancho del código",
    show: "Mostrar el código",
    hide: "Ocultar el código",
    source: "Código fuente",
    sourceOf: (file) => `Código fuente de ${file}`,
    suggestions: "Sugerencias",
    quickFixes: "Correcciones rápidas",
    newName: "Nuevo nombre",
    noSuggestions: "No hay sugerencias aquí.",
    noFixes: "No hay correcciones rápidas aquí.",
    giveName: "Escribe un nombre nuevo.",
    syntaxErrors: "El archivo tiene errores de sintaxis; corrígelos para darle formato.",
    alreadyFormatted: "El archivo ya tiene formato.",
    formatted: "Se dio formato al archivo.",
    notAnalysed: "No se puede analizar el archivo.",
    noDefinition: "No hay ninguna definición aquí.",
    nothingToUndo: "No hay nada que deshacer en este archivo.",
    nothingToRedo: "No hay nada que rehacer en este archivo.",
    noModel: "Muestra una vista C4 cuyo modelo se resuelva para abrir el modelo.",
  },

  problems: {
    title: "Problemas",
    none: "Sin problemas",
    summary: (errors, warnings) => `Problemas: ${counts(errors, warnings)}`,
    counts,
    where: (code, line, column) => `${code} · línea ${line}:${column}`,
    others: "Otros archivos",
  },

  dialog: {
    cancel: "Cancelar",
    ok: "Aceptar",
    close: "Cerrar",
  },

  import: {
    title: "Importar Mermaid o PlantUML",
    placeholder: "flowchart LR\n  shop[Tienda] --> orders[(Pedidos)]",
    source: "Código fuente",
    sourceHint:
      "Mermaid, PlantUML o Markdown con bloques de diagramas: pégalo, suelta un archivo o pega un enlace de mermaid.live.",
    name: "Nombre del nuevo archivo",
    chooseFile: "Elegir un archivo…",
    import: "Importar",
    empty: "Pega un diagrama o elige primero un archivo.",
    nothing: "No se pudo importar nada.",
    waiting: "Pega un código fuente, suelta un archivo o elige uno.",
    complete: (format, kinds) => `${format} · ${kinds} · se importa completo`,
    partial: (format, kinds) => `${format} · ${kinds} · se importa en parte`,
    failed: "No se puede importar",
    counts: (mapped, approximated, dropped) =>
      [
        `${mapped} ${plural("es", mapped, { one: "convertido", other: "convertidos" })}`,
        ...(approximated > 0
          ? [
              `${approximated} ${plural("es", approximated, { one: "aproximado", other: "aproximados" })}`,
            ]
          : []),
        ...(dropped > 0
          ? [`${dropped} ${plural("es", dropped, { one: "descartado", other: "descartados" })}`]
          : []),
      ].join(", "),
    line: (line, message) => `Línea ${line}: ${message}`,
    more: (n) => `y ${n} más en el informe de la importación`,
    newFile: "El nuevo archivo",
    preview: (id) => `Lo que dibuja la importación: ${id}`,
    previewMore: (n) => `y ${n} más`,
    noPreview: "Sin vista previa",
    previewSkipped: "Sin vista previa para un código fuente tan largo",
    linkUnreadable: "No se pudo leer este enlace de mermaid.live. Pega el texto del diagrama.",
    readsOnly: (extensions) =>
      `Este diálogo lee archivos de Mermaid, PlantUML y Markdown: ${extensions}.`,
    finding: (line, message, code) => `Línea ${line}: ${message} (${code})`,
    imported: (format, path, status, findings) =>
      `Se importó ${format} en ${path}: ${status}${findings ? `, ${findings} ${plural("es", findings, { one: "hallazgo", other: "hallazgos" })}` : ""}.`,
    importedInto: (path, status) => `Se importó en ${path} (${status}).`,
    viewReport: "Informe de importación",
    downloadReport: "Descargar el informe",
    report: {
      title: (name) => `# Importación de ${name}`,
      format: (format, status) => `Formato: ${format ?? "desconocido"} · estado: ${status}`,
      diagram: (id, type, from, coverage) =>
        `- \`${id}\` (${type}, desde ${from})${coverage ? `: ${coverage.mapped} ${plural("es", coverage.mapped, { one: "convertido", other: "convertidos" })}, ${coverage.approximated} ${plural("es", coverage.approximated, { one: "aproximado", other: "aproximados" })}, ${coverage.dropped} ${plural("es", coverage.dropped, { one: "descartado", other: "descartados" })}` : ""}`,
      findings: "## Hallazgos",
      finding: (line, severity, code, message) =>
        `- línea ${line}: ${severity} \`${code}\` ${message}`,
    },
  },

  share: {
    title: "Compartir el proyecto",
    link: "Enlace",
    linkLabel: "Enlace al proyecto",
    holds: (files, bytes) =>
      `El enlace contiene ${files} ${plural("es", files, { one: "archivo de texto", other: "archivos de texto" })} del proyecto (${(bytes / 1024).toFixed(1).replace(".", ",")} KB). Va en la parte de la dirección que sigue a #, que los navegadores nunca envían a un servidor.`,
    images: (paths) =>
      `Las imágenes no viajan en los enlaces: ${list("es", paths)}. Descarga el proyecto para compartirlas.`,
    long: "El enlace es largo; algunos programas de chat y de correo cortan los enlaces largos. Si no se abre, descarga el proyecto.",
    copy: "Copiar el enlace",
    copied: "Se copió el enlace.",
    copiedStatus: "Se copió el enlace al proyecto.",
    selectIt: "Selecciona el enlace y cópialo.",
    damaged: "El enlace está dañado.",
    tooLarge: "El proyecto del enlace supera los 4 MiB; no se abre.",
    otherVersion: "El enlace se hizo con otra versión de la app.",
    tooMany: (files, most) => `El enlace contiene ${files} archivos; como máximo, ${most}.`,
    unopenable: (path) => `El enlace contiene un archivo que no se puede abrir: ${path}`,
  },

  docs: {
    button: "Docs",
    name: "Documentación y guías",
    menu: "Documentación",
    guides: {
      overview: {
        label: "Documentación",
        detail: "Todas las guías, el lenguaje y las herramientas",
      },
      gettingStarted: {
        label: "Primeros pasos",
        detail: "Instalación, un primer proyecto, el lienzo y las exportaciones",
      },
      editor: {
        label: "Instalar en VS Code",
        detail: "La extensión edita los mismos archivos con este lienzo",
      },
      agents: {
        label: "Dibujar con agentes de programación",
        detail: "El skill y el MCP para Claude Code, Codex y otros",
      },
      cli: {
        label: "La línea de comandos",
        detail: "Valida y exporta en una terminal o en la CI",
      },
    },
    setup: {
      label: "Configura tu agente de programación",
      detail: "Un solo prompt para pegar en tu agente",
    },
  },

  about: {
    title: "Acerca de Meltemi Diagrams",
    loading: "Cargando la lista de componentes…",
    unreadable: "No se pudo leer la lista; consulta NOTICES.md.",
    text: (version) =>
      `**Meltemi Diagrams ${version}**: diagramas como código, un lienzo para componerlos y exportaciones para documentos, diapositivas y video.\n\nMeltemi Diagrams funciona en tu navegador. Sin una cuenta, nada de lo que escribes se envía a ningún sitio y tu trabajo se queda en este navegador hasta que lo descargas. Con una cuenta, tus proyectos pueden guardarse en la nube y compartirse.\n\nMeltemi Diagrams tiene licencia MIT. La app incluye los componentes siguientes con sus propias licencias: las fuentes con la SIL Open Font License 1.1, elkjs con la Eclipse Public License 2.0 (código fuente en github.com/kieler/elkjs) y los demás según se indica.`,
    notices: "Leer todas las licencias (NOTICES.md)",
    docs: "Leer la documentación",
    agents: "Dibujar con agentes de programación",
    agentsPage: "es/agent-setup/",
  },

  continue: {
    title: "Continuar localmente",
    text: (folder) =>
      `Descarga el proyecto y extráelo en una carpeta llamada ${folder}. Es un proyecto normal: Git guarda su historial, la línea de comandos lo valida y lo exporta, y la extensión de VS Code (Meltemi Diagrams) lo edita con el mismo lienzo.`,
    download: "Descargar el proyecto (.zip)",
    install: "Instalar la línea de comandos",
    validate: "Comprobar el proyecto",
    export: "Exportar todos los perfiles",
    catalog: "Generar el catálogo",
    init: "Empezar un proyecto nuevo a partir de una plantilla",
    skill: "Dar la skill a tus agentes de programación",
  },

  exports: {
    title: "Exportar",
    export: "Exportar",
    what: "Qué",
    format: "Formato",
    theme: "Tema",
    language: "Idioma",
    languageHint:
      "Las palabras que la herramienta agrega a la imagen o a la página, como las líneas de tipo de las vistas C4 y los controles del reproductor.",
    formatNames: {
      svg: "SVG",
      png: "PNG",
      pdf: "PDF",
      html: "HTML",
      gif: "GIF",
      webm: "WebM",
      mp4: "MP4",
    },
    formatGroups: { picture: "Imagen", page: "Página", video: "Vídeo" },
    exportAs: (format) => `Exportar ${format}`,
    recordAs: (format) => `Grabar ${format}`,
    tabsLabel: "Vistas",
    tabs: { diagram: "Este diagrama", profiles: "Perfiles", catalog: "Catálogo" },
    more: "Más opciones",
    moreChanged: (n) => `Más opciones · ${n} ${n === 1 ? "cambiada" : "cambiadas"}`,
    backgrounds: { theme: "El del tema", transparent: "Transparente", custom: "Otro" },
    customBackground: "Otro fondo",
    customPlaceholder: "un color o un token, como #0b1830 o surface",
    previewLabel: "Vista previa de la exportación",
    previewSize: (width, height) => `${width} × ${height} px`,
    previewVideo: (width, height, fps, duration) =>
      `${width} × ${height} px · ${fps} fps · ${duration}`,
    everyStoryOnly: "Todas las historias van en un único reproductor HTML.",
    copy: "Copiar imagen",
    copied: "Se copió la imagen.",
    copyFailed: (button) => `No se pudo copiar la imagen. ${button} la descarga.`,
    formats: {
      svg: "Imagen SVG",
      png: "Imagen PNG",
      pdf: "PDF (imprimir en PDF)",
      html: "Reproductor HTML",
      gif: "Animación GIF",
      webm: "Video WebM",
      mp4: "Video MP4",
    },
    diagram: (id, title) => `Diagrama ${id}${title ? ` · ${title}` : ""}`,
    story: (id, title) => `Historia ${id}${title ? ` · ${title}` : ""}`,
    ownTheme: "El tema del diagrama",
    everyMessage: "Todos los mensajes",
    fontPolicies: {
      embedded: "Incrustadas (la imagen lleva sus fuentes)",
      outlined: "En contornos (el texto como formas)",
      system: "Del sistema (solo los nombres)",
    },
    motions: {
      static: "Estático",
      animated: "Animado (efectos CSS)",
    },
    atPlaceholder: "por ejemplo, 1.5s",
    sizePlaceholder: "el de la imagen, por ejemplo, 1920x1080",
    backgroundPlaceholder: "el del tema; transparent, un token o un color",
    durationPlaceholder: "la de la historia o la de los efectos",
    durationStory: (time) => `${time}, lo que dura la historia`,
    durationFinite: (time) => `${time}, cuando terminan los efectos`,
    durationLoop: (time) => `${time}, una vuelta de los efectos`,
    webmBackground:
      "Este navegador graba WebM sin transparencia: se usó el fondo del tema; la línea de comandos la conserva (meltemi-diagrams export --format webm --background transparent).",
    durationLongest: (time) => `${time}, el ciclo más largo de los efectos`,
    durationStill: (time) => `${time}, sin efectos que se muevan`,
    scenario: "Escenario",
    fonts: "Fuentes",
    effects: "Efectos",
    instant: "Instante",
    instantHint: "Dibuja la imagen en este momento de los efectos o de la historia.",
    branding: "Marca de Meltemi",
    brandingHint:
      "Apagada omite la franja al pie de la hoja: la marca de Meltemi, el nombre y el título; las imágenes del catálogo la siguen.",
    locked: "bloqueado",
    brandingSignIn: "Inicia sesión con una cuenta que pueda exportar sin la marca.",
    brandingAdministrator: "Un administrador de este servicio concede exportar sin la marca.",
    unbrandedNotice: "Sin la marca de Meltemi.",
    donate: "Dona para exportar sin la marca de Meltemi",
    donateHint:
      "Una donación hecha con la cuenta de GitHub vinculada a esta se reconoce al abrir el panel de la cuenta.",
    newTab: "(se abre en una pestaña nueva)",
    scale: "Escala",
    scaleHint: "Píxeles por punto, de 1 a 8.",
    size: "Tamaño",
    sizeHint: "Ancho × alto; la imagen se ajusta y se centra.",
    background: "Fondo",
    link: "Enlace",
    linkHint: "Toda la imagen enlaza a esta dirección.",
    embed: "Un fragmento para pegar en una página",
    autoplay: "Se reproduce al abrirse",
    loop: "Se repite en bucle",
    playerHeading: "Incluir encabezado y descripción",
    playerSummary: "Incluir resumen textual",
    playerDetails: "Incluir detalles y enlaces de elementos",
    playerDetailsHint:
      "El zoom y el desplazamiento siguen disponibles. Siempre se incluyen los textos del diagrama y los datos de reproducción.",
    playerControls: "Incluir controles de reproducción",
    fps: "Fotogramas por segundo",
    duration: "Duración",
    commandLine: (reason, format) =>
      `${reason} La línea de comandos lo genera: meltemi-diagrams export --format ${format}.`,
    pdfHint:
      'PDF abre el diálogo de impresión del navegador; elige "Guardar como PDF" para conservar la imagen como vectores.',
    profiles: "Perfiles del archivo",
    profilesHint:
      "Cada uno genera la salida que describe su bloque export, como lo hace meltemi-diagrams export --profile.",
    profile: (format, target) => `${format} de ${target}`,
    exportProfile: (id) => `Exportar el perfil ${id}`,
    catalog: "Catálogo del proyecto",
    catalogHint:
      "Todos los diagramas e historias del proyecto en una página que funciona sin conexión, como la escribe meltemi-diagrams build catalog.",
    exportCatalog: "Exportar el catálogo del proyecto",
    drawing: "Dibujando los fotogramas…",
    frame: (done, total) => `Fotograma ${done} de ${total}`,
    downloaded: (name) => `Se descargó ${name}.`,
    downloadedVideo: (name, width, height, fps) =>
      `Se descargó ${name} (${width} × ${height}, ${fps} fps).`,
    printing: (name) =>
      `El diálogo de impresión muestra ${name}; elige "Guardar como PDF" para conservarlo como vectores.`,
    cancelled: "Se canceló la exportación.",
    openSource: "Abre un archivo .meltemi para exportarlo.",
    nothingToDraw:
      "El archivo no tiene ningún diagrama que se pueda dibujar; corrige primero sus problemas.",
    noStory: (id) => `No hay ninguna historia llamada ${id}.`,
    noDiagram: (id) => `No hay ningún diagrama llamado ${id}.`,
    badInstant: (value) => `El instante admite un tiempo como 600ms o 1.5s, no "${value}".`,
    badScale: "La escala admite de 1 a 8.",
    badSize: (most) => `El tamaño admite ANCHOxALTO de 16 a ${most}, por ejemplo, 1920x1080.`,
    badBackground: "El fondo admite transparent, un token de color o un color CSS.",
    badLink: "El enlace admite una dirección https:, http: o mailto:, o una relativa.",
    badFps: "Fotogramas por segundo admite un número entero de 1 a 60.",
    badDuration: "La duración admite un tiempo de hasta 600s, por ejemplo, 5s.",
    profileGone: (id) => `El perfil ${id} ya no existe.`,
    playerUnreadable: "No se pudo leer el entorno de ejecución del reproductor.",
    printTitle: "Imagen para imprimir",
    everyStory: (count) => `Todas las historias (${count})`,
    scenes: "Una imagen por escena",
    scenesHint:
      "El estado final de cada escena, como lo muestra la vista estática del reproductor: un .zip de archivos SVG o PNG, o un PDF con una página por escena.",
    picture: (done, total) => `Imagen ${done} de ${total}`,
    downloadedStories: (name, stories) =>
      `Se descargó ${name} con ${stories.length} historias: ${stories.join(", ")}.`,
    downloadedScenes: (name, pictures) =>
      `Se descargó ${name} con ${pictures} ${pictures === 1 ? "imagen" : "imágenes"}, una por escena.`,
    printingScenes: (name, pages) =>
      `El diálogo de impresión muestra ${name}, ${pages} ${pages === 1 ? "página" : "páginas"}, una por escena; elige "Guardar como PDF" para conservarlas como vectores.`,
  },

  video: {
    noEncoder: "Este navegador no tiene un codificador de video (WebCodecs).",
    vp: "VP9 o VP8",
    cannotEncode: (codec) => `Este navegador no puede codificar video ${codec}.`,
    commandLineCan: (codec, format) =>
      `Este navegador no puede codificar video ${codec}; la línea de comandos sí puede (meltemi-diagrams export --format ${format}).`,
    transparent:
      "El video transparente lo genera la línea de comandos (meltemi-diagrams export --format webm --background transparent).",
    noDecoderConfig:
      "El codificador H.264 del navegador no dio una configuración de decodificador.",
    pictureFailed: "El navegador no pudo generar la imagen.",
    mp4TooLarge: "El video es demasiado grande para este generador de MP4.",
    webmTooLarge: "El video es demasiado grande para WebM.",
  },

  archive: {
    tooLarge: "El contenido supera el tamaño permitido.",
    notZip: "El archivo no es un ZIP.",
    tooMany: (files, most) =>
      `El archivo comprimido contiene ${files} archivos; se leen como máximo ${most}.`,
    directoryDamaged: "El directorio del archivo comprimido está dañado.",
    encrypted: (name) => `${name} está cifrado.`,
    filesTooLarge: "El contenido del archivo comprimido supera el tamaño permitido.",
    damaged: (name) => `${name} está dañado.`,
    compression: (name) => `${name} usa una compresión que esta página no lee.`,
  },

  studio: {
    noFiles: "El proyecto todavía no tiene diagramas. Crea uno para empezar:",
    manifest:
      "project.json describe el proyecto; abre un archivo .meltemi para ver sus diagramas, o crea uno:",
    openSource: "Abre un archivo .meltemi para ver sus diagramas, o crea uno:",
    needsSource:
      "Abre un archivo .meltemi para editar sus diagramas, o crea uno con Nuevo diagrama.",
    stale: "El texto cambió; el lienzo lo vuelve a mostrar.",
    themeCreated: (theme) =>
      `Se creó el tema \`${theme}\` del proyecto en themes/${theme}.meltemi.`,
    notInProject: (file) => `\`${file}\` no es un archivo del proyecto.`,
    filesChanged: (files) => `Cambios en ${files.join(", ")}.`,
  },

  explorer,
  cloud,
  viewing,
  presence,
  accountPanel,
};
