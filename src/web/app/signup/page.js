"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import ContinueWithEmailPage from "@/components/auth/ContinueWithEmailPage";
import AppHeader from "@/components/layout/AppHeader";
import LoadingState from "@/components/feedback/LoadingState";
import { safeNextPath } from "@/lib/shared/navigation";
import { TemporaryUpgradeSignupContent } from "@/components/signup/TemporaryUpgradeSignupContent";

function SignupContent() {
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));

  if (searchParams.get("upgrade") !== "temporary") {
    return <ContinueWithEmailPage next={next} />;
  }

  return (
    <>
      <AppHeader />
      <TemporaryUpgradeSignupContent searchParams={searchParams} next={next} />
    </>
  );
}

export default function Signup() {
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
      <SignupContent />
    </Suspense>
  );
}
