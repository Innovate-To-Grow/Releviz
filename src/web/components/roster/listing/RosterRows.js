import AppButton from "@/components/ui/AppButton";
import EmptyState from "@/components/feedback/EmptyState";
import LoadingState from "@/components/feedback/LoadingState";
import { GroupIcon, ImportIcon, SearchIcon } from "@/components/ui/icons";
import ParticipantTable from "@/components/participants/people/ParticipantTable";

export function RosterRows({
  openLink,
  listing,
  summaryState,
  access,
  dialogs,
  additions,
  query,
  selection,
  person,
  schedule,
  invitations,
  changes,
}) {
  const { loaded, loading, organizerOnRoster, participants, pagination } =
    listing;
  const { trulyEmpty } = summaryState;
  const { mutable } = access;
  const { setOpenPanel, rowConflicts, setRemoveTarget } = dialogs;
  const { addingSelf, addMyself } = additions;
  const { clearFilters, selectedIds, selectAllMode, setSelectAllMode } = query;
  const { toggleSelect, togglePage } = selection;
  const { openPerson, toggleIncluded, applyAgain } = person;
  const { openEditor } = schedule;
  const { openSendDialog } = invitations;
  const { clearConflict } = changes;

  return !loaded ? (
    loading ? (
      <LoadingState label="Loading participants…" />
    ) : null
  ) : trulyEmpty ? (
    <EmptyState
      icon={<GroupIcon />}
      headingLevel={4}
      title="No participants yet"
      actions={
        mutable ? (
          <>
            <AppButton onClick={() => setOpenPanel({ type: "add" })}>
              + Add person
            </AppButton>
            <AppButton
              variant="outlined"
              icon={<ImportIcon />}
              onClick={() => setOpenPanel({ type: "import" })}
            >
              Import a spreadsheet
            </AppButton>
            {organizerOnRoster === false && (
              <AppButton
                variant="outlined"
                busy={addingSelf}
                disabled={addingSelf}
                onClick={() => void addMyself()}
              >
                Add myself
              </AppButton>
            )}
          </>
        ) : null
      }
    >
      {mutable ? (
        <>
          <p className="mb-2">
            Add people one at a time or import a list. Nobody is emailed until
            you invite them.
          </p>
          <p className="mb-0 small text-secondary">
            Setting up groups first?{" "}
            <button
              type="button"
              className="btn btn-link btn-sm p-0 align-baseline"
              onClick={() => setOpenPanel({ type: "groups" })}
            >
              Create a group
            </button>
          </p>
        </>
      ) : (
        <p className="mb-0">This event does not have any participants.</p>
      )}
    </EmptyState>
  ) : participants.length === 0 ? (
    <EmptyState
      icon={<SearchIcon />}
      headingLevel={4}
      title="No matching participants."
    >
      <p className="mb-0">
        Try another search, or{" "}
        <button
          type="button"
          className="btn btn-link btn-sm p-0 align-baseline"
          onClick={clearFilters}
        >
          Clear all
        </button>
      </p>
    </EmptyState>
  ) : (
    <ParticipantTable
      participants={participants}
      selectedIds={selectedIds}
      selectAllMode={selectAllMode}
      total={Number(pagination.total || 0)}
      conflicts={rowConflicts}
      readOnly={!mutable}
      openLink={openLink}
      onToggleSelect={toggleSelect}
      onTogglePage={togglePage}
      onSelectAllMatching={() => setSelectAllMode(true)}
      onOpen={openPerson}
      onEditSchedule={(participant) => void openEditor(participant)}
      onSendInvitation={(participant) =>
        openSendDialog({ participantIds: [participant.id] })
      }
      onToggleIncluded={(participant) => void toggleIncluded(participant)}
      onRemove={setRemoveTarget}
      onApplyAgain={(participant) => void applyAgain(participant)}
      onDismissConflict={(participant) => clearConflict(participant.id)}
    />
  );
}
