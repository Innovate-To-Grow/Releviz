import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import PageHeader from "@/components/layout/PageHeader";
import Panel from "@/components/ui/Panel";
import { SignInIcon } from "@/components/ui/icons";
import EventDetailsGrid from "@/components/event/EventDetailsGrid";

export function JoinEvent({
  event,
  user,
  startsAvailable,
  joinError,
  handleJoin,
}) {
  return (
    <main className="page-shell page-shell--narrow">
      <Panel bodyClassName="d-flex flex-column gap-3">
        <PageHeader
          headingLevel={2}
          eyebrow="Your invitation"
          title="Join Event"
          lede={
            startsAvailable
              ? "Join, mark the times that do not work for you, then submit your response."
              : "Join, mark the times that work for you, then submit your response."
          }
          className="mb-0"
        />

        <EventDetailsGrid event={event} />

        {joinError && (
          <Alert variant="danger" role="alert" className="participant-error">
            {joinError}
          </Alert>
        )}

        <AppButton
          onClick={handleJoin}
          fullWidth
          className="text-wrap"
          icon={<SignInIcon />}
        >
          Join as {user.displayName}
        </AppButton>
      </Panel>
    </main>
  );
}
