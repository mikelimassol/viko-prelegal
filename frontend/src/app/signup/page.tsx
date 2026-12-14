import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { AuthPage } from "@/components/auth-page";

export const metadata: Metadata = { title: "Create an account · Prelegal" };

export default function SignUpPage() {
  return (
    <AuthPage title="Create your account" intro="Your drafts are saved to your account as you work.">
      <AuthForm mode="sign-up" />
    </AuthPage>
  );
}
