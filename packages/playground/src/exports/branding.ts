// The **Meltemi branding** switch of the export dialog (`playground-exports`, "Exports without the
// branding"): everyone sees it; who may turn it off, and how anybody else gets that permission.

import type { Session } from "../cloud/session.js";

/** What the switch does for a session: works, or is locked with the way to the permission. */
export type BrandingControl =
  | { readonly kind: "open" }
  | { readonly kind: "locked"; readonly way: "donate"; readonly url: string }
  | { readonly kind: "locked"; readonly way: "administrator" }
  | { readonly kind: "locked"; readonly way: "sign-in"; readonly url: string };

/**
 * The switch for a session: it works for a signed-in account the answer entitles, and in a local
 * workspace, the person's own machine, where the command line already exports without the strip.
 * Anybody else sees it locked: a signed-in person with the donation link when the service has one,
 * else with the words that an administrator grants it; anybody not signed in with the sign-in link.
 */
export function brandingControl(session: Session): BrandingControl {
  switch (session.kind) {
    case "local":
      return { kind: "open" };
    case "cookie":
      if (session.user.entitlements.unbranded) return { kind: "open" };
      return session.support
        ? { kind: "locked", way: "donate", url: session.support.url }
        : { kind: "locked", way: "administrator" };
    default:
      return { kind: "locked", way: "sign-in", url: session.signIn };
  }
}
