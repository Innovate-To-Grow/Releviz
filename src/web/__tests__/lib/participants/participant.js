export function person(overrides = {}) {
  return {
    id: "1",
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: "",
    weight: 1,
    included: true,
    submitted: false,
    accountAccess: "temporary",
    organizerManaged: false,
    canOrganizerEditAvailability: true,
    isOrganizer: false,
    canOrganizerEditEmail: true,
    invitationStatus: "not_sent",
    invitationDelivery: null,
    ...overrides,
  };
}
