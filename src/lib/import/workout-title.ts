// Splits the text after a date ("Legs Osaka", "Shoulder Arms Odawara",
// "Push @ McFit") into the workout's name and where it took place.
//
// The name is the leading run of training vocabulary (split names, body
// parts, German and English); whatever follows is the location. Without
// a recognized leading word the whole text stays the name, so a title is
// never cut in an unexpected place, and the preview shows both parts.
import { normalizeName } from "./matching";

const TITLE_WORDS = new Set([
  // splits
  "push", "pull", "legs", "leg", "legday", "beine", "bein", "beintag",
  "upper", "lower", "oberkoerper", "unterkoerper", "ok", "uk",
  "full", "body", "fullbody", "ganzkoerper", "gk",
  // body parts
  "chest", "brust", "back", "ruecken", "shoulder", "shoulders", "schulter",
  "schultern", "arms", "arm", "arme", "biceps", "bizeps", "triceps",
  "trizeps", "abs", "bauch", "core", "glutes", "po", "nacken",
  // session kinds
  "cardio", "deload", "mobility", "stretching", "hiit", "day", "tag",
  "session", "training", "workout", "heavy", "light", "schwer", "leicht",
  "power", "volume", "pump",
]);

const CONNECTORS = new Set(["&", "+", "/", "-", "–", ",", "and", "und"]);

/** Location prefixes people write: "@ McFit", "in Kyoto", "bei Max". */
const LOCATION_PREFIX = /^(?:@|at\s+|in\s+|im\s+|bei\s+|[-–,]\s*)\s*/i;

const MAX_LOCATION_LENGTH = 60;

function isTitleWord(word: string): boolean {
  const key = normalizeName(word);
  if (CONNECTORS.has(word) || CONNECTORS.has(key)) return true;
  // Variant letters: "Push A", "Pull B".
  if (/^[a-d]$/i.test(word)) return true;
  return key.split(" ").every((part) => part !== "" && TITLE_WORDS.has(part));
}

export function splitWorkoutTitle(text: string): {
  name: string | null;
  location: string | null;
} {
  const trimmed = text.trim();
  if (!trimmed) return { name: null, location: null };
  const words = trimmed.split(/\s+/);
  let count = 0;
  while (count < words.length && isTitleWord(words[count])) count++;
  while (count > 0 && CONNECTORS.has(words[count - 1].toLowerCase())) count--;
  if (count === 0 || count === words.length) return { name: trimmed, location: null };

  const location = words.slice(count).join(" ").replace(LOCATION_PREFIX, "").trim();
  return {
    name: words.slice(0, count).join(" "),
    location:
      location && location.length <= MAX_LOCATION_LENGTH ? location : null,
  };
}
