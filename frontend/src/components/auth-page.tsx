"use client";

import type { ReactNode } from "react";
import { useSession } from "@/lib/session";
import { Redirect } from "./redirect";

/** The frame of the sign-in and sign-up pages. A signed-in visitor goes to their documents. */
export function AuthPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  const session = useSession();
  if (session) return <Redirect to="/documents/" />;
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="relative hidden overflow-hidden bg-brand-navy px-12 py-14 text-white lg:flex lg:flex-col">
        <p className="text-xl font-semibold tracking-tight">Prelegal</p>
        <div className="mt-auto max-w-md">
          <p className="text-4xl leading-tight font-semibold text-balance">
            Tell us about the deal. Get a draft agreement to review.
          </p>
          <p className="mt-5 text-white/75">
            Eleven Common Paper agreements, from NDAs to cloud service terms. Answer a few questions in a chat or a form,
            watch the document fill in, and download it as a PDF.
          </p>
        </div>
        <SamplePage />
      </section>
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <p className="text-lg font-semibold tracking-tight text-brand-navy lg:hidden">Prelegal</p>
          <h1 className="mt-6 text-3xl font-semibold text-brand-navy lg:mt-0">{title}</h1>
          <p className="mt-2 mb-8 text-muted">{intro}</p>
          {session === null && children}
        </div>
      </section>
    </main>
  );
}

/** A corner of a cover page, to show what the product makes. */
function SamplePage() {
  return (
    <div aria-hidden="true" className="mt-12 -mb-24 ml-auto w-80 rotate-[-4deg] bg-white px-8 pt-8 pb-28 font-serif text-[0.7rem] leading-relaxed text-black shadow-2xl">
      <p className="border-l-4 border-brand-yellow pl-2 font-sans text-[0.6rem] font-semibold text-brand-navy">
        Draft, subject to legal review
      </p>
      <p className="mt-4 text-base font-bold">Mutual Non-Disclosure Agreement</p>
      <p className="mt-3 font-bold">Effective Date</p>
      <p className="text-pen">December 4, 2026</p>
      <p className="mt-2 font-bold">Governing Law</p>
      <p className="text-pen">Delaware</p>
      <p className="mt-2 font-bold">Purpose</p>
      <p>
        <span className="bg-highlighter px-1">Purpose</span>
      </p>
    </div>
  );
}
