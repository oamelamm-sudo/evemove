/**
 * Metadata stored with every quiz question.
 *
 * quiz_questions has no separate columns for the explanation and the section, and the schema is
 * managed by Lovable, so they are kept inside the existing `source` column as a small JSON object:
 *   {"v":1,"sec":"hadith","ref":"رواه البخاري ...","exp":"..."}
 * Older questions keep a plain-text source; it is read as the reference with no section.
 */
export const QUESTION_SECTIONS = [
  { value: "quran", label: "القرآن الكريم" },
  { value: "hadith", label: "الأحاديث الصحيحة" },
  { value: "seerah", label: "السيرة النبوية" },
  { value: "prophets", label: "قصص الأنبياء" },
  { value: "aqeedah", label: "العقيدة" },
  { value: "fiqh", label: "فقه العبادات" },
  { value: "akhlaq", label: "الأخلاق والآداب" },
  { value: "sahaba", label: "الصحابة والصحابيات" },
] as const;

export type QuestionSection = (typeof QUESTION_SECTIONS)[number]["value"];
export const SECTION_VALUES = QUESTION_SECTIONS.map((section) => section.value) as [
  QuestionSection,
  ...QuestionSection[],
];

export function sectionLabel(value: string) {
  return QUESTION_SECTIONS.find((section) => section.value === value)?.label ?? "غير مصنّف";
}

export type QuestionMeta = {
  /** Section value, or "" when the question was never classified. */
  section: QuestionSection | "";
  /** Source / reference of the answer. */
  reference: string;
  /** Short explanation shown in the review after the quiz ends. */
  explanation: string;
};

const isSection = (value: unknown): value is QuestionSection =>
  typeof value === "string" && SECTION_VALUES.includes(value as QuestionSection);

export function decodeQuestionSource(source: string | null | undefined): QuestionMeta {
  const text = (source ?? "").trim();
  if (text.startsWith('{"v":1')) {
    try {
      const parsed = JSON.parse(text) as { sec?: unknown; ref?: unknown; exp?: unknown };
      return {
        section: isSection(parsed.sec) ? parsed.sec : "",
        reference: typeof parsed.ref === "string" ? parsed.ref : "",
        explanation: typeof parsed.exp === "string" ? parsed.exp : "",
      };
    } catch {
      // fall through: treat as plain text
    }
  }
  return { section: "", reference: text, explanation: "" };
}

export function encodeQuestionSource(meta: QuestionMeta) {
  return JSON.stringify({
    v: 1,
    sec: meta.section,
    ref: meta.reference.trim(),
    exp: meta.explanation.trim(),
  });
}
