import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import Panel from "@/components/ui/Panel";
import { SaveIcon, SuccessIcon } from "@/components/ui/icons";
import { SectionIntro } from "@/components/settings/SectionIntro";

export function ProfilePanel({ handleSave, error, current, setField, saved }) {
  return (
    <Panel
      as="form"
      id="profile"
      className="settings-section"
      onSubmit={handleSave}
    >
      <SectionIntro index="01" title="Profile">
        Update the name shown across your scheduling workspace.
      </SectionIntro>
      <div className="d-flex flex-column gap-3">
        {error && <Alert variant="danger">{error}</Alert>}
        <div className="form-row-2">
          <FormField label="First name">
            <input
              className="form-control"
              value={current.firstName}
              onChange={(event) => setField("firstName", event.target.value)}
              autoComplete="given-name"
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
        <div className="d-flex flex-wrap align-items-center justify-content-end gap-3">
          {saved && (
            <span
              className="d-inline-flex align-items-center gap-1 small text-success-emphasis"
              role="status"
              aria-live="polite"
            >
              <SuccessIcon aria-hidden="true" />
              Saved
            </span>
          )}
          <AppButton type="submit" icon={<SaveIcon />}>
            Save profile
          </AppButton>
        </div>
      </div>
    </Panel>
  );
}
