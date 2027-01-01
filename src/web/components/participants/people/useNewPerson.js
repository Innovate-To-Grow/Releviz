import { useEffect, useRef, useState } from "react";
import { emailError, nameError, phoneError } from "@/lib/roster/participants";

// Whether the person an add reported can be invited now: they have an
// email of their own, were not just invited by the add itself, and, when
// they were already on the list, were never invited.
function invitable(result) {
  const person = result.participant;
  if (!person || person.organizerManaged || result.autoInvited) return false;
  return !result.alreadyExisted || person.invitationStatus === "not_sent";
}

export function useNewPerson({ readOnly, onAdd, onSendInvitation }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [noEmail, setNoEmail] = useState(false);
  const [errors, setErrors] = useState({});
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  // Bumped after a successful add so Full name is focused once the form is
  // enabled again (a disabled input cannot take focus).
  const [focusName, setFocusName] = useState(0);
  const keyRef = useRef("");
  const nameInput = useRef(null);
  const emailInput = useRef(null);
  const phoneInput = useRef(null);

  const busy = Boolean(busyAction);
  const locked = busy || readOnly;

  useEffect(() => {
    if (focusName) nameInput.current?.focus();
  }, [focusName]);

  const change = (setter, field) => (event) => {
    const value =
      event.target.type === "checkbox"
        ? event.target.checked
        : event.target.value;
    setter(value);
    keyRef.current = "";
    setErrors((current) => ({ ...current, [field]: "" }));
  };

  const submit = async (sendInvitation) => {
    if (locked) return;
    const nextErrors = {
      name: nameError(name),
      email: noEmail ? "" : emailError(email, { required: true }),
      phone: phoneError(phone),
    };
    setErrors(nextErrors);
    if (nextErrors.name) {
      nameInput.current?.focus();
      return;
    }
    if (nextErrors.email) {
      emailInput.current?.focus();
      return;
    }
    if (nextErrors.phone) {
      phoneInput.current?.focus();
      return;
    }
    if (!keyRef.current) keyRef.current = crypto.randomUUID();
    setBusyAction(sendInvitation ? "send" : "add");
    setError("");
    let outcome = null;
    try {
      outcome = await onAdd({
        name: name.trim(),
        email: noEmail ? "" : email.trim().toLowerCase(),
        phone: phone.trim(),
        organizerManaged: noEmail,
        sendInvitation: false,
        idempotencyKey: keyRef.current,
      });
      setResult({ ...outcome, offerInvitation: sendInvitation });
      keyRef.current = "";
      setName("");
      setEmail("");
      setPhone("");
      setErrors({});
      setFocusName((count) => count + 1);
    } catch (caught) {
      setError(caught?.message || "The person could not be added.");
    } finally {
      setBusyAction("");
    }
    if (outcome && sendInvitation && onSendInvitation && invitable(outcome))
      void invite(outcome.participant);
  };

  // Reviews and sends the person's invitation through the parent's send
  // dialog; the result line says so once it went out.
  const invite = async (participant) => {
    const sent = await onSendInvitation(participant);
    if (sent) setResult((current) => ({ ...current, invited: true }));
  };

  const canSendLater =
    Boolean(result) &&
    Boolean(onSendInvitation) &&
    invitable(result) &&
    !result.invited &&
    (result.alreadyExisted || result.offerInvitation);

  return {
    name,
    setName,
    email,
    setEmail,
    phone,
    setPhone,
    noEmail,
    setNoEmail,
    errors,
    busyAction,
    error,
    result,
    nameInput,
    emailInput,
    phoneInput,
    busy,
    locked,
    change,
    submit,
    invite,
    canSendLater,
  };
}
