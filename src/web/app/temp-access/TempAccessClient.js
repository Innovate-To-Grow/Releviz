"use client";

import { useSearchParams } from "next/navigation";
import EventDetailsGrid from "@/components/event/EventDetailsGrid";
import Alert from "@/components/feedback/Alert";
import Panel from "@/components/ui/Panel";
import StatusBadge from "@/components/feedback/StatusBadge";
import { useScheduleDraft } from "@/components/autosave/useScheduleDraft";
import { useTemporarySession } from "@/components/temporaryAccess/session/useTemporarySession";
import { useInvitationLink } from "@/components/temporaryAccess/session/useInvitationLink";
import { useTemporaryAvailability } from "@/components/temporaryAccess/session/useTemporaryAvailability";
import { useExitSession } from "@/components/temporaryAccess/session/useExitSession";
import { AccessStatus } from "@/components/temporaryAccess/views/AccessStatus";
import {
  AccessHeader,
  ResponseHeading,
} from "@/components/temporaryAccess/views/AccessHeader";
import { TemporaryEditor } from "@/components/temporaryAccess/views/TemporaryEditor";
import { TemporarySubmission } from "@/components/temporaryAccess/views/TemporarySubmission";

export default function TempAccessClient() {
  const searchParams = useSearchParams();
  const eventCode = (searchParams.get("code") || "").trim();
  const urlInvitation = (searchParams.get("invitation") || "").trim();

  const { bufferRef, draft } = useScheduleDraft();
  const session = useTemporarySession({
    urlInvitation,
    eventCode,
    bufferRef,
    saveConflict: draft.saveConflict,
  });
  const { phase, setPhase, applyAccessPayload, sessionEndMessage } = session;
  const { openError, retryOpening } = useInvitationLink({
    eventCode,
    urlInvitation,
    setPhase,
    applyAccessPayload,
  });
  const availability = useTemporaryAvailability({
    session,
    eventCode,
    bufferRef,
    draft,
  });
  const exit = useExitSession({ session, eventCode, availability });
  if (!eventCode || phase !== "access")
    return (
      <AccessStatus
        eventCode={eventCode}
        phase={phase}
        openError={openError}
        retryOpening={retryOpening}
        sessionEndMessage={sessionEndMessage}
      />
    );
  const { event, participant } = session.access;
  const { submitted } = draft;

  return (
    <main className="temp-access-page">
      <AccessHeader exit={exit} />

      <div className="page-shell page-shell--wide">
        <ResponseHeading
          event={event}
          participant={participant}
          startsAvailable={availability.painting.startsAvailable}
          exit={exit}
        />

        <div className="d-flex flex-column gap-4">
          <Panel as="div">
            <EventDetailsGrid event={event} />
          </Panel>

          {/* Temporary participants only see and edit their own calendar. */}
          <div className="participant-columns">
            <Panel
              as="section"
              aria-labelledby="your-schedule-heading"
              headingLevel={2}
              titleId="your-schedule-heading"
              title="Your schedule"
              description="Changes save automatically to the shared response."
              actions={
                submitted ? (
                  <StatusBadge status="submitted">Submitted</StatusBadge>
                ) : null
              }
            >
              <div className="d-flex flex-column gap-3">
                <TemporaryEditor
                  event={event}
                  availability={availability}
                  draft={draft}
                  leavingPage={exit.leavingPage}
                />
                <TemporarySubmission
                  session={session}
                  availability={availability}
                  draft={draft}
                  leavingPage={exit.leavingPage}
                />
              </div>
            </Panel>
          </div>

          <Alert as="aside" variant="info" role={null}>
            This session can only access this event. Create a full account to
            manage all of your events in one place.
          </Alert>
        </div>
      </div>
    </main>
  );
}
