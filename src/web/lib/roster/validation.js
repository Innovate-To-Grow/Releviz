// A person whose name comes from their own account (they joined, or it is the
// organizer's row) keeps it; everyone the organizer still answers for can be
// renamed.
export function nameEditable(participant) {
  return (
    !participant.isOrganizer &&
    Boolean(
      participant.organizerManaged || participant.canOrganizerEditAvailability,
    )
  );
}

export function detailsEditable(participant) {
  return (
    nameEditable(participant) || Boolean(participant.canOrganizerEditEmail)
  );
}

export function nameError(value) {
  const name = String(value || "").trim();
  if (!name) return "Full name is required.";
  if (name.length > 100) return "Full name must be 100 characters or fewer.";
  return "";
}

export function emailError(value, { required = true } = {}) {
  const email = String(value || "").trim();
  if (!email) return required ? "Email address is required." : "";
  if (email.length > 254)
    return "Email address must be 254 characters or fewer.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return "Enter a valid email address.";
  return "";
}

// Digits, spaces and + - ( ) . only, with 7 to 32 characters overall and at
// least seven digits among them. Blank is fine: the phone is optional.
export function phoneError(value) {
  const phone = String(value || "").trim();
  if (!phone) return "";
  if (
    phone.length > 32 ||
    !/^[0-9 +().-]+$/.test(phone) ||
    phone.replace(/\D/g, "").length < 7
  )
    return "Enter a phone number with 7 to 32 digits.";
  return "";
}

export function weightError(value) {
  const text = String(value ?? "").trim();
  const weight = Number(text);
  if (!text || !Number.isFinite(weight) || weight < 0 || weight > 1)
    return "Enter a weight between 0 and 1.";
  return "";
}

// Mirrors the server's group-name rules so a bad name never leaves the page.
export function groupNameError(value) {
  const name = String(value || "").trim();
  if (!name) return "Enter a group name.";
  if (name.length > 100) return "Group names must be 100 characters or fewer.";
  if (name.includes(";") || name.includes(","))
    return "Group names cannot contain ; or ,.";
  if (name.toUpperCase() === "ALL") return "ALL is reserved for every group.";
  return "";
}
