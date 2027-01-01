import {
  cancelRosterImport,
  commitRosterImport,
  configureRosterImport,
  createRosterGroup,
  createRosterImport,
  deleteRosterGroup,
  deleteRosterParticipant,
  fetchRoster,
  fetchRosterGroups,
  fetchRosterImportRows,
  fetchRosterSchedule,
  includeOnlyRosterGroup,
  patchRosterBulk,
  patchRosterParticipant,
  renameRosterGroup,
  sendRosterInvitations,
} from "@/lib/api/roster";

export async function exerciseRosterApi() {
  await createRosterImport(
    "ABC 123",
    { pastedText: "name\temail\nAda\tada@example.com" },
    "tok",
  );
  await configureRosterImport(
    "ABC 123",
    "import 1",
    { worksheet: "Sheet 1", columnMapping: { name: "name", email: "email" } },
    "tok",
  );
  await fetchRosterImportRows(
    "ABC 123",
    "import 1",
    { page: 2, pageSize: 25 },
    "tok",
  );
  await fetchRosterImportRows(
    "ABC 123",
    "import 1",
    { page: 1, pageSize: 50, show: "needs_fix" },
    "tok",
  );
  await commitRosterImport(
    "ABC 123",
    "import 1",
    { mode: "merge", idempotencyKey: "import-key", sendInvitations: false },
    "tok",
  );
  await cancelRosterImport("ABC 123", "import 1", "tok");
  await fetchRoster(
    "ABC 123",
    {
      page: 2,
      pageSize: 100,
      search: "Ada",
      group: "Faculty",
      submitted: true,
    },
    "tok",
  );
  await fetchRosterSchedule("ABC 123", "participant 1", "tok");
  await patchRosterParticipant(
    "ABC 123",
    "participant 1",
    { weight: 0.5, expectedVersion: 2 },
    "tok",
  );
  await patchRosterBulk(
    "ABC 123",
    {
      group: "Faculty",
      updates: { included: false },
      idempotencyKey: "bulk-key",
    },
    "tok",
  );
  await fetchRosterGroups("ABC 123", "tok");
  await createRosterGroup("ABC 123", { name: "Faculty" }, "tok");
  await renameRosterGroup("ABC 123", "group 7", { name: "Staff" }, "tok");
  await deleteRosterGroup("ABC 123", "group 7", "tok");
  await includeOnlyRosterGroup("ABC 123", "group 7", "tok");
  await deleteRosterParticipant("ABC 123", "participant 1", "tok");
  await sendRosterInvitations(
    "ABC 123",
    {
      participantIds: ["participant 1", "participant 2"],
      resend: true,
      idempotencyKey: "roster-invite-key",
    },
    "tok",
  );
}

export function expectRosterRemovals() {
  expect(global.fetch).toHaveBeenCalledWith(
    "/events/roster/groups/group%207/include-only?code=ABC%20123",
    expect.objectContaining({ method: "POST", body: "{}" }),
  );
  expect(global.fetch).toHaveBeenCalledWith(
    "/events/roster/participant%201?code=ABC%20123",
    expect.objectContaining({ method: "DELETE" }),
  );
}

export function expectRosterRequests(urls) {
  expect(urls).toContain("/events/roster-imports?code=ABC%20123");
  expect(urls).toContain("/events/roster-imports/import%201?code=ABC%20123");
  expect(urls).toContain(
    "/events/roster-imports/import%201/rows?code=ABC+123&page=2&pageSize=25",
  );
  // `show` is only sent when set, so the default request is unchanged.
  expect(urls).toContain(
    "/events/roster-imports/import%201/rows?code=ABC+123&page=1&pageSize=50&show=needs_fix",
  );
  expect(global.fetch).toHaveBeenCalledWith(
    "/events/roster-imports/import%201/commit?code=ABC%20123",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        mode: "merge",
        idempotencyKey: "import-key",
        sendInvitations: false,
      }),
    }),
  );
  expect(urls).toContain(
    "/events/roster?code=ABC+123&page=2&pageSize=100&search=Ada&group=Faculty&submitted=true",
  );
  expect(urls).toContain(
    "/events/roster/participant%201/schedule?code=ABC%20123",
  );
  expect(urls).toContain("/events/roster/participant%201?code=ABC%20123");
  expect(urls).toContain("/events/roster/bulk?code=ABC%20123");
  expect(urls).toContain("/events/roster/groups?code=ABC%20123");
  expect(urls).toContain("/events/roster/groups/group%207?code=ABC%20123");
  expect(global.fetch).toHaveBeenCalledWith(
    "/events/roster/invitations?code=ABC%20123",
    expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({
        "Content-Type": "application/json",
        Authorization: "Bearer tok",
      }),
      body: JSON.stringify({
        participantIds: ["participant 1", "participant 2"],
        resend: true,
        idempotencyKey: "roster-invite-key",
      }),
    }),
  );
}
