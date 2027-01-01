"use client";

import { forwardRef } from "react";
import Panel from "@/components/ui/Panel";
import RosterImportWizard from "@/components/schedule/RosterImportWizard";
import { ToastRegion } from "@/components/participants/actions/Toasts";
import { useRosterControls } from "@/components/roster/workspace/useRosterControls";
import { RosterActions } from "@/components/roster/workspace/RosterActions";
import { RosterBanners } from "@/components/roster/workspace/RosterBanners";
import { RosterFilters } from "@/components/roster/listing/RosterFilters";
import { RosterLoadError } from "@/components/roster/workspace/RosterLoadError";
import { RosterRows } from "@/components/roster/listing/RosterRows";
import { RosterPagination } from "@/components/roster/listing/RosterPagination";
import { RosterSelectionBar } from "@/components/roster/groups/RosterSelectionBar";
import { PersonDialogs } from "@/components/roster/members/PersonDialogs";
import { GroupDialogs } from "@/components/roster/groups/GroupDialogs";
import { EmailDialogs } from "@/components/roster/delivery/EmailDialogs";
import { RosterSchedule } from "@/components/roster/schedule/RosterSchedule";

const RosterPanel = forwardRef(function RosterPanel(
  {
    event,
    setEvent,
    getToken,
    onResultsInvalidated,
    onDeliveryRequestChange,
    onEditDeadline,
  },
  forwardedRef,
) {
  const {
    query,
    summaryState,
    inviteAll,
    listing,
    notices,
    dialogs,
    imports,
    invitations,
    access,
    remindersState,
    management,
    picker,
    additions,
    selection,
    person,
    schedule,
    changes,
    bulk,
    removal,
    scheduleActions,
  } = useRosterControls({
    event,
    getToken,
    onDeliveryRequestChange,
    forwardedRef,
    onResultsInvalidated,
    setEvent,
  });

  const { sectionRef, headingRef } = query;
  const { loading, loaded } = listing;
  const { toasts, dismissToast } = notices;
  return (
    <div
      ref={sectionRef}
      className="participants-section d-flex flex-column gap-3"
    >
      <Panel
        className="participants-panel"
        headingLevel={3}
        titleId="organizer-roster-heading"
        headingRef={headingRef}
        headingProps={{ tabIndex: -1 }}
        title="Participants"
        description={summaryState.summary}
        actions={
          <RosterActions
            access={access}
            listing={listing}
            event={event}
            remindersState={remindersState}
            inviteAll={inviteAll}
            dialogs={dialogs}
          />
        }
      >
        <div className="d-flex flex-column gap-3">
          <RosterBanners
            inviteAll={inviteAll}
            onEditDeadline={onEditDeadline}
            access={access}
            event={event}
            listing={listing}
            summaryState={summaryState}
            management={management}
            query={query}
          />

          <RosterFilters
            summaryState={summaryState}
            query={query}
            picker={picker}
            management={management}
            dialogs={dialogs}
          />

          <RosterLoadError listing={listing} />

          <div
            className="participants-list"
            aria-busy={loading && loaded ? "true" : undefined}
          >
            <RosterRows
              openLink={event.accessMode === "open_link"}
              listing={listing}
              summaryState={summaryState}
              access={access}
              dialogs={dialogs}
              additions={additions}
              query={query}
              selection={selection}
              person={person}
              schedule={schedule}
              invitations={invitations}
              changes={changes}
            />

            <RosterPagination
              summaryState={summaryState}
              query={query}
              listing={listing}
            />
          </div>

          <RosterSelectionBar
            selection={selection}
            query={query}
            bulk={bulk}
            access={access}
            invitations={invitations}
            picker={picker}
          />
        </div>
      </Panel>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />

      <PersonDialogs
        person={person}
        picker={picker}
        dialogs={dialogs}
        access={access}
        schedule={schedule}
        invitations={invitations}
        listing={listing}
        additions={additions}
        removal={removal}
      />

      <GroupDialogs
        dialogs={dialogs}
        picker={picker}
        summaryState={summaryState}
        management={management}
        access={access}
        bulk={bulk}
      />

      {dialogs.openPanel?.type === "import" && (
        <RosterImportWizard
          event={event}
          getToken={getToken}
          onEventChange={setEvent}
          onCommitted={imports.handleImportCommitted}
          onSendInvitations={(participantIds) =>
            invitations.openSendDialog({ participantIds })
          }
          onClose={imports.closeImport}
        />
      )}

      <EmailDialogs
        dialogs={dialogs}
        invitations={invitations}
        remindersState={remindersState}
      />

      <RosterSchedule
        event={event}
        schedule={schedule}
        scheduleActions={scheduleActions}
        access={access}
      />
    </div>
  );
});

export default RosterPanel;
