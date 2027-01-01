export const UNGROUPED = "__ungrouped__";

// The Filter popover's single Response group. Each option is a pair of the
// API's `submitted` and `invitationStatus` query parameters.
export const RESPONSE_FILTER_OPTIONS = [
  { key: "", label: "Any", params: { submitted: "", invitationStatus: "" } },
  {
    key: "submitted",
    label: "Submitted",
    params: { submitted: "true", invitationStatus: "" },
  },
  {
    key: "not_submitted",
    label: "Not submitted",
    params: { submitted: "false", invitationStatus: "" },
  },
  {
    key: "not_invited",
    label: "Not invited yet",
    params: { submitted: "false", invitationStatus: "not_sent" },
  },
  {
    key: "sending",
    label: "Sending invite",
    params: { submitted: "", invitationStatus: "queued" },
  },
  {
    key: "failed",
    label: "Invite failed",
    params: { submitted: "", invitationStatus: "failed" },
  },
  {
    key: "invited",
    label: "Invited",
    params: { submitted: "false", invitationStatus: "sent" },
  },
  {
    key: "started",
    label: "Started",
    params: { submitted: "false", invitationStatus: "accepted" },
  },
];

const INVITATION_STATUS_KEYS = {
  queued: "sending",
  failed: "failed",
  not_sent: "not_invited",
  sent: "invited",
  accepted: "started",
};

// Which option the two API parameters amount to. Sending and failed ignore
// `submitted`, so the failed-invitations banner and the list it opens agree.
export function responseFilterKey({
  submitted = "",
  invitationStatus = "",
} = {}) {
  const status = String(invitationStatus ?? "");
  if (Object.hasOwn(INVITATION_STATUS_KEYS, status))
    return INVITATION_STATUS_KEYS[status];
  const answered = String(submitted ?? "");
  if (answered === "true") return "submitted";
  if (answered === "false") return "not_submitted";
  return "";
}

export function responseFilterParams(key) {
  const option = RESPONSE_FILTER_OPTIONS.find((item) => item.key === key);
  return { ...(option ?? RESPONSE_FILTER_OPTIONS[0]).params };
}

export function filterChips({
  search = "",
  group = "",
  submitted = "",
  invitationStatus = "",
  included = "",
} = {}) {
  const chips = [];
  const searchText = String(search || "").trim();
  if (searchText) chips.push({ key: "search", label: `Search: ${searchText}` });
  if (group)
    chips.push({
      key: "group",
      label: group === UNGROUPED ? "Group: No group" : `Group: ${group}`,
    });
  const responseKey = responseFilterKey({ submitted, invitationStatus });
  if (responseKey)
    chips.push({
      key: "response",
      label: `Response: ${RESPONSE_FILTER_OPTIONS.find((item) => item.key === responseKey).label}`,
    });
  const includedValue = String(included ?? "");
  if (includedValue === "true" || includedValue === "false")
    chips.push({
      key: "included",
      label: `Results: ${includedValue === "true" ? "Counted" : "Left out"}`,
    });
  return chips;
}

// The API selector for "everyone matching the current filters": the active
// filter values, or an explicit `all` when nothing is filtered.
export function activeRosterFilter({
  search = "",
  group = "",
  submitted = "",
  invitationStatus = "",
  included = "",
} = {}) {
  const active = Object.fromEntries(
    Object.entries({ search, group, submitted, invitationStatus, included })
      .map(([key, value]) => [key, String(value ?? "").trim()])
      .filter(([, value]) => value !== ""),
  );
  return Object.keys(active).length ? active : { all: true };
}
