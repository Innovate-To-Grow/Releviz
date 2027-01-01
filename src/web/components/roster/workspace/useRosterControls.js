import { useRosterAccess } from "@/components/roster/listing/useRosterAccess";
import { useRosterQuery } from "@/components/roster/listing/useRosterQuery";
import { useRosterPage } from "@/components/roster/listing/useRosterPage";
import { useRosterDialogs } from "@/components/roster/workspace/useRosterDialogs";
import { useRosterToasts } from "@/components/roster/workspace/useRosterToasts";
import { useRowChanges } from "@/components/roster/members/useRowChanges";
import { rosterSelection } from "@/components/roster/listing/rosterSelection";
import { useBulkChanges } from "@/components/roster/groups/useBulkChanges";
import { useGroupPicker } from "@/components/roster/groups/useGroupPicker";
import { useRosterGroups } from "@/components/roster/groups/useRosterGroups";
import { invitationActions } from "@/components/roster/delivery/invitationActions";
import { useRosterReminders } from "@/components/roster/delivery/useRosterReminders";
import { usePersonActions } from "@/components/roster/members/usePersonActions";
import { useScheduleEditor } from "@/components/roster/schedule/useScheduleEditor";
import { saveScheduleActions } from "@/components/roster/schedule/saveScheduleActions";
import { useRosterAdditions } from "@/components/roster/members/useRosterAdditions";
import { useRemovePerson } from "@/components/roster/members/useRemovePerson";
import { useRosterImport } from "@/components/roster/members/useRosterImport";
import { useRosterSummary } from "@/components/roster/listing/useRosterSummary";

export function useRosterControls({
  event,
  getToken,
  onDeliveryRequestChange,
  forwardedRef,
  onResultsInvalidated,
  setEvent,
}) {
  const access = useRosterAccess({ event });

  const query = useRosterQuery({ access });

  const listing = useRosterPage({
    getToken,
    event,
    query,
    access,
    onDeliveryRequestChange,
    forwardedRef,
  });

  const dialogs = useRosterDialogs({ access });

  const notices = useRosterToasts();

  const changes = useRowChanges({
    listing,
    dialogs,
    getToken,
    event,
    onResultsInvalidated,
  });

  const selection = rosterSelection({ query, listing });

  const bulk = useBulkChanges({
    getToken,
    event,
    notices,
    onResultsInvalidated,
    listing,
    selection,
    query,
    dialogs,
  });

  const picker = useGroupPicker({ listing, query, dialogs, selection, bulk });

  const management = useRosterGroups({
    getToken,
    event,
    listing,
    notices,
    query,
    onResultsInvalidated,
    dialogs,
    access,
  });

  const invitations = invitationActions({
    dialogs,
    getToken,
    event,
    notices,
    onDeliveryRequestChange,
    query,
    listing,
  });

  const remindersState = useRosterReminders({
    getToken,
    event,
    notices,
    dialogs,
    onDeliveryRequestChange,
  });

  const person = usePersonActions({
    dialogs,
    notices,
    changes,
    invitations,
    listing,
  });

  const schedule = useScheduleEditor({
    access,
    getToken,
    event,
    listing,
    notices,
    dialogs,
  });

  const scheduleActions = saveScheduleActions({
    schedule,
    getToken,
    event,
    onResultsInvalidated,
    listing,
    notices,
    access,
    changes,
    person,
  });

  const additions = useRosterAdditions({
    getToken,
    event,
    setEvent,
    onResultsInvalidated,
    onDeliveryRequestChange,
    query,
    listing,
    notices,
    schedule,
  });

  const removal = useRemovePerson({
    dialogs,
    getToken,
    event,
    query,
    changes,
    listing,
    onResultsInvalidated,
    notices,
  });

  const imports = useRosterImport({
    query,
    setEvent,
    onDeliveryRequestChange,
    listing,
    onResultsInvalidated,
    dialogs,
    notices,
  });

  const summaryState = useRosterSummary({ listing, query, picker });

  return {
    query,
    summaryState,
    inviteAll: {
      notInvitedCount: Number(listing.overall?.notInvited ?? 0),
      inviteEveryoneNotInvited: () =>
        invitations.openSendDialog({
          filter: { invitationStatus: "not_sent" },
        }),
    },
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
  };
}
