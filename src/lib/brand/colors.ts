// Brand colours as literals, for the places CSS tokens can't reach: the
// manifest and theme-color, generated icons and splashes, and the sign-in
// email. Everything rendered in the app uses the tokens in globals.css.
export const BRAND = {
  basalt: "#0b0b0c",
  bronze: "#b8935a",
  travertine: "#ece6da",
  /** Bronze on a light ground, where bronze itself fails 3:1: the sign-in
   * email's button fill (6.2:1 on its white card) and the button on Auth.js's
   * sign-out page. */
  bronzeInk: "#7a5c33",
} as const;

/** The sign-in email (lib/sign-in-email.ts). A light page, because most mail
 * apps force one; contrast is checked in contrast.test.ts. */
export const EMAIL = {
  /** Warm off-white behind the card. */
  page: "#f4f1ea",
  card: "#ffffff",
  /** Decorative card edge, not a boundary anyone has to see. */
  rule: "#e6e1d7",
  ink: BRAND.basalt,
  /** Secondary text: 6.1:1 on the card, 5.4:1 on the page. */
  muted: "#66615a",
  /** Bronze fails 3:1 on white, so the button is bronze ink (6.2:1 on
   * white) with travertine text (5.0:1). */
  button: BRAND.bronzeInk,
  buttonText: BRAND.travertine,
} as const;
