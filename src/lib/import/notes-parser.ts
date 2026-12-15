// Apple Notes workout parser: a line-based state machine with an ordered
// pattern library. Resilient by design — anything unparseable is isolated
// (never dropped silently, never guessed into data).
//
// Assumptions (documented in ARCHITECTURE.md):
// - Dates are day-first ("12.03.2023", "12/3/23", "12. März", "12 March 2024",
//   ISO "2023-03-12"); optional weekday prefix; missing years are inferred
//   from context and never land in the future.
// - Decimal commas are plate fractions: "82,5" → 82.5; "8,8,7" is a reps list.
// - "AxB" alone: A ≤ 6 reads as sets×reps (bodyweight); otherwise weight×reps
//   (flagged low-confidence for weights under 25 kg).
// - After "<weight> kg", one number is one set ("100 kg 12") and a longer
//   digit run is joined per-set reps ("100 kg 101010" = 10, 10, 10); see
//   splitJoinedReps for how ambiguous runs are resolved and flagged.
// - Lines starting with w/wu/warmup/aufwärmen parse as warm-up sets.
// - A date line may carry the session's duration ("14.03.26 Pull 83min")
//   and, after the name, its location ("28.04.24 Push Kyoto").
// - "ps" / "pro Seite" / "per side" marks per-side weights: kept as written,
//   noted on the exercise.
import { IMPORT_LIMITS } from "./limits";
import { splitWorkoutTitle } from "./workout-title";
import type {
  ParsedExercise,
  ParsedSet,
  ParsedSetType,
  ParseResult,
  ParsedWorkout,
} from "./types";

const MONTHS: Record<string, number> = {
  jan: 1, januar: 1, january: 1,
  feb: 2, februar: 2, february: 2,
  mar: 3, mrz: 3, märz: 3, maerz: 3, march: 3, mär: 3,
  apr: 4, april: 4,
  mai: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oct: 10, oktober: 10, october: 10,
  nov: 11, november: 11,
  dez: 12, dec: 12, dezember: 12, december: 12,
};

