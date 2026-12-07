import { queryOptions } from "@tanstack/react-query";
import { getLibrary } from "./library.functions";
export const libraryOptions = queryOptions({
  queryKey: ["library"],
  queryFn: () => getLibrary(),
  staleTime: 30000,
});
export function normalizeArabic(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .trim()
    .toLowerCase();
}
export function calculateScore(correct: number[], answers: number[]) {
  return correct.reduce((score, value, index) => score + (value === answers[index] ? 1 : 0), 0);
}
export function videoEmbed(url: string) {
  try {
    const u = new URL(url);
    let id = "";
    if (u.hostname === "youtu.be") id = u.pathname.slice(1);
    else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(u.hostname))
      id = u.searchParams.get("v") ?? u.pathname.split("/").at(-1) ?? "";
    return /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  } catch {
    return null;
  }
}
export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} | كلية التربية النوعية` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} | كلية التربية النوعية` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}

export function videoThumbnail(url: string) {
  const embed = videoEmbed(url);
  if (!embed) return null;
  const id = embed.split("/").at(-1);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
}

/** Quiz length choices: 10/20/30/50 when available, plus "all questions" when fewer are left. */
export const QUIZ_LENGTHS = [10, 20, 30, 50] as const;
export function questionCountChoices(available: number) {
  const choices: number[] = QUIZ_LENGTHS.filter((number) => number <= available);
  if (available > 0 && !choices.includes(available)) choices.push(available);
  return choices.sort((a, b) => a - b);
}

/** Pass mark for «فائز»: 60% or more correct answers. */
export const PASS_PERCENTAGE = 60;
export const hasPassed = (score: number, total: number) =>
  total > 0 && (score / total) * 100 >= PASS_PERCENTAGE;
