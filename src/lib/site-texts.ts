import { useQuery } from "@tanstack/react-query";
import { libraryOptions } from "./library";

/**
 * Site texts the administrator can edit from «لوحة الإدارة ← نصوص الموقع».
 * They are stored in site_settings (key → value). An empty value means the built-in default,
 * so the site looks exactly the same until a text is changed.
 */
export const SITE_TEXTS = [
  { key: "site_text_hero_title", label: "العنوان الرئيسي في الصفحة الرئيسية", fallback: "كلية التربية النوعية", multiline: false },
  { key: "site_text_hero_subtitle", label: "العنوان الفرعي", fallback: "نور المعرفة، وطريقك إلى الإيمان", multiline: false },
  {
    key: "site_text_hero_text",
    label: "فقرة التعريف بالموقع",
    fallback:
      "رحلةٌ في رحاب القرآن والسنة، تتعلّم فيها دينك من مصادر موثوقة، وتجد ما يطمئن قلبك وينير حياتك.",
    multiline: true,
  },
  { key: "site_text_hero_trust", label: "سطر التوثيق أسفل الأزرار", fallback: "محتوى موثّق من القرآن الكريم والسنة الصحيحة", multiline: false },
  { key: "site_text_footer", label: "نص حقوق الموقع في التذييل", fallback: "© كلية التربية النوعية ٢٠٢٦", multiline: false },
] as const;

export type SiteTextKey = (typeof SITE_TEXTS)[number]["key"];

export function siteTextFallback(key: SiteTextKey) {
  return SITE_TEXTS.find((text) => text.key === key)?.fallback ?? "";
}

export function useSiteText(key: SiteTextKey) {
  const { data } = useQuery(libraryOptions);
  const value = data?.siteTexts?.[key]?.trim();
  return (value || siteTextFallback(key)).replaceAll("اعرف دينك", "كلية التربية النوعية");
}
