// Mon: 0 blocked (stored 1), 1 open, 2 open · Tue: 3 open, 4 blocked
// (stored 0.5), 5 open.

export const blockedSlotGroups = () => {
  const slot = (index, localStart, localEnd, blocked = false) => ({
    index,
    localStart,
    localEnd,
    startDayOffset: 0,
    endDayOffset: 0,
    blocked,
  });
  return [
    {
      key: "weekday:1",
      label: "Mon",
      weekday: 1,
      slots: [
        slot(0, "09:00", "09:30", true),
        slot(1, "09:30", "10:00"),
        slot(2, "10:00", "10:30"),
      ],
    },
    {
      key: "weekday:2",
      label: "Tue",
      weekday: 2,
      slots: [
        slot(3, "09:00", "09:30"),
        slot(4, "09:30", "10:00", true),
        slot(5, "10:00", "10:30"),
      ],
    },
  ];
};
