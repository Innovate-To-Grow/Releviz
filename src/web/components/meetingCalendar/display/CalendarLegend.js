import { AvailabilitySwatch } from "@/components/availability/Availability";

export function CalendarLegend({ range, showRankedWindows, event, cells }) {
  const {
    painting,
    metric,
    pickLocked,
    kind,
    k,
    neutral,
    nobodyCounted,
    columns,
  } = range;
  const { firstStartable } = cells;

  return (
    <>
      {" "}
      <ul className="meeting-calendar__legend" aria-label="Calendar legend">
        {painting ? (
          <>
            <li className="meeting-calendar__legend-item">
              <AvailabilitySwatch level="blocked-paint" />
              <span>Blocked</span>
            </li>
            <li className="meeting-calendar__legend-item">
              <AvailabilitySwatch level="open" />
              <span>Open</span>
            </li>
          </>
        ) : (
          <>
            <li className="meeting-calendar__legend-item">
              <span
                className="meeting-calendar__legend-gradient"
                aria-hidden="true"
              />
              <span>0% → 100% of responses free in a slot ({metric})</span>
            </li>
            {showRankedWindows && (
              <li className="meeting-calendar__legend-item">
                <span
                  className="meeting-calendar__legend-swatch meeting-calendar__legend-swatch--rank"
                  aria-hidden="true"
                />
                <span>Recommended time</span>
              </li>
            )}
            {!pickLocked && (
              <li className="meeting-calendar__legend-item">
                <span
                  className="meeting-calendar__legend-swatch meeting-calendar__legend-swatch--selected"
                  aria-hidden="true"
                />
                <span>Selected window</span>
              </li>
            )}
            {event?.finalMeeting && (
              <li className="meeting-calendar__legend-item">
                <span
                  className="meeting-calendar__legend-swatch meeting-calendar__legend-swatch--confirmed"
                  aria-hidden="true"
                />
                <span>Confirmed meeting</span>
              </li>
            )}
          </>
        )}
      </ul>
      {painting && kind === "weekday" && (
        <p className="meeting-calendar__note">
          Blocked times repeat every week.
        </p>
      )}
      {!painting && !pickLocked && k < 1 && (
        <p className="meeting-calendar__note">
          The meeting duration does not divide into the slot length, so no
          window can be picked. Edit the event to fix the duration.
        </p>
      )}
      {!painting && k >= 1 && neutral && (
        <p className="meeting-calendar__note">
          {nobodyCounted
            ? "No responses are counted yet, so nothing is shaded. Shading appears as people submit their schedules."
            : "Availability shading appears once the first results snapshot is ready."}
          {pickLocked ? "" : " You can already pick any window."}
        </p>
      )}
      {!painting &&
        !pickLocked &&
        k >= 1 &&
        !neutral &&
        !firstStartable &&
        columns.length > 0 && (
          <p className="meeting-calendar__note">
            No window can start in this range. Move to another{" "}
            {kind === "weekday" ? "week" : "page"} or edit the event schedule.
          </p>
        )}
    </>
  );
}
