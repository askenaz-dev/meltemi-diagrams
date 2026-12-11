// The export dialog's branding switch and remembered options (`playground-exports`, "Exports without
// the branding", "Remembered export options"): who may turn the switch off, and what a browser keeps.
import { describe, expect, it } from "vitest";
import type { Session, SessionUser } from "../src/cloud/session.js";
import { brandingControl } from "../src/exports/branding.js";
import { EXPORT_MEMORY, readRemembered, writeRemembered } from "../src/exports/remember.js";
import { en } from "../src/messages/en.js";
import { es } from "../src/messages/es.js";

const user = (unbranded: boolean): SessionUser => ({
  sub: "u1",
  name: "Ana",
  picture: undefined,
  handle: null,
  entitlements: { unbranded, unbrandedBy: unbranded ? "administrator" : null },
  administration: null,
  administrationInvitation: null,
});

const cookie = (unbranded: boolean, support?: string): Session => ({
  kind: "cookie",
  user: user(unbranded),
  account: "https://id.meltemi.dev/account",
  signOut: "https://id.meltemi.dev/logout",
  ...(support ? { support: { url: support } } : {}),
});

describe("the branding switch", () => {
  it("works for an entitled account and in a local workspace", () => {
    expect(brandingControl(cookie(true))).toEqual({ kind: "open" });
    expect(
      brandingControl({
        kind: "local",
        user: user(false),
        defaultProject: { id: "p1", url: "http://localhost:8879/?project=p1" },
      }),
    ).toEqual({ kind: "open" });
  });

  it("is locked with the donation link where the service has one", () => {
    expect(brandingControl(cookie(false, "https://github.com/sponsors/askenaz"))).toEqual({
      kind: "locked",
      way: "donate",
      url: "https://github.com/sponsors/askenaz",
    });
  });

  it("is locked with who grants it for a plain account", () => {
    expect(brandingControl(cookie(false))).toEqual({ kind: "locked", way: "administrator" });
  });

  it("is locked with the sign-in link for anybody not signed in", () => {
    const signIn = "https://id.meltemi.dev/login?return_to=https%3A%2F%2Fdiagrams.meltemi.dev%2F";
    expect(brandingControl({ kind: "anonymous", signIn })).toEqual({
      kind: "locked",
      way: "sign-in",
      url: signIn,
    });
    expect(
      brandingControl({ kind: "token", user: user(true), token: { id: "t", name: "cli" }, signIn }),
    ).toEqual({ kind: "locked", way: "sign-in", url: signIn });
  });

  it("speaks English and Spanish", () => {
    expect(en.exports.branding).toBe("Meltemi branding");
    expect(es.exports.branding).toBe("Marca de Meltemi");
    expect(es.exports.brandingHint).toBe(
      "Apagada omite la franja al pie de la hoja: la marca de Meltemi, el nombre y el título; las imágenes del catálogo la siguen.",
    );
    expect(es.exports.brandingSignIn).toBe(
      "Inicia sesión con una cuenta que pueda exportar sin la marca.",
    );
    expect(es.exports.brandingAdministrator).toBe(
      "Un administrador de este servicio concede exportar sin la marca.",
    );
  });
});

describe("remembered export options", () => {
  const memory = () => {
    const store = new Map<string, string>();
    return {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      store,
    };
  };

  it("keeps the format, the font policy, the scale, the motion, the player and More options", () => {
    const storage = memory();
    writeRemembered(storage, {
      format: "png",
      fonts: "outlined",
      scale: 3,
      motion: "animated",
      player: { heading: true, summary: false, details: true, controls: false },
      more: true,
    });
    expect(readRemembered(storage)).toEqual({
      format: "png",
      fonts: "outlined",
      scale: 3,
      motion: "animated",
      player: { heading: true, summary: false, details: true, controls: false },
      more: true,
    });
  });

  it("keeps nothing it does not know, and nothing of a value that is not valid", () => {
    const storage = memory();
    storage.store.set(
      EXPORT_MEMORY,
      JSON.stringify({ format: "bmp", scale: 99, fonts: "comic", theme: "x", motion: 1 }),
    );
    expect(readRemembered(storage)).toEqual({});
    storage.store.set(EXPORT_MEMORY, "not json");
    expect(readRemembered(storage)).toEqual({});
    expect(readRemembered(undefined)).toEqual({});
  });

  it("stays silent when the browser refuses to store", () => {
    const refusing = {
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => writeRemembered(refusing, { format: "svg" })).not.toThrow();
  });
});

describe("the dialog's words", () => {
  it("names the main button for its work", () => {
    expect(en.exports.exportAs("SVG")).toBe("Export SVG");
    expect(en.exports.recordAs("MP4")).toBe("Record MP4");
    expect(es.exports.exportAs("SVG")).toBe("Exportar SVG");
    expect(es.exports.recordAs("MP4")).toBe("Grabar MP4");
  });

  it("counts what is set in More options", () => {
    expect(en.exports.moreChanged(1)).toBe("More options · 1 changed");
    expect(es.exports.moreChanged(2)).toBe("Más opciones · 2 cambiadas");
  });

  it("names the copy's failure after the main button", () => {
    expect(en.exports.copyFailed("Export SVG")).toBe(
      "The picture could not be copied. Export SVG downloads it.",
    );
  });
});
