import { describe, it, expect } from "vitest";
import { calculateScore, hasPassed, normalizeArabic, questionCountChoices, videoEmbed } from "@/lib/library";
describe("Library rules", () => {
  it("awards exactly one point per correct choice", () => {
    expect(calculateScore([0, 1, 2], [0, 3, 2])).toBe(2);
  });
  it("does not award unanswered choices", () => {
    expect(calculateScore([0, 1, 2], [])).toBe(0);
  });
  it("matches Arabic search despite diacritics", () => {
    expect(normalizeArabic("ٱلْقُرْآن")).toBe(normalizeArabic("القرآن"));
  });
  it("embeds only recognized YouTube URLs", () => {
    expect(videoEmbed("https://youtu.be/abcdefghijk")).toBe(
      "https://www.youtube-nocookie.com/embed/abcdefghijk",
    );
    expect(videoEmbed("https://evil.example/abcdefghijk")).toBeNull();
  });
  it("offers quiz lengths that exist in the bank, plus all questions", () => {
    expect(questionCountChoices(0)).toEqual([]);
    expect(questionCountChoices(3)).toEqual([3]);
    expect(questionCountChoices(10)).toEqual([10]);
    expect(questionCountChoices(14)).toEqual([10, 14]);
    expect(questionCountChoices(724)).toEqual([10, 20, 30, 50, 724]);
  });
  it("marks 60% or more as a win", () => {
    expect(hasPassed(6, 10)).toBe(true);
    expect(hasPassed(5, 10)).toBe(false);
    expect(hasPassed(0, 0)).toBe(false);
  });
});
