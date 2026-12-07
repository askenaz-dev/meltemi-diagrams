// The way from the page to the family's documentation: the guides of docs.meltemi.dev that a person
// using the page looks for (getting started, VS Code, coding agents, the command line), in the
// interface's language, and the agent setup page beside the playground (decision 0063).
import type { Locale } from "@meltemi/diagrams-i18n";

/** The family's documentation portal. */
export const DOCS_ORIGIN = "https://docs.meltemi.dev";

/** The guides the header's Docs menu opens. */
export type DocsGuide = "overview" | "gettingStarted" | "editor" | "agents" | "cli";

/**
 * Where each guide lives under the product's section of the portal. The VS Code guide opens at its
 * installation, whose heading is named in each language.
 */
const GUIDES: Readonly<Record<DocsGuide, string | Readonly<Record<Locale, string>>>> = {
  overview: "",
  gettingStarted: "getting-started/",
  editor: { en: "editor/#installing", es: "editor/#instalación" },
  agents: "agents/",
  cli: "cli/",
};

/** The menu's guides, in order. */
export const DOCS_GUIDES: readonly DocsGuide[] = [
  "overview",
  "gettingStarted",
  "editor",
  "agents",
  "cli",
];

/** A guide of the portal in a language: Spanish guides live under `/es/`. */
export function docsUrl(guide: DocsGuide, locale: Locale): string {
  const place = GUIDES[guide];
  const path = typeof place === "string" ? place : place[locale];
  return `${DOCS_ORIGIN}/${locale === "es" ? "es/" : ""}diagrams/${path}`;
}

/**
 * The page that sets a coding agent up: the hosted page beside the playground, in the interface's
 * language (`page`, relative to the playground), or the local workspace's prompt, which names the
 * workspace's own address.
 */
export function agentSetupHref(local: boolean, page: string): string {
  return local ? "/agent-setup/local/prompt.md" : page;
}
