import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { AuthPage } from "@/components/auth-page";

export const metadata: Metadata = { title: "Sign in · Prelegal" };

export default function LoginPage() {
  return (
    <AuthPage title="Sign in" intro="Pick up your drafts where you left them.">
      <AuthForm mode="sign-in" />
    </AuthPage>
  );
}
