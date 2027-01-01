// Deliberately ragged: a null group, a group without slots and a null slot
// must not break the blocked-slot scan.

export const blockedSlotGroups = [
  null,
  { key: "weekday:0", label: "Sun" },
  {
    key: "weekday:1",
    label: "Mon",
    slots: [
      null,
      { index: 0, localStart: "09:00", localEnd: "09:30", blocked: false },
      { index: 1, localStart: "09:30", localEnd: "10:00", blocked: true },
    ],
  },
];
