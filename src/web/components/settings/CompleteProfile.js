import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import AppHeader from "@/components/layout/AppHeader";
import FormField from "@/components/ui/FormField";
import { ArrowRightIcon } from "@/components/ui/icons";
import { isEventDestination } from "@/app/settings/destinations";

export function CompleteProfile({
  completionNext,
  handleSave,
  error,
  user,
  current,
  setField,
}) {
  const continueToEvent = isEventDestination(completionNext);

  return (
    <>
      <AppHeader pageTitle="Complete your profile" />
      <main className="auth-page auth-page-with-header profile-onboarding-page">
        <section
          className="auth-panel profile-onboarding-panel"
          aria-labelledby="profile-onboarding-heading"
        >
          <header>
            <span className="eyebrow">One last step</span>
            <h1 id="profile-onboarding-heading">Complete your profile</h1>
            <p>
              Add your name so people can recognize your response in the
              schedule.
            </p>
          </header>

          <form className="d-flex flex-column gap-3" onSubmit={handleSave}>
            {error && <Alert variant="danger">{error}</Alert>}

            <FormField label="Email address">
              <input
                className="form-control bg-body-tertiary"
                value={user.email}
                type="email"
                autoComplete="email"
                readOnly
              />
            </FormField>

            <div className="form-row-2">
              <FormField label="First name">
                <input
                  className="form-control"
                  value={current.firstName}
                  onChange={(event) =>
                    setField("firstName", event.target.value)
                  }
                  autoComplete="given-name"
                  autoFocus
                  required
                />
              </FormField>
              <FormField label="Last name">
                <input
                  className="form-control"
                  value={current.lastName}
                  onChange={(event) => setField("lastName", event.target.value)}
                  autoComplete="family-name"
                  required
                />
              </FormField>
            </div>

            <AppButton type="submit" fullWidth icon={<ArrowRightIcon />}>
              {continueToEvent ? "Continue to event" : "Continue"}
            </AppButton>
          </form>
        </section>
      </main>
    </>
  );
}
