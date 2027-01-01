import Alert from "@/components/feedback/Alert";
import FormField from "@/components/ui/FormField";

export function AddPersonFields({
  formId,
  submit,
  ids,
  errors,
  nameInput,
  name,
  locked,
  change,
  setName,
  noEmail,
  emailInput,
  email,
  setEmail,
  setNoEmail,
  organizerEmail,
  phoneInput,
  phone,
  setPhone,
  error,
}) {
  return (
    <form
      id={formId}
      className="d-flex flex-column gap-3"
      noValidate
      onSubmit={(submitEvent) => {
        submitEvent.preventDefault();
        void submit(false);
      }}
      onKeyDown={(keyEvent) => {
        // The submit button lives in the drawer footer, outside the form
        // element, so Enter in a field submits explicitly.
        if (
          keyEvent.key !== "Enter" ||
          keyEvent.target.tagName !== "INPUT" ||
          keyEvent.target.type === "checkbox"
        )
          return;
        keyEvent.preventDefault();
        void submit(false);
      }}
    >
      <FormField
        id={`${ids}-name`}
        label="Full name"
        required
        error={errors.name || null}
      >
        <input
          ref={nameInput}
          type="text"
          className="form-control"
          name="name"
          autoComplete="off"
          maxLength={100}
          value={name}
          disabled={locked}
          data-autofocus
          onChange={change(setName, "name")}
        />
      </FormField>
      {!noEmail && (
        <FormField
          id={`${ids}-email`}
          label="Email"
          required
          error={errors.email || null}
        >
          <input
            ref={emailInput}
            type="email"
            className="form-control"
            name="email"
            inputMode="email"
            autoComplete="off"
            maxLength={254}
            value={email}
            disabled={locked}
            onChange={change(setEmail, "email")}
          />
        </FormField>
      )}
      <div className="form-check">
        <input
          className="form-check-input"
          type="checkbox"
          id={`${ids}-no-email`}
          checked={noEmail}
          disabled={locked}
          aria-describedby={`${ids}-no-email-help`}
          onChange={change(setNoEmail, "email")}
        />
        <label className="form-check-label" htmlFor={`${ids}-no-email`}>
          They have no email. I&apos;ll enter their schedule.
        </label>
        <div id={`${ids}-no-email-help`} className="form-text">
          Blank = filed under {organizerEmail || "your account email"}. They are
          never emailed.
        </div>
      </div>
      <FormField
        id={`${ids}-phone`}
        label="Phone"
        optional
        error={errors.phone || null}
      >
        <input
          ref={phoneInput}
          type="tel"
          className="form-control"
          name="phone"
          inputMode="tel"
          autoComplete="off"
          maxLength={32}
          value={phone}
          disabled={locked}
          onChange={change(setPhone, "phone")}
        />
      </FormField>
      {error && (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      )}
    </form>
  );
}
