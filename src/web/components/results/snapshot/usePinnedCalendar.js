import { useEffect, useState } from "react";

export function usePinnedCalendar({ picker, live }) {
  const { picking } = picker;
  const { sectionRef } = live;

  // While picking, one rAF-throttled check (on scroll, resize and the
  // calendar resizing) keeps three things current: the calendar's height
  // (the scroll margin that keeps focused controls clear of it), its sticky
  // top (pinned under the nav until the end of the lists reaches its bottom
  // edge, then pushed up and out by them, so it never pops away), and
  // whether the lists are wholly scrolled past (then it unpins, already out
  // of sight). Its box is the same pinned or not, so nothing below moves.
  const [pastLists, setPastLists] = useState(false);
  useEffect(() => {
    if (!picking) return undefined;
    const calendar = sectionRef.current?.querySelector(
      ".meeting-results > .meeting-calendar",
    );
    const lists = document.getElementById("organizer-other-times");
    if (!calendar || !lists) return undefined;
    const root = document.documentElement;
    let frame = null;
    const check = () => {
      frame = null;
      const listsBox = lists.getBoundingClientRect();
      // Without layout (nothing measured) the lists count as in view.
      if (!listsBox.height) {
        setPastLists(false);
        return;
      }
      const rem = parseFloat(window.getComputedStyle(root).fontSize) || 16;
      const height = calendar.getBoundingClientRect().height;
      root.style.setProperty("--rv-pinned-calendar-h", `${height}px`);
      calendar.style.setProperty(
        "--rv-pinned-top",
        `${Math.min(rem * 3.75, listsBox.bottom - height)}px`,
      );
      setPastLists(listsBox.bottom < 0);
    };
    const schedule = () => {
      if (frame == null) frame = window.requestAnimationFrame(check);
    };
    // As it pins, the control that opened the picker may sit under the
    // calendar: bring it out, once, and only if it is actually covered.
    const opening = window.requestAnimationFrame(() => {
      check();
      const active = document.activeElement;
      if (
        !active ||
        !calendar.parentElement.contains(active) ||
        calendar.contains(active)
      )
        return;
      const activeBox = active.getBoundingClientRect();
      const calendarBox = calendar.getBoundingClientRect();
      if (
        activeBox.top < calendarBox.bottom &&
        activeBox.bottom > calendarBox.top
      )
        active.scrollIntoView?.({ block: "nearest" });
    });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule);
    observer?.observe(calendar);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.cancelAnimationFrame(opening);
      if (frame != null) window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      root.style.removeProperty("--rv-pinned-calendar-h");
      calendar.style.removeProperty("--rv-pinned-top");
      setPastLists(false);
    };
  }, [picking, sectionRef]);
  const pinned = picking && !pastLists;

  return pinned;
}
