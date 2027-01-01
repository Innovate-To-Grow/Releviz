import { useEffect, useRef } from "react";
import { CalendarIcon, RosterIcon, TimeTableIcon } from "@/components/ui/icons";

// Workspace order: event facts, then the time table (the meeting-time
// calendar with its blocked times and confirmation step, which holds the
// recommended times, tucked under it), then the roster that feeds them. The anchor keeps its
// original id so existing links to it still work.
const SECTION_LINKS = [
  { id: "overview", label: "Overview", Icon: CalendarIcon },
  { id: "results", label: "Time Table", Icon: TimeTableIcon },
  { id: "roster", label: "Participants", Icon: RosterIcon },
];

const SECTION_IDS = SECTION_LINKS.map((section) => section.id);

// The section navigation is sticky, so anchored sections must scroll into
// view below it rather than underneath it.
export const SECTION_SCROLL_STYLE = { scrollMarginTop: "4rem" };

// Brings the pick into view (only as far as needed: the Finalize step sits
// right under the calendar and has just opened itself on the pick) and
// focuses the step's heading. It scrolls to the pick's own content, not the
// whole step: with the Recommended times open above it, the step is taller
// than a phone screen and its top would leave the pick below the fold.
function focusFinalizeStep(headingRef) {
  // With a picker open the calendar is pinned above the step: the page's
  // scroll-padding keeps clear of it, so a plain focus scroll lands the
  // heading in view below it.
  const pinned = document.querySelector(
    ".meeting-results--pinned > .meeting-calendar",
  );
  if (pinned && window.getComputedStyle(pinned).position === "sticky") {
    headingRef.current?.focus();
    return;
  }
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  document
    .querySelector("#organizer-finalize .finalize-block__body")
    ?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "nearest",
    });
  headingRef.current?.focus({ preventScroll: true });
}

export function WorkspaceSectionNav() {
  return (
    <nav className="section-nav" aria-label="Workspace sections">
      <ul className="nav nav-pills">
        {SECTION_LINKS.map(({ id, label, Icon }) => (
          <li className="nav-item" key={id}>
            <a
              className="nav-link d-inline-flex align-items-center gap-2 py-2"
              href={`#organizer-${id}`}
            >
              <span className="icon-inline" aria-hidden="true">
                <Icon />
              </span>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function useWorkspaceFocus(selection) {
  const resultsHeadingRef = useRef(null);
  const finalizeHeadingRef = useRef(null);

  // A calendar pick hands the organizer straight to the confirmation step,
  // which opens on the pick. A recommended or other time is chosen from
  // inside that step already, so focus stays where the organizer chose it.
  useEffect(() => {
    if (
      !selection ||
      selection.source === "recommendation" ||
      selection.source === "picker"
    )
      return;
    focusFinalizeStep(finalizeHeadingRef);
  }, [selection]);

  useEffect(() => {
    const syncSectionFromHash = () => {
      const section = window.location.hash.replace("#organizer-", "");
      if (!SECTION_IDS.includes(section)) return;
      document.getElementById(`organizer-${section}`)?.scrollIntoView({
        behavior: "auto",
        block: "start",
      });
    };

    syncSectionFromHash();
    window.addEventListener("hashchange", syncSectionFromHash);
    return () => window.removeEventListener("hashchange", syncSectionFromHash);
  }, []);

  return { resultsHeadingRef, finalizeHeadingRef };
}
