import AppButton from "@/components/ui/AppButton";
import FormField from "@/components/ui/FormField";
import Panel from "@/components/ui/Panel";
import { SearchIcon } from "@/components/ui/icons";
import { navigateTo } from "@/lib/shared/navigation";

export function EventCodePanel({ eventCode, setEventCode }) {
  const handleGoToEvent = () => {
    const code = eventCode.trim();
    if (code) navigateTo(`/event?code=${encodeURIComponent(code)}`);
  };

  return (
    <Panel
      title="Open an event"
      headingLevel={2}
      description="Jump straight to any event when you have its code."
    >
      <div className="d-flex flex-wrap align-items-end gap-2">
        <FormField
          label="Enter Event Code"
          id="dashboard-event-code"
          className="flex-grow-1 min-w-0"
        >
          <input
            type="text"
            className="form-control"
            autoComplete="off"
            value={eventCode}
            onChange={(event) => setEventCode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleGoToEvent();
              }
            }}
          />
        </FormField>
        <AppButton
          onClick={handleGoToEvent}
          variant="outlined"
          icon={<SearchIcon />}
        >
          Go
        </AppButton>
      </div>
    </Panel>
  );
}
