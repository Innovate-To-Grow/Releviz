"use client";

import { useContext } from "react";
import LoadingState from "@/components/feedback/LoadingState";
import Panel from "@/components/ui/Panel";
import EventContext from "@/components/event/EventContext";
import { useAuth } from "@/components/auth/AuthContext";
import { useScheduleDraft } from "@/components/autosave/useScheduleDraft";
import { useSchedulePainting } from "@/components/autosave/useSchedulePainting";
import { useResponseDeadline } from "@/components/response/useResponseDeadline";
import { useMemberResponse } from "@/components/response/useMemberResponse";
import { JoinEvent } from "@/components/response/JoinEvent";
import { ResponseHeader } from "@/components/response/ResponseHeader";
import { MemberAvailability } from "@/components/response/MemberAvailability";
import { SubmissionStatus } from "@/components/response/SubmissionStatus";

const NOOP = () => {};

function ParticipantView() {
  const {
    event,
    setEvent = NOOP,
    numSlots,
    respondIntent = false,
    consumeRespondIntent = NOOP,
  } = useContext(EventContext);
  const { user, loading: authLoading, getToken } = useAuth();

  const responseChangesDisabled = useResponseDeadline(event);
  const { bufferRef, draft } = useScheduleDraft();
  const response = useMemberResponse({
    event,
    setEvent,
    user,
    getToken,
    respondIntent,
    consumeRespondIntent,
    responseChangesDisabled,
    bufferRef,
    draftSaveState: draft.draftSaveState,
  });
  const painting = useSchedulePainting({
    event,
    bufferRef,
    queueAutosave: response.queueAutosave,
    responseChangesDisabled,
    numSlots,
  });
  if (authLoading || !user) {
    return (
      <main className="page-shell" aria-busy="true">
        <LoadingState label="Loading..." />
      </main>
    );
  }

  if (!response.joined)
    return (
      <JoinEvent
        event={event}
        user={user}
        startsAvailable={painting.startsAvailable}
        joinError={response.joinError}
        handleJoin={response.handleJoin}
      />
    );

  return (
    <main className="page-shell page-shell--wide participant-workspace">
      <ResponseHeader
        participantName={response.participantName}
        submitted={draft.submitted}
        startsAvailable={painting.startsAvailable}
        handleRefresh={response.handleRefresh}
        isRefreshing={response.isRefreshing}
      />

      {/* Participants only ever see and edit their own calendar; group
          availability is the organizer's view. */}
      <div className="participant-columns">
        <Panel
          as="section"
          className="participant-editor"
          aria-labelledby="participant-editor-title"
          title="Mark times as"
          titleId="participant-editor-title"
          headingLevel={3}
        >
          <div className="d-flex flex-column gap-3">
            <MemberAvailability
              event={event}
              painting={painting}
              draft={draft}
              responseChangesDisabled={responseChangesDisabled}
            />
            <SubmissionStatus
              event={event}
              responseChangesDisabled={responseChangesDisabled}
              draft={draft}
              response={response}
            />
          </div>
        </Panel>
      </div>
    </main>
  );
}

export default ParticipantView;
