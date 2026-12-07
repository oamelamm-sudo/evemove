import { useQuery } from "@tanstack/react-query";
import { libraryOptions } from "./library";

/**
 * «شروط القبول والتسجيل» — stored in site_settings (admission_* keys), edited from the admin
 * dashboard and shown on the public /admission page.
 */
export const ADMISSION_KEYS = {
  open: "admission_open",
  start: "admission_start",
  end: "admission_end",
  info: "admission_info",
  terms: "admission_terms",
  steps: "admission_steps",
} as const;

export type Admission = {
  open: boolean;
  start: string;
  end: string;
  info: string;
  terms: string;
  steps: string;
};

export function readAdmission(settings: Record<string, string> | undefined): Admission {
  const get = (key: string) => (settings?.[key] ?? "").trim();
  return {
    open: get(ADMISSION_KEYS.open) !== "false",
    start: get(ADMISSION_KEYS.start),
    end: get(ADMISSION_KEYS.end),
    info: get(ADMISSION_KEYS.info),
    terms: get(ADMISSION_KEYS.terms),
    steps: get(ADMISSION_KEYS.steps),
  };
}

export type AdmissionStatus = "open" | "closed" | "not_started" | "ended";

/** Registration is open when the admin switch is on and today is inside the dates (when set). */
export function admissionStatus(admission: Admission, today = new Date()): AdmissionStatus {
  if (!admission.open) return "closed";
  const day = today.toISOString().slice(0, 10);
  if (admission.start && day < admission.start) return "not_started";
  if (admission.end && day > admission.end) return "ended";
  return "open";
}

export const ADMISSION_STATUS_TEXT: Record<AdmissionStatus, string> = {
  open: "التسجيل مفتوح الآن",
  closed: "التسجيل مغلق حالياً",
  not_started: "لم يبدأ التسجيل بعد",
  ended: "انتهت فترة التسجيل",
};

export function formatArabicDate(value: string) {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
}

export function useAdmission() {
  const { data } = useQuery(libraryOptions);
  return readAdmission(data?.siteTexts);
}
