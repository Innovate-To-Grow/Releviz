"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AppButton from "@/components/ui/AppButton";
import AppHeader from "@/components/layout/AppHeader";
import FormField from "@/components/ui/FormField";
import Panel from "@/components/ui/Panel";
import {
  AddIcon,
  ArrowRightIcon,
  GroupIcon,
  SearchIcon,
} from "@/components/ui/icons";
import { useAuth } from "@/components/auth/AuthContext";
import { AvailabilityPreview } from "@/components/home/AvailabilityPreview";
import { HomeSteps } from "@/components/home/HomeSteps";

function HomePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [eventCode, setEventCode] = useState("");

  const handleOrganize = () => {
    if (loading) return;
    router.push(user ? "/create" : "/login?next=%2Fcreate");
  };

  const handleJoin = (submitEvent) => {
    submitEvent?.preventDefault();
    if (loading) return;
    const code = eventCode.trim();
    if (!code) return;
    const eventPath = `/event?code=${encodeURIComponent(code)}`;
    router.push(
      user ? eventPath : `/login?next=${encodeURIComponent(eventPath)}`,
    );
  };

  return (
    <>
      <AppHeader />
      <main className="page-shell home-page">
        <section
          className="row g-4 g-lg-5 align-items-center home-hero"
          aria-labelledby="home-heading"
        >
          <div className="col-lg-6 home-hero-copy">
            <span className="eyebrow">
              Group scheduling without the back-and-forth
            </span>
            <h1 id="home-heading" className="display-6 fw-semibold mb-3">
              Find a time that works for everyone.
            </h1>
            <p className="lead text-secondary mb-4">
              Create a scheduling poll, share one link, and watch the best
              meeting times appear as your group responds.
            </p>

            <div className="d-flex flex-wrap align-items-center gap-3 home-hero-actions">
              <AppButton
                onClick={handleOrganize}
                icon={<AddIcon />}
                size="lg"
                disabled={loading}
                className="home-create-button"
              >
                Create a scheduling poll
              </AppButton>
              {user ? (
                <Link
                  className="btn btn-outline-secondary btn-lg app-btn home-secondary-link"
                  href="/dashboard"
                >
                  <span className="app-btn-label">Go to my dashboard</span>
                  <span className="app-btn-icon" aria-hidden="true">
                    <ArrowRightIcon />
                  </span>
                </Link>
              ) : (
                <p className="text-secondary mb-0 home-action-note">
                  Continue with your email to create a free account.
                </p>
              )}
            </div>
          </div>

          <div className="col-lg-6">
            <AvailabilityPreview />
          </div>
        </section>

        <Panel
          className="mt-5 home-join-section"
          aria-labelledby="join-heading"
        >
          <div className="row g-4 align-items-start">
            <div className="col-lg-6 d-flex gap-3 home-role-intro">
              <span
                className="empty-state__icon mb-0 flex-shrink-0 home-role-icon"
                aria-hidden="true"
              >
                <GroupIcon />
              </span>
              <div className="min-w-0">
                <span className="eyebrow">I&apos;ve been invited</span>
                <h2 id="join-heading" className="h3">
                  Open an existing poll
                </h2>
                <p className="text-secondary mb-0">
                  Use the event code from your organizer to add or update your
                  availability.
                </p>
              </div>
            </div>

            <div className="col-lg-6">
              <form className="home-code-form" onSubmit={handleJoin}>
                <FormField
                  id="event-code"
                  label="Event code"
                  help={
                    !user
                      ? "We'll verify your email, then bring you straight to the event."
                      : null
                  }
                >
                  {(fieldProps) => (
                    <div className="input-group home-code-row">
                      <input
                        {...fieldProps}
                        type="text"
                        className="form-control"
                        name="eventCode"
                        value={eventCode}
                        onChange={(event) => setEventCode(event.target.value)}
                        placeholder="e.g. ABC123"
                        autoCapitalize="characters"
                        autoComplete="off"
                        spellCheck="false"
                      />
                      <AppButton
                        type="submit"
                        icon={<SearchIcon />}
                        disabled={loading || !eventCode.trim()}
                      >
                        Open event
                      </AppButton>
                    </div>
                  )}
                </FormField>
              </form>
            </div>
          </div>
        </Panel>

        <HomeSteps />
      </main>
    </>
  );
}

export default HomePage;
