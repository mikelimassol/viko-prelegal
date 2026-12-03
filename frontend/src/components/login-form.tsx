"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signIn } from "@/lib/session";

/** Placeholder sign-in: any email and password are accepted. */
export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showErrors, setShowErrors] = useState(false);

  const emailMissing = email.trim() === "";
  const passwordMissing = password === "";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (emailMissing || passwordMissing) {
      setShowErrors(true);
      return;
    }
    signIn(email.trim());
    router.replace("/platform/");
  }

  const inputClass =
    "mt-1 w-full rounded border border-brand-gray bg-white px-3 py-2 focus:border-brand-blue focus-visible:outline-brand-blue";

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      <div>
        <label htmlFor="email" className="block text-sm font-semibold text-brand-navy">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={showErrors && emailMissing}
          aria-describedby={showErrors && emailMissing ? "email-error" : undefined}
          className={inputClass}
        />
        {showErrors && emailMissing && (
          <p id="email-error" className="mt-1 text-sm text-error">
            Enter your email
          </p>
        )}
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-semibold text-brand-navy">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={showErrors && passwordMissing}
          aria-describedby={showErrors && passwordMissing ? "password-error" : undefined}
          className={inputClass}
        />
        {showErrors && passwordMissing && (
          <p id="password-error" className="mt-1 text-sm text-error">
            Enter your password
          </p>
        )}
      </div>
      <button
        type="submit"
        className="w-full rounded bg-brand-purple px-4 py-3 font-semibold text-white hover:opacity-90"
      >
        Sign in
      </button>
    </form>
  );
}
