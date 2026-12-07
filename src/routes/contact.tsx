import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageHead } from "@/lib/library";

export const Route = createFileRoute("/contact")({
  beforeLoad: () => {
    throw redirect({ to: "/login" });
  },
  head: () => pageHead("تسجيل دخول المسؤول", "صفحة إدارة الموقع."),
  component: () => null,
});
