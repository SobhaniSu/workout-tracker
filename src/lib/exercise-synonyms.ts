// Built-in German names for library exercises, so mixed German/English
// training notes match from the very first import, and searching
// "Kniebeuge" finds Back Squat.
//
// Unambiguous gym vernacular only. A recognized name imports without a
// "check" badge, so a wrong entry here would silently misfile history.
// Ambiguous names (Rudern, Schulterdrücken, Bizeps Curls, Reverse
// Butterfly) are deliberately absent: the user maps those once and the
// importer remembers the choice as a learned alias, which takes precedence
// over anything listed here.
//
// Keys are canonical library names (prisma/seed.ts). Umlaut-free spellings
// ("Bankdruecken") and plurals need no entries: matching normalizes both.
export const BUILT_IN_SYNONYMS: Record<string, string[]> = {
  "Barbell Bench Press": ["Bankdrücken", "Flachbankdrücken", "Langhantel-Bankdrücken"],
  "Incline Barbell Bench Press": ["Schrägbankdrücken", "Schrägbank"],
  "Dumbbell Bench Press": ["Kurzhantel-Bankdrücken", "KH Bankdrücken"],
  "Incline Dumbbell Press": ["Kurzhantel-Schrägbankdrücken", "KH Schrägbankdrücken"],
  "Back Squat": ["Kniebeuge", "Kniebeugen"],
  "Front Squat": ["Frontkniebeuge", "Frontkniebeugen"],
  Deadlift: ["Kreuzheben"],
  "Romanian Deadlift": ["Rumänisches Kreuzheben"],
  "Lateral Raise": ["Seitheben", "Seitenheben"],
  "Front Raise": ["Frontheben"],
  "Leg Extension": ["Beinstrecker"],
  "Leg Curl": ["Beinbeuger"],
  "Leg Press": ["Beinpresse"],
  "Standing Calf Raise": ["Wadenheben", "Wadenheben stehend"],
  "Seated Calf Raise": ["Wadenheben sitzend"],
  "Pull-Up": ["Klimmzüge", "Klimmzug"],
  "Lat Pulldown": ["Latziehen", "Latzug"],
  "Barbell Row": ["Langhantelrudern", "Vorgebeugtes Rudern"],
  "Seated Cable Row": ["Kabelrudern", "Rudern am Kabel"],
  "Dumbbell Row": ["Kurzhantelrudern", "Einarmiges Rudern"],
  "Barbell Curl": ["Langhantelcurls", "Langhantel Curls"],
  "Dumbbell Curl": ["Kurzhantelcurls", "Kurzhantel Curls"],
  "Hammer Curl": ["Hammercurls"],
  "Triceps Pushdown": ["Trizepsdrücken", "Trizepsdrücken am Kabel"],
  Lunge: ["Ausfallschritte", "Ausfallschritt"],
  Dip: ["Dipp", "Dipps"],
  "Push-Up": ["Liegestütze", "Liegestütz"],
  "Back Extension": ["Rückenstrecker"],
  "Barbell Shrug": ["Schulterheben"],
  "Hanging Leg Raise": ["Beinheben hängend"],
  Plank: ["Unterarmstütz"],
  "Rowing Machine": ["Rudergerät"],
  Running: ["Laufen", "Joggen"],
  Cycling: ["Radfahren", "Fahrrad"],
};

export function builtInSynonyms(exerciseName: string): string[] {
  return BUILT_IN_SYNONYMS[exerciseName] ?? [];
}
