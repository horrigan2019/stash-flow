import type { ReactNode } from "react";
import { APP_NAME, LAST_UPDATED, SUPPORT_EMAIL } from "@/lib/legal";

export function SupportEmail() {
  return <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;
}

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="legal mx-auto max-w-2xl px-5 py-10 text-[17px] leading-relaxed">
      <p className="mb-6">
        {/* A full page load on purpose: "/" is the static app from public/index.html. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="font-semibold text-[#3F6B4A]">
          ← Back to {APP_NAME}
        </a>
      </p>
      <h1 className="font-display mb-1 text-3xl font-semibold text-[#3F6B4A]">{title}</h1>
      <p className="mb-8 text-sm text-neutral-500">Last updated {LAST_UPDATED}</p>
      {children}
    </main>
  );
}
