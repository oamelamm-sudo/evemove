import { describe, it, expect } from "vitest";
import { calculateScore, normalizeArabic, videoEmbed } from "@/lib/library";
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
});
