/**
 * Question bank for «رحلة مع القرآن الكريم», generated only from the Mushaf data already stored
 * on the site (quran_surahs: «المصحف الشريف، رواية حفص»): surah names, Mushaf order, verse counts
 * (Kufan count, as in the Madinah Mushaf), Makki/Madani classification and the verse text itself.
 * Nothing is invented: every correct answer is read from that data, and each question cites it.
 */

export type SurahData = {
  id: number;
  name: string;
  total_verses: number;
  type: string;
  verses: { id: number; text: string }[];
};

/** 1 سهل · 2 متوسط · 3 صعب · 4 تحدٍّ */
export type QuizLevel = 1 | 2 | 3 | 4;
export const QUIZ_LEVELS: { value: QuizLevel; label: string; hint: string }[] = [
  { value: 1, label: "سهل", hint: "للمبتدئين" },
  { value: 2, label: "متوسط", hint: "لمن يعرف الأساسيات" },
  { value: 3, label: "صعب", hint: "للمتميزين" },
  { value: 4, label: "تحدٍّ", hint: "للمحترفين" },
];

/** The level is stored in sort_order (level × 100000 + position), so no schema change is needed. */
export const LEVEL_BLOCK = 100000;
export const levelOfSortOrder = (sortOrder: number) => {
  const level = Math.floor(sortOrder / LEVEL_BLOCK);
  return level >= 1 && level <= 4 ? (level as QuizLevel) : null;
};

export type GeneratedQuestion = {
  prompt: string;
  options: string[];
  correct_index: number;
  source: string;
  level: QuizLevel;
};

const MUSHAF = "المصحف الشريف (رواية حفص عن عاصم)";

/**
 * Surahs whose Makki/Madani classification differs between scholars. They are excluded from
 * Makki/Madani questions so no question depends on a disputed classification.
 */
const DISPUTED_REVELATION_PLACE = new Set([1, 13, 22, 55, 61, 64, 76, 83, 98, 99, 112, 113, 114]);