const WEEKDAY_PREFIX =
  /^(?:mo|di|mi|do|fr|sa|so|mon|tue|wed|thu|fri|sat|sun|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\.?,?\s+/i;

function toIso(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

/**
 * `today` is the user's calendar day ("2026-12-15", computed by the caller
 * in the user's zone — the server runs in UTC). A yearless date takes the
 * previous header's year, else this year, and steps back a year when that
 * would put it after today.
 */
export type DateContext = { today: string; lastYear: number | null };

function resolveYear(
  year: number | null,
  month: number,
  day: number,
  context: DateContext,
): number {
  if (year !== null) return year < 100 ? 2000 + year : year;
  const candidate = context.lastYear ?? Number(context.today.slice(0, 4));
  const iso = toIso(candidate, month, day);
  if (iso && iso > context.today) return candidate - 1;
  return candidate;
}

/** Returns an ISO date if the whole line reads as a date, else null. */
export function parseDateLine(
  line: string,
  context: DateContext,
): string | null {
  const text = line.trim().replace(WEEKDAY_PREFIX, "").trim();
  if (!text) return null;

  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match) return toIso(+match[1], +match[2], +match[3]);

  match = /^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\.?$/.exec(text);
  if (match) {
    const day = +match[1];
    const month = +match[2];
    const year = resolveYear(match[3] ? +match[3] : null, month, day, context);
    return toIso(year, month, day);
  }

  match = /^(\d{1,2})\.?\s+([a-zä-ü]+)\.?\s*(\d{2,4})?$/i.exec(text);
  if (match && MONTHS[match[2].toLowerCase()]) {
    const day = +match[1];
    const month = MONTHS[match[2].toLowerCase()];
    const year = resolveYear(match[3] ? +match[3] : null, month, day, context);
    return toIso(year, month, day);
  }

  match = /^([a-zä-ü]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{2,4})?$/i.exec(text);
  if (match && MONTHS[match[1].toLowerCase()]) {
    const day = +match[2];
    const month = MONTHS[match[1].toLowerCase()];
    const year = resolveYear(match[3] ? +match[3] : null, month, day, context);
    return toIso(year, month, day);
  }

  return null;
}

/** "11.11.23Push", "13.11.23 Beine", "12.03. Pull": a dotted date, then a digit-free title. */
const DATE_WITH_TITLE = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?\s*([^\d\s][^\d]*)$/;

/** "83min", "83 Min.", "90 minutes" — a standalone minutes token. */
const DURATION_MINUTES = /(?:^|\s)(\d{1,3})\s*(?:min|mins|minuten|minutes)\.?(?=\s|$)/i;
/** "1h", "1h20", "1h 20min", "1 h 20 min". */
const DURATION_HOURS =
  /(?:^|\s)(\d{1,2})\s*h(?:\s*(\d{1,2})\s*(?:min|mins|minuten|minutes)?\.?)?(?=\s|$)/i;
const MAX_DURATION_MIN = 600;

/**
 * Pulls a session duration out of a date line ("14.03.26 Pull  83min"),
 * returning the line without it. Only standalone tokens count, so a date
 * or a title is never cut into.
 */
export function extractDuration(text: string): { rest: string; durationMin: number | null } {
  // Hours first: "1h 20min" must not be read as 20 minutes.
  for (const pattern of [DURATION_HOURS, DURATION_MINUTES]) {
    const match = pattern.exec(text);
    if (!match) continue;
    const minutes =
      pattern === DURATION_MINUTES ? +match[1] : +match[1] * 60 + (match[2] ? +match[2] : 0);
    if (minutes < 1 || minutes > MAX_DURATION_MIN) return { rest: text, durationMin: null };
    const rest = (text.slice(0, match.index) + " " + text.slice(match.index + match[0].length))
      .replace(/\s+/g, " ")
      .trim();
    return { rest, durationMin: minutes };
  }
  return { rest: text, durationMin: null };
}

/**
 * A line that starts a workout: either a date on its own, or a dotted date
 * followed directly by the workout's name. The title may not contain digits,
 * so a set line can never be mistaken for a date header. A duration token
 * on the line is read first and removed ("14.03.26 Pull 83min").
 */
export function parseDateHeader(
  line: string,
  context: DateContext,
): { date: string; title: string | null; durationMin: number | null } | null {
  const { rest, durationMin } = extractDuration(line.trim());
  const whole = parseDateLine(rest, context);
  if (whole !== null) return { date: whole, title: null, durationMin };
  const text = rest.replace(WEEKDAY_PREFIX, "").trim();
  const match = DATE_WITH_TITLE.exec(text);
  if (!match) return null;
  const day = +match[1];
  const month = +match[2];
  const year = resolveYear(match[3] ? +match[3] : null, month, day, context);
  const date = toIso(year, month, day);
  if (date === null) return null;
  const title = match[4].trim();
  return {
    date,
    title: title.length > 0 && title.length <= 80 ? title : null,
    durationMin,
  };
}

// ── Set-line parsing ──────────────────────────────────────────────────

/** "82,5" → "82.5" but "8,8,7" stays a list — plate fractions only. */
function normalizeDecimals(text: string): string {
  return text.replace(/(\d+),(\d{1,2})(?!\d)/g, (full, whole, fraction) =>
    fraction === "5" || fraction === "25" || fraction === "75"
      ? `${whole}.${fraction}`
      : full,
  );
}

const KG_PER_LB = 0.45359237;

/** "150lbs" / "150 lb" → "68kg" (to 0.1 kg): weights are stored in kg. */
function poundsToKg(text: string): string {
  return text.replace(/(\d+(?:[.,]\d+)?)\s*(?:lbs?|pfund)(?![a-z])/g, (_, value: string) => {
    const kg = Math.round(Number(value.replace(",", ".")) * KG_PER_LB * 10) / 10;
    return `${kg}kg`;
  });
}

function normalizeSetText(text: string): string {
  return normalizeDecimals(
    poundsToKg(
      text
        .toLowerCase()
        .replace(/[×*]/g, "x")
        .replace(/\(.*?\)/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    ),
  );
}

const set = (
  weightKg: number | null,
  reps: number,
  raw: string,
  type: ParsedSetType,
  lowConfidence = false,
): ParsedSet => ({ type, weightKg, reps, raw, lowConfidence });

function repsList(text: string): number[] | null {
  if (!/^\d{1,3}(\s*[/,]\s*\d{1,3})+$/.test(text)) return null;
  return text.split(/[/,]/).map((part) => parseInt(part.trim(), 10));
}

/** Upper bound for one set when reps are written joined ("101010"). */
const MAX_JOINED_REPS = 30;
/** Upper bound for a single set written as its own number ("100 kg 12"). */
const MAX_SINGLE_SET_REPS = 60;
/** Above this, a lone number without a set count might be joined reps. */
const PLAIN_REPS_MAX = 20;

/** Most sets one "count × reps" group may expand to ("3x8" → 3 sets). */
const MAX_GROUP_SETS = 10;

type RepsReading = { reps: number[]; lowConfidence: boolean };

/** Every way to cut a digit run into 1–2 digit sets (1–30 reps, no leading zeros). */
function joinedCuts(digits: string): number[][] {
  const cuts: number[][] = [];
  const walk = (index: number, acc: number[]) => {
    if (index === digits.length) {
      cuts.push([...acc]);
      return;
    }
    for (const length of [1, 2]) {
      const part = digits.slice(index, index + length);
      if (part.length < length || part.startsWith("0")) continue;
      const value = Number(part);
      if (value < 1 || value > MAX_JOINED_REPS) continue;
      acc.push(value);
      walk(index + length, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return cuts;
}

/**
 * Notes shorthand: per-set reps written without separators, e.g. "101010"
 * for three sets of 10 or "8765" for a descending pyramid. Every way of
 * cutting the digits into 1–2 digit sets (no zeros, no leading zeros,
 * ≤ 30 reps) is considered; with a known set count ("3x655") only cuts
 * into exactly that many sets qualify. A unique cut is certain. Otherwise
 * uniform cuts (every set written with the same number of digits) win,
 * then cuts whose sets all sit in a typical 3–20 range, and the result is
 * flagged ambiguous.
 */
export function splitJoinedReps(
  digits: string,
  count?: number,
): { reps: number[]; ambiguous: boolean } | null {
  if (!/^\d{2,12}$/.test(digits)) return null;
  const cuts = joinedCuts(digits).filter((cut) =>
    count === undefined ? cut.length >= 2 : cut.length === count,
  );
  if (cuts.length === 0) return null;
  const typicalCut = (cut: number[]) => cut.every((v) => v >= 3 && v <= 20);
  // A unique cut is certain unless it contains a single rep: "3x1210" cuts
  // only into 1, 2, 10, which is more likely a typo.
  if (cuts.length === 1) return { reps: cuts[0], ambiguous: cuts[0].includes(1) };
  // Several cuts, but only one looks like real sets ("10128" → 10, 12, 8
  // rather than 10, 1, 2, 8): that one is meant.
  const typicalCuts = cuts.filter(typicalCut);
  if (typicalCuts.length === 1) return { reps: typicalCuts[0], ambiguous: false };
  const width = (n: number) => String(n).length;
  const uniform = cuts.filter((cut) => cut.every((v) => width(v) === width(cut[0])));
  const pool = uniform.length > 0 ? uniform : cuts;
  const typical = pool.filter(typicalCut);
  return { reps: (typical.length > 0 ? typical : pool)[0], ambiguous: true };
}

/**
 * Reads one reps token, with the set count when the notation states one
 * ("3x8", "3x6,33", "3x655") or without ("100 kg 12", "100 kg 101010"):
 * - an average ("6,33") needs a count and is spread across the sets;
 * - up to 60 is the rep count of every set;
 * - a longer run is joined per-set reps ("655" = 6, 5, 5); with a count it
 *   must cut into exactly that many sets;
 * - otherwise a value up to the import limit is taken literally but
 *   flagged, and anything beyond it leaves the line unread.
 */
function readReps(token: string, count: number | null): RepsReading | null {
  if (/[.,]/.test(token)) {
    if (count === null) return null;
    const average = Number(token.replace(",", "."));
    if (!(average <= MAX_SINGLE_SET_REPS)) return null;
    const reps = distributeReps(count, average);
    return reps ? { reps, lowConfidence: false } : null;
  }
  if (!/^\d{1,12}$/.test(token)) return null;
  const value = Number(token);
  if (value < 1) return null;
  const every = (reps: number) => Array.from({ length: count ?? 1 }, () => reps);
  // Without a set count, 21–60 is one long set or two joined ones
  // ("100kg*32" = 3 then 2 in joined-reps notes): split if possible, and
  // either way mark it for a check.
  if (count === null && value > PLAIN_REPS_MAX && value <= MAX_SINGLE_SET_REPS) {
    const split = splitJoinedReps(token);
    return { reps: split ? split.reps : [value], lowConfidence: true };
  }
  if (value <= MAX_SINGLE_SET_REPS) return { reps: every(value), lowConfidence: false };
  if (count !== 1) {
    const split = splitJoinedReps(token, count ?? undefined);
    if (split) return { reps: split.reps, lowConfidence: split.ambiguous };
  }
  if (value <= IMPORT_LIMITS.maxReps) return { reps: every(value), lowConfidence: true };
  return null;
}

const inLimits = (s: ParsedSet) =>
  Number.isInteger(s.reps) &&
  s.reps >= IMPORT_LIMITS.minReps &&
  s.reps <= IMPORT_LIMITS.maxReps &&
  (s.weightKg === null || (s.weightKg >= 0 && s.weightKg <= IMPORT_LIMITS.maxWeightKg));

/**
 * Parse one line into sets, or null when nothing set-like is found. A
 * reading with any set outside the import limits counts as unreadable, so
 * the preview reports the line instead of offering sets the commit rejects.
 */
export function parseSetsLine(rawLine: string): ParsedSet[] | null {
  const perSide = PER_SIDE.test(rawLine);
  const sets = readSetsLine(perSide ? rawLine.replace(PER_SIDE, " ") : rawLine);
  if (!sets || sets.length === 0 || !sets.every(inLimits)) return null;
  const raw = rawLine.trim();
  return perSide ? sets.map((s) => ({ ...s, raw, perSide: true })) : sets;
}

/** "70kg ps 1199": the weight is per side (pro Seite). Kept as written. */
const PER_SIDE = /(?:^|\s)(?:ps|p\.s\.|pro seite|per side)(?=\s|$)/i;

function readSetsLine(rawLine: string): ParsedSet[] | null {
  let type: ParsedSetType = "WORKING";
  let text = rawLine.trim();
  const warmup = /^(?:w|wu|warmup|warm-up|aufwärmen|aufwaermen)[:\s]+/i.exec(text);
  if (warmup) {
    type = "WARMUP";
    text = text.slice(warmup[0].length);
  }
  text = normalizeSetText(text);
  if (!text || !/\d/.test(text)) return null;
  const raw = rawLine.trim();

  const counted = (weight: number | null, n: string, reps: string) => {
    const result = readReps(reps, +n);
    return result
      ? result.reps.map((r) => set(weight, r, raw, type, result.lowConfidence))
      : null;
  };

  // A. "3x8 @ 80kg" / "3x8 mit 80" (reps may be joined: "3x888 @ 80")
  let match = /^(\d{1,2})\s*x\s*(\d{1,12})\s*(?:@|mit|at)\s*(\d+(?:\.\d+)?)\s*(?:kg)?$/.exec(text);
  if (match) {
    const sets = counted(+match[3], match[1], match[2]);
    if (sets) return sets;
  }

  // B. "80 kg 3x8" / "80kg: 3x8" / "80kg 3x888"
  match = /^(\d+(?:\.\d+)?)\s*kg\s*[:,]?\s*(\d{1,2})\s*x\s*(\d{1,12})$/.exec(text);
  if (match) {
    const sets = counted(+match[1], match[2], match[3]);
    if (sets) return sets;
  }

  // B2. "3x8 80kg" (kg marker required to disambiguate)
  match = /^(\d{1,2})\s*x\s*(\d{1,12})\s+(\d+(?:\.\d+)?)\s*kg$/.exec(text);
  if (match) {
    const sets = counted(+match[3], match[1], match[2]);
    if (sets) return sets;
  }

  // C. "80 kg 8/8/7" / "80kg: 8, 8, 7"
  match = /^(\d+(?:\.\d+)?)\s*kg\s*[:,]?\s*(.+)$/.exec(text);
  if (match) {
    const weight = +match[1];
    const rest = match[2].trim();
    const reps = repsList(rest);
    if (reps) return reps.map((r) => set(weight, r, raw, type));
    // C1. "100 kg 101010" (joined per-set reps) / "100 kg 12" (one set)
    const token = readReps(rest, null);
    if (token) {
      return token.reps.map((r) => set(weight, r, raw, type, token.lowConfidence));
    }
  }

  // C2. "8/8/7 @ 80kg" / "8, 8, 7 mit 80 kg"
  match = /^(.+?)\s*(?:@|mit|at)\s*(\d+(?:\.\d+)?)\s*(?:kg)?$/.exec(text);
  if (match) {
    const reps = repsList(match[1].trim());
    if (reps) return reps.map((r) => set(+match![2], r, raw, type));
  }

  // D. pair sequence: "80x8 80x8 77.5x6" (weight-first pairs)
  if (/^(?:\d+(?:\.\d+)?\s*x\s*\d{1,3}[\s,]*)+$/.test(text)) {
    const pairs = [...text.matchAll(/(\d+(?:\.\d+)?)\s*x\s*(\d{1,3})/g)];
    // Weight × reps, where a 3-digit reps run is joined per-set reps.
    const weightTimesReps = (weight: string, reps: string, flag: boolean) => {
      const token = readReps(reps, null);
      return token
        ? token.reps.map((r) => set(+weight, r, raw, type, flag || token.lowConfidence))
        : null;
    };
    if (pairs.length > 1) {
      const groups = pairs.map(([, weight, reps]) => weightTimesReps(weight, reps, false));
      return groups.every((group) => group !== null) ? groups.flat() : null;
    }
    // E. a single "AxB"
    const [, a, b] = pairs[0];
    if (!a.includes(".") && +a <= 6) {
      // sets × reps, bodyweight ("3x10", or joined "3x655" = 6, 5, 5)
      const result = readReps(b, +a);
      return result
        ? result.reps.map((r) => set(null, r, raw, type, result.lowConfidence || +b <= 6))
        : null;
    }
    return weightTimesReps(a, b, +a < 25);
  }

  // F. bare reps list: "12/10/8" → bodyweight sets
  const bare = repsList(text);
  if (bare) return bare.map((r) => set(null, r, raw, type));

  // G. multi-group "weight, then work" notation (see parseSetGroups)
  return parseSetGroups(text, raw, type);
}

/**
 * Sets × average reps → per-set reps, higher sets first. Notes shorthand
 * such as "3*6,33" records 3 sets averaging 6.33 reps, i.e. 19 reps in
 * total, which becomes 7, 6, 6. Total reps (and so volume) are exact; the
 * split across sets is the assumption.
 */
export function distributeReps(sets: number, average: number): number[] | null {
  const total = Math.round(sets * average);
  if (sets < 1 || total < sets) return null;
  const base = Math.floor(total / sets);
  const extra = total - base * sets;
  return Array.from({ length: sets }, (_, index) => base + (index < extra ? 1 : 0));
}

/**
 * Multi-group lines written as "weight, then the work done with it":
 *   "90kgx6x2 100kgx3x2"   weight × reps × sets (× sets optional: "95kgx6")
 *   "140kg 3x5,33"         weight, then sets × average reps
 *   "26kg 66 16kg 8"       weight, then (joined) reps: 26 × 6, 6; 16 × 8
 *   "45kg10"               weight and reps written together
 *   "3x10,66", "10 10"     no weight: bodyweight (or unrecorded) sets
 * A weight applies to everything after it until the next weight. Strict:
 * every token must fit one of these shapes and every weight needs reps,
 * otherwise the line is left unread rather than partly guessed.
 */
function parseSetGroups(
  text: string,
  raw: string,
  type: ParsedSetType,
): ParsedSet[] | null {
  const tokens = text
    .replace(/(\d)\s+kg/g, "$1kg")
    .split(/\s+/)
    .filter(Boolean);
  const sets: ParsedSet[] = [];
  let weight: number | null = null;
  let weightUsed = true;

  const add = (reading: RepsReading | null) => {
    if (!reading) return false;
    for (const r of reading.reps) sets.push(set(weight, r, raw, type, reading.lowConfidence));
    weightUsed = true;
    return true;
  };

  for (const token of tokens) {
    const weighted = /^(\d+(?:[.,]\d+)?)kg(?:x?(\d{1,12})(?:x(\d{1,2}))?)?$/.exec(token);
    if (weighted) {
      if (!weightUsed) return null; // two weights in a row: ambiguous
      weight = Number(weighted[1].replace(",", "."));
      weightUsed = false;
      if (weighted[2] === undefined) continue;
      const count = weighted[3] === undefined ? null : Number(weighted[3]);
      if (count !== null && (count < 1 || count > MAX_GROUP_SETS)) return null;
      if (!add(readReps(weighted[2], count))) return null;
      continue;
    }

    const work = /^(\d{1,2})x(\d{1,12}|\d{1,3}[.,]\d{1,2})$/.exec(token);
    if (work) {
      const count = Number(work[1]);
      if (count < 1 || count > MAX_GROUP_SETS) return null;
      if (!add(readReps(work[2], count))) return null;
      continue;
    }

    if (/^\d{1,12}$/.test(token)) {
      if (!add(readReps(token, null))) return null;
      continue;
    }

    return null;
  }

  if (!weightUsed || sets.length === 0) return null;
  return sets;
}

// ── Document walking ──────────────────────────────────────────────────

function looksLikeExerciseName(text: string): boolean {
  return !/\d/.test(text) && /[a-zä-üß]{2,}/i.test(text);
}

/** Does this line carry parseable sets, alone or inline after a name? */
function carriesSets(text: string): boolean {
  if (parseSetsLine(text)) return true;
  const inline = INLINE_EXERCISE.exec(text);
  return inline !== null && parseSetsLine(inline[2]) !== null;
}

const INLINE_EXERCISE =
  /^([a-zä-üß][a-zä-üß\s\-.()äöüß]*?)\s*[:\-]?\s+(\d.*)$/i;

const WEIGHT_ONLY = /^\d+(?:[.,]\d+)?\s*kg$/i;

export function parseNotesText(
  text: string,
  options: { today: string },
): ParseResult {
  const { today } = options;
  const workouts: ParsedWorkout[] = [];
  const unmatchedLines: ParseResult["unmatchedLines"] = [];
  let current: ParsedWorkout | null = null;
  let currentExercise: ParsedExercise | null = null;
  let lastYear: number | null = null;

  const contentLines = text
    .split(/\r?\n/)
    .map((raw, index) => ({ text: raw.trim(), lineNumber: index + 1 }))
    .filter((line) => line.text.length > 0);

  for (let i = 0; i < contentLines.length; i++) {
    const { text: line, lineNumber } = contentLines[i];

    const header = parseDateHeader(line, { today, lastYear });
    if (header !== null) {
      lastYear = +header.date.slice(0, 4);
      // "28.04.24 Push Kyoto" → name "Push", location "Kyoto".
      const title = splitWorkoutTitle(header.title ?? "");
      current = {
        date: header.date,
        rawDate: line,
        name: title.name,
        location: title.location,
        durationMin: header.durationMin,
        exercises: [],
        issues: [],
      };
      currentExercise = null;
      workouts.push(current);
      continue;
    }

    if (!current) {
      unmatchedLines.push({ lineNumber, text: line });
      continue;
    }

    const sets = parseSetsLine(line);
    if (sets) {
      if (!currentExercise) {
        current.issues.push(`Sets before any exercise name: “${line}”`);
        unmatchedLines.push({ lineNumber, text: line });
        continue;
      }
      currentExercise.sets.push(...sets);
      continue;
    }

    // "Bench 80x8 80x8" — name and sets on one line.
    const inline = INLINE_EXERCISE.exec(line);
    if (inline) {
      const rawName = inline[1].replace(/[:\-]\s*$/, "").trim();
      const inlineSets = parseSetsLine(inline[2]);
      if (inlineSets) {
        currentExercise = { rawName, sets: inlineSets, notes: null, issues: [] };
        current.exercises.push(currentExercise);
        continue;
      }
      // "Schulterdrücken 32kg": a weight but no reps — nothing to import,
      // but say so precisely instead of calling the line unreadable.
      if (WEIGHT_ONLY.test(inline[2].trim())) {
        current.issues.push(
          `${rawName}: weight without reps (“${inline[2].trim()}”) — skipped`,
        );
        currentExercise = null;
        continue;
      }
    }

    if (looksLikeExerciseName(line)) {
      const name = line.replace(/:$/, "").trim();
      // A short first line after the date is the workout title — but only
      // when the NEXT line doesn't carry sets (one-token lookahead:
      // "Push / Bench Press / 80x8" → title; "Klimmzüge / 3x8" → exercise).
      const next = contentLines[i + 1];
      const nextCarriesSets = next !== undefined && carriesSets(next.text);
      if (
        current.name === null &&
        current.exercises.length === 0 &&
        name.length <= 24 &&
        name.split(/\s+/).length <= 3 &&
        !nextCarriesSets
      ) {
        current.name = name;
        continue;
      }
      currentExercise = { rawName: name, sets: [], notes: null, issues: [] };
      current.exercises.push(currentExercise);
      continue;
    }

    // Digits that didn't parse as sets: isolate, never guess.
    if (currentExercise) {
      currentExercise.issues.push(`Couldn’t read “${line}”`);
    } else {
      current.issues.push(`Couldn’t read “${line}”`);
    }
    unmatchedLines.push({ lineNumber, text: line });
  }

  // A "title" with no exercises after it was probably an exercise with
  // unparsed sets — keep it visible either way via issues.
  for (const workout of workouts) {
    workout.exercises = workout.exercises.filter((exercise) => {
      if (exercise.sets.length === 0) {
        workout.issues.push(`No sets found for “${exercise.rawName}”`);
        return false;
      }
      if (exercise.sets.some((set) => set.perSide)) exercise.notes = "per side";
      return true;
    });
  }

  return { workouts, unmatchedLines };
}
