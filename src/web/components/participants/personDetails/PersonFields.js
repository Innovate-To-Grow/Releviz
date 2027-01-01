import { PersonContact } from "@/components/participants/personDetails/PersonContact";
import { PersonGroups } from "@/components/participants/personDetails/PersonGroups";
import { PersonWeight } from "@/components/participants/personDetails/PersonWeight";
import { PersonInvitation } from "@/components/participants/personDetails/PersonInvitation";

export function PersonFields({
  ids,
  save,
  canRename,
  p,
  canChangeEmail,
  managed,
  errors,
  draft,
  locked,
  update,
  groups,
  pickerOpen,
  openGroupPicker,
  onSendInvitation,
}) {
  return (
    <form
      id={`${ids}-form`}
      className="participants-person__form"
      noValidate
      onSubmit={save}
    >
      <PersonContact
        canRename={canRename}
        p={p}
        canChangeEmail={canChangeEmail}
        managed={managed}
        ids={ids}
        errors={errors}
        draft={draft}
        locked={locked}
        update={update}
      />

      <PersonGroups
        groups={groups}
        p={p}
        ids={ids}
        draft={draft}
        locked={locked}
        pickerOpen={pickerOpen}
        openGroupPicker={openGroupPicker}
      />

      <PersonWeight
        ids={ids}
        draft={draft}
        locked={locked}
        update={update}
        p={p}
        errors={errors}
      />

      {!p.isOrganizer && !managed && (
        <PersonInvitation
          p={p}
          ids={ids}
          locked={locked}
          onSendInvitation={onSendInvitation}
        />
      )}
    </form>
  );
}
