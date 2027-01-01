/**
 * @jest-environment jsdom
 */

import {
  createRosterGroup,
  deleteRosterGroup,
  fetchRosterGroups,
  renameRosterGroup,
} from "@/lib/api/roster";
import { resetBusiness } from "@/__tests__/lib/api/support/business";
import { jsonResponse } from "@/__tests__/lib/api/support/responses";

describe("business API helpers", () => {
  beforeEach(resetBusiness);

  test("roster group helpers build authenticated requests and surface conflicts", async () => {
    const group = { id: 7, name: "Faculty", count: 0, weight: null };
    global.fetch
      .mockResolvedValueOnce(jsonResponse({ groups: [group] }))
      .mockResolvedValueOnce(
        jsonResponse({ group, groups: [group] }, { status: 201 }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ group: { ...group, name: "Staff" }, groups: [] }),
      )
      .mockResolvedValueOnce(jsonResponse({ groups: [] }));

    await expect(fetchRosterGroups("ABC 123", "tok")).resolves.toEqual({
      groups: [group],
    });
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/roster/groups?code=ABC%20123",
      expect.objectContaining({
        headers: { Authorization: "Bearer tok" },
        credentials: "include",
      }),
    );
    expect(global.fetch.mock.calls[0][1].method).toBeUndefined();

    await expect(
      createRosterGroup("ABC 123", { name: "Faculty" }, "tok"),
    ).resolves.toEqual({ group, groups: [group] });
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/roster/groups?code=ABC%20123",
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer tok",
        },
        body: JSON.stringify({ name: "Faculty" }),
        credentials: "include",
      }),
    );

    await expect(
      renameRosterGroup("ABC 123", 7, { name: "Staff" }, "tok"),
    ).resolves.toEqual({ group: { ...group, name: "Staff" }, groups: [] });
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/roster/groups/7?code=ABC%20123",
      expect.objectContaining({
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer tok",
        },
        body: JSON.stringify({ name: "Staff" }),
        credentials: "include",
      }),
    );

    await expect(deleteRosterGroup("ABC 123", 7, "tok")).resolves.toEqual({
      groups: [],
    });
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/events/roster/groups/7?code=ABC%20123",
      expect.objectContaining({
        method: "DELETE",
        headers: { Authorization: "Bearer tok" },
        credentials: "include",
      }),
    );
    expect(global.fetch.mock.calls[3][1].body).toBeUndefined();

    // Duplicate names are a 409 whose message is the server's own wording.
    global.fetch
      .mockResolvedValueOnce(
        jsonResponse(
          { error: "A group named Faculty already exists." },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { error: "A group named Faculty already exists." },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: "Group not found" }, { status: 404 }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { error: "ALL is reserved for every group." },
          {
            status: 400,
          },
        ),
      );
    await expect(
      createRosterGroup("ABC 123", { name: "faculty" }, "tok"),
    ).rejects.toMatchObject({
      message: "A group named Faculty already exists.",
      status: 409,
      code: null,
    });
    await expect(
      renameRosterGroup("ABC 123", 8, { name: "FACULTY" }, "tok"),
    ).rejects.toMatchObject({
      message: "A group named Faculty already exists.",
      status: 409,
    });
    await expect(
      deleteRosterGroup("ABC 123", 999, "tok"),
    ).rejects.toMatchObject({ message: "Group not found", status: 404 });
    await expect(
      createRosterGroup("ABC 123", { name: "ALL" }, "tok"),
    ).rejects.toMatchObject({
      message: "ALL is reserved for every group.",
      status: 400,
    });
  });
});
