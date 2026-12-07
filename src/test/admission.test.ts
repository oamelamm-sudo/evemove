import { describe, expect, it } from "vitest";
import { admissionStatus, readAdmission } from "@/lib/admission";

describe("admission status", () => {
  const day = new Date("2026-12-03T10:00:00Z");
  it("is open by default and respects the admin switch", () => {
    expect(admissionStatus(readAdmission({}), day)).toBe("open");
    expect(admissionStatus(readAdmission({ admission_open: "false" }), day)).toBe("closed");
  });
  it("follows the registration dates", () => {
    expect(admissionStatus(readAdmission({ admission_start: "2026-12-10" }), day)).toBe("not_started");
    expect(admissionStatus(readAdmission({ admission_end: "2026-12-01" }), day)).toBe("ended");
    expect(
      admissionStatus(readAdmission({ admission_start: "2026-12-01", admission_end: "2026-12-31" }), day),
    ).toBe("open");
  });
});
