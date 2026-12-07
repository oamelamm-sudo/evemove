import { describe, expect, it } from "vitest";
import {
  generateQuranQuestionBank,
  levelOfSortOrder,
  LEVEL_BLOCK,
  questionIdentity,
  type SurahData,
} from "@/lib/quran-question-bank";

// Synthetic Mushaf-shaped data: 114 surahs whose verses are unique per surah.
const words = ["نور", "هدى", "رحمة", "صبر", "حق", "علم", "ذكر", "خير", "سلام", "بيان"];
const surahs: SurahData[] = Array.from({ length: 114 }, (_, index) => {
  const id = index + 1;
  const total = 3 + (id % 17);
  return {
    id,
    name: `سورة${id}`,
    total_verses: total,
    type: id % 4 === 0 ? "medinan" : "meccan",
    verses: Array.from({ length: total }, (_, verse) => ({
      id: verse + 1,
      text: `${words[id % 10]} ${words[(id + verse) % 10]} قول ${"م".repeat(id)} ${"ك".repeat(verse + 1)} تمام`,
    })),
  };
});

describe("Quran question bank", () => {
  const bank = generateQuranQuestionBank(surahs);

  it("produces a large bank of valid four-option questions", () => {
    expect(bank.length).toBeGreaterThan(200);
    for (const question of bank) {
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.correct_index).toBeGreaterThanOrEqual(0);
      expect(question.correct_index).toBeLessThan(4);
      expect(question.source).toContain("المصحف الشريف");
    }
  });

  it("reads every answer from the Mushaf data", () => {
    for (const question of bank) {
      const answer = question.options[question.correct_index]!;
      const count = question.prompt.match(/^كم عدد آيات سورة (.+)؟$/);
      if (count) expect(answer).toBe(String(surahs.find((s) => s.name === count[1])!.total_verses));
      const verse = question.prompt.match(/﴿(.+)﴾/);
      if (verse) expect(surahs.find((s) => s.name === answer)!.verses.some((v) => v.text === verse[1])).toBe(true);
      const byNumber = question.prompt.match(/^ما السورة رقم (\d+) /);
      if (byNumber) expect(answer).toBe(surahs[Number(byNumber[1]) - 1]!.name);
    }
  });

  it("never repeats a question and covers all four levels", () => {
    expect(new Set(bank.map(questionIdentity)).size).toBe(bank.length);
    expect(new Set(bank.map((question) => question.level))).toEqual(new Set([1, 2, 3, 4]));
  });

  it("is identical every time it is generated", () => {
    expect(generateQuranQuestionBank(surahs)).toEqual(bank);
  });

  it("stores the level in sort_order", () => {
    expect(levelOfSortOrder(3 * LEVEL_BLOCK + 17)).toBe(3);
    expect(levelOfSortOrder(2)).toBeNull();
  });

  it("refuses incomplete Mushaf data", () => {
    expect(() => generateQuranQuestionBank(surahs.slice(0, 50))).toThrow();
  });
});
