import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Sign in · Prelegal" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-white px-6 py-12">
      <div className="w-full max-w-sm">
        <p className="text-sm font-semibold tracking-widest text-brand-blue uppercase">Prelegal</p>
        <h1 className="mt-2 text-3xl font-semibold text-brand-navy">Sign in</h1>
        <p className="mt-2 mb-8 text-brand-gray">Draft legal agreements from standard templates.</p>
        <LoginForm />
      </div>
    </main>
  );
}
