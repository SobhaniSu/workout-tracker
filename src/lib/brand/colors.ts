// Brand colours as literals, for the places CSS tokens can't reach: the
// manifest and theme-color, generated icons and splashes, and the sign-in
// email. Everything rendered in the app uses the tokens in globals.css.
export const BRAND = {
  basalt: "#0b0b0c",
  bronze: "#b8935a",
  travertine: "#ece6da",
  /** Bronze as text on a light ground (the email): 6.2:1 on white, 5.9:1
   * on the email's #f9f9f9 page. */
  bronzeInk: "#7a5c33",
} as const;