export function normalizeQuranText(text: string) {
  return text
    .normalize("NFC")
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, "")
    .replace(/[ٱأإآ]/g, "ا")
    .replace(/[ىی]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^ء-ي\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Small deterministic PRNG so the bank is identical every time it is generated. */
function seeded(seedText: string) {
  let seed = 2166136261;
  for (const character of seedText) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickDistinct<T>(pool: T[], count: number, random: () => number, exclude: T[]): T[] {
  const candidates = pool.filter((item) => !exclude.includes(item));
  const picked: T[] = [];
  while (picked.length < count && candidates.length) {
    const index = Math.floor(random() * candidates.length);
    picked.push(candidates.splice(index, 1)[0]!);
  }
  return picked;
}

function build(
  key: string,
  prompt: string,
  correct: string,
  distractors: string[],
  source: string,
  level: QuizLevel,
): GeneratedQuestion | null {
  const options = [correct, ...distractors];
  if (options.length !== 4 || new Set(options).size !== 4) return null;
  const random = seeded(`order:${key}`);
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [options[i], options[j]] = [options[j]!, options[i]!];
  }
  return { prompt, options, correct_index: options.indexOf(correct), source, level };
}

/** Level by how well-known a surah's position is (short final surahs and the first surahs are easiest). */
function surahLevel(id: number): QuizLevel {
  if (id <= 4 || id >= 105) return 1;
  if (id <= 10 || id >= 93) return 2;
  if (id <= 36 || id >= 78) return 3;
  return 4;
}

const numberWord = (n: number) => String(n);

/** Identity of a question: same stem with the same set of options. */
export function questionIdentity(question: { prompt: string; options: unknown }) {
  const options = Array.isArray(question.options) ? question.options.map(String).sort() : [];
  return `${question.prompt.trim()}|${options.join("|")}`;
}

export function generateQuranQuestionBank(surahs: SurahData[]): GeneratedQuestion[] {
  const sorted = [...surahs].sort((a, b) => a.id - b.id);
  if (sorted.length !== 114) throw new Error("بيانات المصحف غير مكتملة (يجب أن تكون 114 سورة).");
  const names = sorted.map((surah) => surah.name);
  const questions: GeneratedQuestion[] = [];
  const add = (question: GeneratedQuestion | null) => {
    if (question) questions.push(question);
  };

  // Index every verse once, to keep only verses whose text is unique to one surah.
  const normalizedVerses = sorted.flatMap((surah) =>
    surah.verses.map((verse) => ({ surahId: surah.id, text: normalizeQuranText(verse.text) })),
  );
  const isUniqueVerse = (surahId: number, text: string) =>
    normalizedVerses.every(
      // The full verse must not appear (as whole words) anywhere in another surah.
      (other) => other.surahId === surahId || !` ${other.text} `.includes(` ${text} `),
    );
  const eligibleVerse = (surah: SurahData, verse: { id: number; text: string }) => {
    const text = normalizeQuranText(verse.text);
    const words = text.split(" ").length;
    return text.length >= 16 && text.length <= 120 && words >= 3 && isUniqueVerse(surah.id, text);
  };

  for (const surah of sorted) {
    const random = seeded(`surah:${surah.id}`);
    const level = surahLevel(surah.id);

    // 1) Which surah has this position in the Mushaf?
    add(
      build(
        `by-number:${surah.id}`,
        `ما السورة رقم ${numberWord(surah.id)} في ترتيب المصحف الشريف؟`,
        surah.name,
        pickDistinct(names, 3, random, [surah.name]),
        `${MUSHAF} — ترتيب السور`,
        level,
      ),
    );

    // 2) What is the position of this surah?
    const nearby = [-3, -2, -1, 1, 2, 3, 4]
      .map((delta) => surah.id + delta)
      .filter((n) => n >= 1 && n <= 114)
      .map(String);
    add(
      build(
        `number-of:${surah.id}`,
        `ما ترتيب سورة ${surah.name} في المصحف الشريف؟`,
        String(surah.id),
        pickDistinct(nearby, 3, random, [String(surah.id)]),
        `${MUSHAF} — ترتيب السور`,
        Math.max(level, 2) as QuizLevel,
      ),
    );

    // 3) Number of verses (Kufan count, as in the Madinah Mushaf).
    const total = surah.total_verses;
    const countPool = [...new Set(
      [-4, -3, -2, -1, 1, 2, 3, 5, 6, 10]
        .map((delta) => total + (total > 40 ? delta * 2 : delta))
        .filter((n) => n >= 3 && n !== total),
    )].map(String);
    add(
      build(
        `verse-count:${surah.id}`,
        `كم عدد آيات سورة ${surah.name}؟`,
        String(total),
        pickDistinct(countPool, 3, random, [String(total)]),
        `${MUSHAF} — عدد الآيات على العدّ الكوفي`,
        surah.id === 1 ? 1 : surah.id === 2 || surah.id >= 103 ? 2 : surah.id >= 78 ? 3 : 4,
      ),
    );

    // 4) Which surah comes next?
    const next = sorted[surah.id];
    if (next) {
      const around = names.slice(Math.max(0, surah.id - 5), surah.id + 5);
      add(
        build(
          `next:${surah.id}`,
          `ما السورة التي تلي سورة ${surah.name} في ترتيب المصحف؟`,
          next.name,
          pickDistinct(around, 3, random, [next.name, surah.name]),
          `${MUSHAF} — ترتيب السور`,
          next.id >= 100 ? 1 : surahLevel(next.id),
        ),
      );
    }

    // 5) In which surah is this verse? (opening verse, then a later verse for the challenge level)
    const opening = surah.verses.slice(0, 3).find((verse) => eligibleVerse(surah, verse));
    if (opening) {
      add(
        build(
          `verse-open:${surah.id}`,
          `في أي سورة وردت الآية: ﴿${opening.text}﴾؟`,
          surah.name,
          pickDistinct(names, 3, random, [surah.name]),
          `${MUSHAF} — سورة ${surah.name}، الآية ${opening.id}`,
          surah.id === 1 || surah.id >= 78 ? 1 : surah.id >= 36 ? 2 : 3,
        ),
      );
    }
    const middleStart = Math.floor(surah.verses.length / 2);
    const later = [...surah.verses.slice(middleStart), ...surah.verses.slice(3, middleStart)].find(
      (verse) => verse.id !== opening?.id && eligibleVerse(surah, verse),
    );
    if (later) {
      const neighbours = names.slice(Math.max(0, surah.id - 6), surah.id + 5);
      add(
        build(
          `verse-later:${surah.id}`,
          `في أي سورة وردت الآية: ﴿${later.text}﴾؟`,
          surah.name,
          pickDistinct(neighbours, 3, random, [surah.name]),
          `${MUSHAF} — سورة ${surah.name}، الآية ${later.id}`,
          surah.id >= 78 ? 3 : 4,
        ),
      );
    }
  }

  // 6) Makki / Madani — only surahs whose classification is not disputed.
  const agreed = sorted.filter((surah) => !DISPUTED_REVELATION_PLACE.has(surah.id));
  const madani = agreed.filter((surah) => surah.type === "medinan").map((surah) => surah.name);
  const makki = agreed.filter((surah) => surah.type === "meccan").map((surah) => surah.name);
  for (const name of madani) {
    add(
      build(
        `madani:${name}`,
        "أيّ السور التالية سورةٌ مدنية؟",
        name,
        pickDistinct(makki, 3, seeded(`madani:${name}`), []),
        `${MUSHAF} — تصنيف السور المكية والمدنية`,
        3,
      ),
    );
  }
  for (const name of makki.filter((_, index) => index % 3 === 0)) {
    add(
      build(
        `makki:${name}`,
        "أيّ السور التالية سورةٌ مكية؟",
        name,
        pickDistinct(madani, 3, seeded(`makki:${name}`), []),
        `${MUSHAF} — تصنيف السور المكية والمدنية`,
        2,
      ),
    );
  }

  // 7) General facts computed from the data itself.
  const totalVerses = sorted.reduce((sum, surah) => sum + surah.total_verses, 0);
  add(
    build(
      "fact:surah-count",
      "كم عدد سور القرآن الكريم؟",
      String(sorted.length),
      ["110", "112", "116"],
      `${MUSHAF} — عدد السور`,
      1,
    ),
  );
  add(
    build(
      "fact:verse-count",
      "كم عدد آيات القرآن الكريم على العدّ الكوفي (عدّ مصحف المدينة)؟",
      String(totalVerses),
      ["6666", "6214", "6348"].filter((value) => value !== String(totalVerses)),
      `${MUSHAF} — مجموع آيات السور على العدّ الكوفي`,
      3,
    ),
  );
  const longest = [...sorted].sort((a, b) => b.total_verses - a.total_verses);
  if (longest[0]!.total_verses > longest[1]!.total_verses) {
    add(
      build(
        "fact:longest",
        "ما أطول سورة في القرآن الكريم من حيث عدد الآيات؟",
        longest[0]!.name,
        [longest[1]!.name, longest[2]!.name, longest[3]!.name],
        `${MUSHAF} — عدد الآيات`,
        1,
      ),
    );
  }
  add(
    build(
      "fact:first",
      "ما أول سورة في ترتيب المصحف الشريف؟",
      sorted[0]!.name,
      [sorted[1]!.name, sorted[95]!.name, sorted[113]!.name],
      `${MUSHAF} — ترتيب السور`,
      1,
    ),
  );
  add(
    build(
      "fact:last",
      "ما آخر سورة في ترتيب المصحف الشريف؟",
      sorted[113]!.name,
      [sorted[112]!.name, sorted[111]!.name, sorted[0]!.name],
      `${MUSHAF} — ترتيب السور`,
      1,
    ),
  );

  // Unique questions only (the importer also skips questions that already exist in the quiz).
  const seen = new Set<string>();
  return questions.filter((question) => {
    const key = questionIdentity(question);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
