import { describe, expect, it } from "vitest";
import { curatedQuestionBank, SECTION_QUIZ } from "@/lib/curated-question-bank";
import { decodeQuestionSource, encodeQuestionSource, QUESTION_SECTIONS } from "@/lib/question-meta";
import { questionIdentity } from "@/lib/quran-question-bank";

describe("reviewed question bank", () => {
  const bank = curatedQuestionBank();

  it("has more than 100 questions covering every section and level", () => {
    expect(bank.length).toBeGreaterThanOrEqual(100);
    for (const section of QUESTION_SECTIONS) {
      expect(bank.filter((question) => question.section === section.value).length).toBeGreaterThanOrEqual(10);
      expect(SECTION_QUIZ[section.value]).toBeTruthy();
    }
    for (const level of [1, 2, 3, 4]) {
      expect(bank.filter((question) => question.level === level).length).toBeGreaterThanOrEqual(20);
    }
  });

  it("has four different options, one correct answer, an explanation and a source for each question", () => {
    for (const question of bank) {
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.correct_index).toBeGreaterThanOrEqual(0);
      expect(question.correct_index).toBeLessThan(4);
      expect(question.explanation.length).toBeGreaterThan(5);
      expect(question.reference.length).toBeGreaterThan(5);
    }
  });

  it("has no duplicated question", () => {
    expect(new Set(bank.map((question) => questionIdentity(question))).size).toBe(bank.length);
    expect(new Set(bank.map((question) => question.prompt)).size).toBe(bank.length);
  });

  it("cites al-Bukhari or Muslim for every hadith question", () => {
    for (const question of bank.filter((item) => item.section === "hadith")) {
      expect(question.reference).toMatch(/البخاري|مسلم|تدريب الراوي|ترتيب المدارك|شرح صحيح مسلم/);
    }
  });

  it("does not always put the correct answer in the same place", () => {
    const positions = new Set(bank.map((question) => question.correct_index));
    expect(positions.size).toBe(4);
  });
});

describe("question metadata in the source column", () => {
  it("round-trips the section, explanation and reference", () => {
    const meta = { section: "fiqh" as const, reference: "رواه مسلم (612)", explanation: "شرح" };
    expect(decodeQuestionSource(encodeQuestionSource(meta))).toEqual(meta);
  });
  it("reads an old plain-text source as the reference", () => {
    expect(decodeQuestionSource("صحيح البخاري، الحديث 1")).toEqual({
      section: "",
      reference: "صحيح البخاري، الحديث 1",
      explanation: "",
    });
  });
});
