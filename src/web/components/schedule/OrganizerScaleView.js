"use client";

import { useContext } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import EventContext from "@/components/event/EventContext";
import { OrganizerHeader } from "@/components/organizer/OrganizerPanels";
import {
  DeliveryRequestProgress,
  EventControls,
  OverviewPanel,
  ResultsSnapshotPanel,
} from "@/components/schedule/OrganizerScalePanels";
import RosterPanel from "@/components/schedule/RosterPanel";
import Alert from "@/components/feedback/Alert";
import LoadingState from "@/components/feedback/LoadingState";
import { useWorkspaceActions } from "@/components/workspace/useWorkspaceActions";
import { useDeliveryRequest } from "@/components/workspace/useDeliveryRequest";
import {
  useWorkspaceFocus,
  WorkspaceSectionNav,
  SECTION_SCROLL_STYLE,
} from "@/components/workspace/WorkspaceSections";
import { useWorkspaceDigest } from "@/components/workspace/useWorkspaceDigest";
import { useWorkspaceStream } from "@/components/workspace/useWorkspaceStream";

export default function OrganizerScaleView() {
  const { event, setEvent } = useContext(EventContext);
  const { user, loading, getToken } = useAuth();

  const { deliveryRequest, setDeliveryRequest, dismissDeliveryRequest } =
    useDeliveryRequest(event);

  const { liveSync, paceRef, rosterRef, resultsRef, syncRef, requestPass } =
    useWorkspaceDigest({ event, getToken, setEvent });

  const { streamConnected, liveVersion, active } = useWorkspaceStream({
    event,
    requestPass,
    syncRef,
    paceRef,
  });

  const {
    overviewRef,
    selection,
    setSelection,
    resultsInvalidationKey,
    workspaceError,
    handleChoose,
    handleEditDeadline,
    invalidateResults,
    handleEventSaved,
  } = useWorkspaceActions({ event, setEvent, getToken, rosterRef, paceRef });
  const { resultsHeadingRef, finalizeHeadingRef } =
    useWorkspaceFocus(selection);

  if (loading || !user) {
    return (
      <div className="page-shell organizer-loading">
        <LoadingState label="Loading…" />
      </div>
    );
  }

  return (
    <main className="page-shell page-shell--wide organizer-workspace">
      <OrganizerHeader
        event={event}
        live={active ? liveSync : null}
        controls={
          <EventControls
            event={event}
            setEvent={setEvent}
            getToken={getToken}
            setDeliveryRequest={setDeliveryRequest}
            onReactivated={() => setSelection(null)}
            onEditDeadline={handleEditDeadline}
          />
        }
      />

      {workspaceError && (
        <Alert
          variant="danger"
          role={null}
          className="organizer-workspace__feedback mb-4"
        >
          {/* The live-region role stays on the message element itself. */}
          <p className="mb-0" role="alert">
            {workspaceError}
          </p>
        </Alert>
      )}

      {deliveryRequest && (
        <div className="organizer-workspace__delivery mb-4">
          <DeliveryRequestProgress
            key={deliveryRequest.id || "event-delivery"}
            initialRequest={deliveryRequest}
            getToken={getToken}
            onChange={setDeliveryRequest}
            pushed={streamConnected}
            liveVersion={liveVersion}
            ariaLabel="Event delivery progress"
            onShowFailed={() => rosterRef.current?.showFailedInvitations()}
            onDismiss={() => dismissDeliveryRequest(deliveryRequest)}
          />
        </div>
      )}

      <WorkspaceSectionNav />

      <div className="organizer-workspace-sections d-flex flex-column gap-4">
        <section
          id="organizer-overview"
          className="organizer-workspace-section"
          style={SECTION_SCROLL_STYLE}
          aria-labelledby="organizer-overview-heading"
        >
          <OverviewPanel
            ref={overviewRef}
            event={event}
            onEventSaved={handleEventSaved}
          />
        </section>

        <section
          id="organizer-results"
          className="organizer-workspace-section"
          style={SECTION_SCROLL_STYLE}
          aria-labelledby="organizer-results-heading"
        >
          <ResultsSnapshotPanel
            ref={resultsRef}
            event={event}
            setEvent={setEvent}
            getToken={getToken}
            invalidationKey={resultsInvalidationKey}
            pushed={streamConnected}
            selection={selection}
            headingRef={resultsHeadingRef}
            finalizeHeadingRef={finalizeHeadingRef}
            onDeliveryRequest={setDeliveryRequest}
            onChoose={handleChoose}
            onSelect={setSelection}
            onEventSaved={handleEventSaved}
          />
        </section>

        <section
          id="organizer-roster"
          className="organizer-workspace-section"
          style={SECTION_SCROLL_STYLE}
          aria-labelledby="organizer-roster-heading"
        >
          <RosterPanel
            ref={rosterRef}
            event={event}
            setEvent={setEvent}
            getToken={getToken}
            onResultsInvalidated={invalidateResults}
            onDeliveryRequestChange={setDeliveryRequest}
            onEditDeadline={handleEditDeadline}
          />
        </section>
      </div>
    </main>
  );
}
