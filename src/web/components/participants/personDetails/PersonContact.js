import FormField from "@/components/ui/FormField";

export function PersonContact({
  canRename,
  p,
  canChangeEmail,
  managed,
  ids,
  errors,
  draft,
  locked,
  update,
}) {
  const nameHelp = canRename
    ? null
    : p.isOrganizer
      ? "From your account settings"
      : "They set their own name in their Releviz account.";
  const emailHelp = canChangeEmail
    ? managed
      ? "They are never emailed until they have an address of their own."
      : null
    : p.isOrganizer
      ? "From your account settings"
      : `${p.name} already signed in, so this address can't change. Remove ${p.name} and add them again if it is wrong.`;

  return (
    <section
      className="participants-person__section"
      aria-labelledby={`${ids}-contact`}
    >
      <h3 id={`${ids}-contact`} className="h6">
        Contact
      </h3>
      <FormField
        id={`${ids}-name`}
        label="Full name"
        required={canRename}
        help={nameHelp}
        error={errors.name || null}
      >
        <input
          type="text"
          className="form-control"
          autoComplete="off"
          maxLength={100}
          value={draft.name}
          disabled={locked || !canRename}
          onChange={(event) => update("name", event.target.value)}
        />
      </FormField>
      <FormField
        id={`${ids}-email`}
        label="Email"
        required={canChangeEmail && !managed}
        help={emailHelp}
        error={errors.email || null}
      >
        <input
          type="email"
          className="form-control"
          inputMode="email"
          autoComplete="off"
          maxLength={254}
          placeholder={managed ? "Add their email to invite them" : undefined}
          value={draft.email}
          disabled={locked || !canChangeEmail}
          onChange={(event) => update("email", event.target.value)}
        />
      </FormField>
      <FormField
        id={`${ids}-phone`}
        label="Phone"
        help="Never used to contact them"
        error={errors.phone || null}
      >
        <input
          type="tel"
          className="form-control"
          inputMode="tel"
          autoComplete="off"
          maxLength={32}
          value={draft.phone}
          disabled={locked}
          onChange={(event) => update("phone", event.target.value)}
        />
      </FormField>
    </section>
  );
}
