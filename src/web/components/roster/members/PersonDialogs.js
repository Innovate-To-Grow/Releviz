import ConfirmDialog from "@/components/ui/ConfirmDialog";
import AddPersonPanel from "@/components/participants/people/AddPersonPanel";
import PersonPanel from "@/components/participants/people/PersonPanel";

export function PersonDialogs({
  person,
  picker,
  dialogs,
  access,
  schedule,
  invitations,
  listing,
  additions,
  removal,
}) {
  const {
    panelPerson,
    panelPosition,
    movePerson,
    personBusy,
    savePerson,
    openPerson,
  } = person;
  const { namedGroups, openPersonGroupPicker } = picker;
  const {
    rowConflicts,
    removeTarget,
    sendDialog,
    setOpenPanel,
    setRemoveTarget,
    openPanel,
  } = dialogs;
  const { active, deadlinePassed, mutable } = access;
  const { openEditor } = schedule;
  const { openSendDialog } = invitations;
  const { organizerOnRoster } = listing;
  const { addPerson, addMyself } = additions;
  const { removeBusy, confirmRemove } = removal;

  return (
    <>
      {panelPerson && (
        <PersonPanel
          participant={panelPerson}
          groups={namedGroups.map(({ id, name }) => ({ id, name }))}
          position={panelPosition}
          onPrev={() => movePerson(-1)}
          onNext={() => movePerson(1)}
          busy={personBusy}
          conflict={
            rowConflicts[panelPerson.id]
              ? { message: rowConflicts[panelPerson.id].message }
              : null
          }
          readOnly={!active}
          deadlinePassed={deadlinePassed}
          dialogOpen={Boolean(removeTarget || sendDialog)}
          onSave={(updates) => savePerson(panelPerson, updates)}
          onClose={() => setOpenPanel(null)}
          onEditSchedule={(participant) => void openEditor(participant)}
          onSendInvitation={(participant) =>
            openSendDialog({ participantIds: [participant.id] })
          }
          onRemove={setRemoveTarget}
          onOpenGroupPicker={(state) =>
            openPersonGroupPicker(panelPerson, state)
          }
        />
      )}

      {openPanel?.type === "add" && (
        <AddPersonPanel
          addMyselfAvailable={organizerOnRoster === false}
          readOnly={!mutable}
          dialogOpen={Boolean(sendDialog)}
          onAdd={addPerson}
          onOpenPerson={openPerson}
          onEnterSchedule={(participant) => void openEditor(participant)}
          onAddMyself={() => void addMyself()}
          onSendInvitation={(participant) =>
            new Promise((resolve) =>
              openSendDialog(
                { participantIds: [participant.id] },
                { onSettled: resolve },
              ),
            )
          }
          onClose={() => setOpenPanel(null)}
        />
      )}

      {removeTarget && (
        <ConfirmDialog
          title={`Remove ${removeTarget.name} from the event?`}
          confirmLabel="Remove person"
          busy={removeBusy}
          onConfirm={() => void confirmRemove()}
          onClose={() => {
            if (!removeBusy) setRemoveTarget(null);
          }}
        >
          <p>
            Their schedule, group memberships and invitation are deleted, and
            any invitation link already sent stops working. This cannot be
            undone.
          </p>
          <p className="mb-0 text-secondary">
            To keep their answers but leave them out of the results, use Leave
            out of results instead.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
