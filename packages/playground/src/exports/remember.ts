// The export options a browser remembers (`playground-exports`, "Remembered export options"): the
// person's habits, kept between openings and files. What belongs to one file or one picture (the
// target, the theme, the language, the instant, the size, the background, the link, the duration)
// and the branding switch are never kept.

import type { WritableFormat } from "@meltemi/diagrams-editor";
import type { FontPolicy } from "@meltemi/diagrams-render";

/** The key of the remembered options in the browser's storage. */
export const EXPORT_MEMORY = "meltemi.playground.export";

export interface RememberedExport {
  readonly format?: WritableFormat;
  readonly fonts?: FontPolicy;
  readonly scale?: number;
  readonly motion?: "static" | "animated";
  readonly player?: {
    readonly heading: boolean;
    readonly summary: boolean;
    readonly details: boolean;
    readonly controls: boolean;
  };
  /** Whether **More options** was open. */
  readonly more?: boolean;
}

const FORMATS: ReadonlySet<string> = new Set(["svg", "png", "pdf", "html", "gif", "webm", "mp4"]);
const FONTS: ReadonlySet<string> = new Set(["embedded", "outlined", "system"]);

/** The remembered options, each kept only when it is valid; nothing when storage fails. */
export function readRemembered(storage: Pick<Storage, "getItem"> | undefined): RememberedExport {
  let value: unknown;
  try {
    value = JSON.parse(storage?.getItem(EXPORT_MEMORY) ?? "null");
  } catch {
    return {};
  }
  if (typeof value !== "object" || value === null) return {};
  const v = value as Record<string, unknown>;
  const player = v["player"];
  const flags =
    typeof player === "object" && player !== null ? (player as Record<string, unknown>) : undefined;
  const allFlags =
    flags !== undefined &&
    ["heading", "summary", "details", "controls"].every((k) => typeof flags[k] === "boolean");
  return {
    ...(typeof v["format"] === "string" && FORMATS.has(v["format"])
      ? { format: v["format"] as WritableFormat }
      : {}),
    ...(typeof v["fonts"] === "string" && FONTS.has(v["fonts"])
      ? { fonts: v["fonts"] as FontPolicy }
      : {}),
    ...(typeof v["scale"] === "number" &&
    Number.isInteger(v["scale"]) &&
    v["scale"] >= 1 &&
    v["scale"] <= 8
      ? { scale: v["scale"] }
      : {}),
    ...(v["motion"] === "static" || v["motion"] === "animated" ? { motion: v["motion"] } : {}),
    ...(allFlags
      ? {
          player: {
            heading: flags["heading"] as boolean,
            summary: flags["summary"] as boolean,
            details: flags["details"] as boolean,
            controls: flags["controls"] as boolean,
          },
        }
      : {}),
    ...(typeof v["more"] === "boolean" ? { more: v["more"] } : {}),
  };
}

/** Keeps the options; a browser that refuses to store them keeps nothing, silently. */
export function writeRemembered(
  storage: Pick<Storage, "setItem"> | undefined,
  value: RememberedExport,
): void {
  try {
    storage?.setItem(EXPORT_MEMORY, JSON.stringify(value));
  } catch {
    // Private windows and full storage keep nothing; the next opening starts from the defaults.
  }
}

/** The browser's storage, or nothing where reading it throws. */
export function browserStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
