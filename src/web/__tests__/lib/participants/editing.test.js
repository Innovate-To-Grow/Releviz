import {
  detailsEditable,
  emailError,
  groupNameError,
  nameEditable,
  nameError,
  phoneError,
  weightError,
} from "@/lib/roster/participants";
import { person } from "@/__tests__/lib/participants/participant";

describe("editing rules", () => {
  test("renames everyone the organizer still answers for", () => {
    expect(nameEditable(person())).toBe(true);
    expect(
      nameEditable(
        person({ organizerManaged: true, canOrganizerEditAvailability: false }),
      ),
    ).toBe(true);
    expect(nameEditable(person({ canOrganizerEditAvailability: false }))).toBe(
      false,
    );
    expect(nameEditable(person({ isOrganizer: true }))).toBe(false);
  });

  test("details stay editable while the email can change", () => {
    expect(detailsEditable(person())).toBe(true);
    expect(
      detailsEditable(
        person({
          canOrganizerEditAvailability: false,
          canOrganizerEditEmail: true,
        }),
      ),
    ).toBe(true);
    expect(
      detailsEditable(
        person({
          canOrganizerEditAvailability: false,
          canOrganizerEditEmail: false,
        }),
      ),
    ).toBe(false);
  });
});

describe("validation messages", () => {
  test("name", () => {
    expect(nameError("")).toBe("Full name is required.");
    expect(nameError("   ")).toBe("Full name is required.");
    expect(nameError("x".repeat(101))).toBe(
      "Full name must be 100 characters or fewer.",
    );
    expect(nameError("Ada")).toBe("");
    expect(nameError(null)).toBe("Full name is required.");
  });

  test("email", () => {
    expect(emailError("")).toBe("Email address is required.");
    expect(emailError("", { required: false })).toBe("");
    expect(emailError(`${"a".repeat(250)}@x.io`)).toBe(
      "Email address must be 254 characters or fewer.",
    );
    expect(emailError("not-an-email")).toBe("Enter a valid email address.");
    expect(emailError("ada@example.com")).toBe("");
    expect(emailError(undefined, { required: true })).toBe(
      "Email address is required.",
    );
  });

  test("phone", () => {
    const message = "Enter a phone number with 7 to 32 digits.";
    expect(phoneError("")).toBe("");
    expect(phoneError(undefined)).toBe("");
    expect(phoneError("+1 (555) 010-2000")).toBe("");
    expect(phoneError("12345")).toBe(message);
    expect(phoneError("555-CALL-NOW")).toBe(message);
    expect(phoneError("1".repeat(33))).toBe(message);
  });

  test("weight", () => {
    const message = "Enter a weight between 0 and 1.";
    expect(weightError("")).toBe(message);
    expect(weightError(null)).toBe(message);
    expect(weightError("abc")).toBe(message);
    expect(weightError("-0.1")).toBe(message);
    expect(weightError(1.5)).toBe(message);
    expect(weightError("0")).toBe("");
    expect(weightError(0.5)).toBe("");
    expect(weightError("1")).toBe("");
  });

  test("group name", () => {
    expect(groupNameError("")).toBe("Enter a group name.");
    expect(groupNameError("x".repeat(101))).toBe(
      "Group names must be 100 characters or fewer.",
    );
    expect(groupNameError("a;b")).toBe("Group names cannot contain ; or ,.");
    expect(groupNameError("a,b")).toBe("Group names cannot contain ; or ,.");
    expect(groupNameError("all")).toBe("ALL is reserved for every group.");
    expect(groupNameError("Design")).toBe("");
  });
});
