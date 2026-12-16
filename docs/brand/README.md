# NITOR — brand sources

**NITOR** (said *NEE-tor*), from Latin *nītor*, "I push against", and *nitor*, "sheen". Ovid, Met. II.72: *nitor in adversum*. The implementation plan is in [NITOR-PLAN.md](../../NITOR-PLAN.md).

## The mark: I longa
A Roman capital N whose right stem rises about a third above the cap line, like the tall I that Roman stonecutters used for a long vowel. All geometry sits on a 100-unit grid.

| File | Use |
|---|---|
| `ilonga-master.svg` | Master drawing (stem 6, diagonal 13). Use it large: headers, print. |
| `ilonga-icon.svg` | Icon cut (stems 7, diagonal 14, serifs 3) on a basalt tile. App icons 120 px and up. The rounded corner is preview only, because platforms mask their own. |
| `ilonga-favicon.svg` | Favicon cut (stems 10, diagonal 17, serifs 4), scaled 1.1. Sizes 16–48 px. |
| `ilonga-icon-light.svg` | Basalt mark on a travertine tile, for light contexts. |
| `tabula-frame.svg` | Tabula ansata: the dovetail-handled tablet that frames record moments and share cards. |

The mark is flat bronze: no gradients, bevels or metallic shading.

## Palette
| Name | Hex | Role |
|---|---|---|
| Basalt | `#0B0B0C` | Ground |
| Tufa | `#161615` | Grouped lists |
| Lava | `#21201E` | Raised surfaces |
| Hairline | `#2C2B29` | Dividers |
| Travertine | `#ECE6DA` | Primary text (15.8:1 on basalt) |
| Pumice | `#8F8A80` | Secondary text (5.7:1) |
| Aes bronze | `#B8935A` | The one accent (6.9:1). Text on bronze is basalt, never white (2.85:1). |
| Porphyry | `#6E2233` | Record moments only. Fill only, with travertine on it (8.7:1). It is never a text colour (1.8:1). |
| Bronze ink (light) | `#7A5C33` | Bronze text on travertine (5.0:1) |

## Type
- **Display:** inscriptional capitals. Marcellus (Google Fonts) is a stand-in until a type designer draws the wordmark. Use it at most once per screen, regular weight, tracked +12–16%, capitals only. Never Adobe Trajan.
- **UI:** Geist with tabular figures.

## Devices
- **The rise:** a 2 px bronze rule that climbs above a set that beats the last best. It is the I longa as interface.
- **The interpunct ·** keeps the surrounding text colour in the UI. It turns bronze only inside ceremony (tablet, share card).
- **Roman numerals:** ceremony only (anniversaries), never data.
- **Tabula ansata:** the frame for records and share cards.

## Voice
Past tense, factual and calm. "Recorded." "New best · 105 kg × 6." At most one Latin word per screen.

## Motion
One rise of about 400 ms, ease-out, then stillness. Nothing bounces.

## Never
Eagles, fasces, SPQR, laurel wreaths, busts, neon, lightning, metallic gradients, bevels, in-app badges or trophies, streak flames, confetti. No red in the brand: the cinnabar danger colour exists only for destructive actions and errors.

## In the app
The SVGs above are the drawings; the app draws from code.
- `src/lib/brand/mark.ts`: the I longa polygons on the 100 grid, in the three cuts (master, icon, favicon).
- `src/components/brand/mark.tsx`: `Mark` (inline SVG in currentColor), `Wordmark` (Marcellus capitals with the I longa) and `RecordRise` (the record glyph).
- `src/lib/brand/colors.ts`: the few hex values for places tokens can't reach (manifest, generated images, the sign-in email). Everything else uses the tokens in `src/app/globals.css`.
- `src/lib/brand/pwa-assets.ts`: every app icon, iOS splash and precached file, read by the layout, manifest, service worker and generator.
- `scripts/generate-icons.ts`: draws the icons, splashes and `src/app/favicon.ico` from the two files above (`npx tsx scripts/generate-icons.ts`).

Where the mark appears and how records look in the app: [ARCHITECTURE.md](../../ARCHITECTURE.md), "Visual system (NITOR, v2.0)".

## Before any public use
- Trademark clearance in classes 9/41/42/25/28. A NITOR mark is registered in class 42.
- A domain: nitor.com is taken.
- A Latinist check.
- A type designer for the final monogram and wordmark.
