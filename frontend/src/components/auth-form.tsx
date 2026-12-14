"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiError } from "@/lib/api";
import { signIn, signUp } from "@/lib/session";
import { buttonClass } from "./ui/button";
import { Notice } from "./ui/notice";

export const MIN_PASSWORD_LENGTH = 8;

type Mode = "sign-in" | "sign-up";

/** Sign in, or create an account; both open the document list. */
export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const signingUp = mode === "sign-up";

  const errors: Record<string, string> = {};
  if (signingUp && !name.trim()) errors.name = "Enter your name";
  if (!email.trim()) errors.email = "Enter your email";
  else if (signingUp && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) errors.email = "Enter an email like name@company.com";
  if (!password) errors.password = signingUp ? "Choose a password" : "Enter your password";
  else if (signingUp && password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  const shown = showErrors ? errors : {};

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (Object.keys(errors).length > 0) {
      setShowErrors(true);
      return;
    }
    setSubmitting(true);
    setFailure(null);
    try {
      if (signingUp) await signUp(name.trim(), email.trim(), password);
      else await signIn(email.trim(), password);
      router.replace("/documents/");
    } catch (error) {
      setFailure(error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      {failure && <Notice>{failure}</Notice>}
      {signingUp && (
        <TextField id="name" label="Your name" autoComplete="name" value={name} onChange={setName} error={shown.name} />
      )}
      <TextField id="email" label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={shown.email} />
      <TextField
        id="password"
        label="Password"
        type="password"
        autoComplete={signingUp ? "new-password" : "current-password"}
        hint={signingUp ? `At least ${MIN_PASSWORD_LENGTH} characters` : undefined}
        value={password}
        onChange={setPassword}
        error={shown.password}
      />
      <button type="submit" disabled={submitting} className={buttonClass("submit", "w-full py-3")}>
        {signingUp ? (submitting ? "Creating account…" : "Create account") : submitting ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-sm text-muted">
        {signingUp ? "Already have an account? " : "New to Prelegal? "}
        <Link href={signingUp ? "/login/" : "/signup/"} className="font-semibold text-brand-blue hover:underline">
          {signingUp ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  type?: string;
  autoComplete?: string;
};

function TextField({ id, label, value, onChange, error, hint, type = "text", autoComplete }: TextFieldProps) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-brand-navy">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={described}
        className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2.5 focus:border-brand-blue aria-invalid:border-error"
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-error">
          {error}
        </p>
      )}
    </div>
  );
}
