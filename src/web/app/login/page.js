"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import ContinueWithEmailPage from "@/components/auth/ContinueWithEmailPage";
import AppHeader from "@/components/layout/AppHeader";
import LoadingState from "@/components/feedback/LoadingState";
import { safeNextPath } from "@/lib/shared/navigation";

function LoginContent() {
  const searchParams = useSearchParams();
  const statusCode = searchParams.get("status");
  const initialStatus =
    {
      "password-reset": "Password reset complete. Continue with your email.",
      "password-changed":
        "Password changed. Continue with your email on this device.",
      "signed-out-all": "All devices have been signed out.",
      "account-deleted": "Your account has been deleted.",
    }[statusCode] || "";

  return (
    <ContinueWithEmailPage
      next={safeNextPath(searchParams.get("next"))}
      initialStatus={initialStatus}
    />
  );
}

export default function Login() {
  return (
    <Suspense
      fallback={
        <>
          <AppHeader />
          <main className="auth-page auth-page-with-header">
            <section className="auth-panel">
              <LoadingState label="Loading..." className="p-0" />
            </section>
          </main>
        </>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
