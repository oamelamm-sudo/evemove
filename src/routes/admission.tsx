import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, ClipboardCheck, Info, ListOrdered } from "lucide-react";
import { libraryOptions, pageHead } from "@/lib/library";
import {
  ADMISSION_STATUS_TEXT,
  admissionStatus,
  formatArabicDate,
  readAdmission,
} from "@/lib/admission";
import { PageTitle, Empty } from "@/components/library-ui";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admission")({
  loader: ({ context }) => context.queryClient.ensureQueryData(libraryOptions),
  head: () => pageHead("القبول والتسجيل", "شروط القبول ومواعيد التسجيل وخطواته في «كلية التربية النوعية»."),
  component: AdmissionPage,
});

const lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

function AdmissionPage() {
  const { data } = useSuspenseQuery(libraryOptions);
  const admission = readAdmission(data.siteTexts);
  const status = admissionStatus(admission);
  const empty = !admission.info && !admission.terms && !admission.steps && !admission.start && !admission.end;
  return (
    <main className="container page-main">
      <PageTitle title="القبول والتسجيل" description="شروط القبول ومواعيد التسجيل وخطواته." />
      <div className="admission-page">
        <div className={status === "open" ? "admission-status is-open" : "admission-status"}>
          <CalendarDays aria-hidden="true" />
          <div>
            <strong>{ADMISSION_STATUS_TEXT[status]}</strong>
            {(admission.start || admission.end) && (
              <span>
                {admission.start && `من ${formatArabicDate(admission.start)}`}
                {admission.start && admission.end && " "}
                {admission.end && `إلى ${formatArabicDate(admission.end)}`}
              </span>
            )}
          </div>
          {status === "open" && (
            <Button asChild><Link to="/login">سجّل حسابك الآن</Link></Button>
          )}
        </div>
        {empty ? (
          <Empty>لم تُنشر شروط القبول والتسجيل بعد.</Empty>
        ) : (
          <>
            {admission.info && (
              <section className="form-panel">
                <h2 className="account-heading"><Info /> معلومات عامة</h2>
                {lines(admission.info).map((line, index) => <p key={index} className="admission-text">{line}</p>)}
              </section>
            )}
            {admission.terms && (
              <section className="form-panel">
                <h2 className="account-heading"><ClipboardCheck /> شروط القبول</h2>
                <ul className="admission-list">
                  {lines(admission.terms).map((line, index) => <li key={index}>{line}</li>)}
                </ul>
              </section>
            )}
            {admission.steps && (
              <section className="form-panel">
                <h2 className="account-heading"><ListOrdered /> خطوات التسجيل</h2>
                <ol className="admission-list is-steps">
                  {lines(admission.steps).map((line, index) => <li key={index}>{line}</li>)}
                </ol>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
