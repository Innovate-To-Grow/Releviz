function reducedMotion() {
  return Boolean(
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  );
}

// Scrolls the calendar's own container (never the page) just enough to show
// `cell` past the sticky header row and time column. `scrollIntoView` would
// also move every ancestor scroller, fighting the jump to the Finalize
// section that follows a pick.
export function scrollContainerToCell(container, cell) {
  const containerRect = container.getBoundingClientRect();
  const cellRect = cell.getBoundingClientRect();
  const headerHeight =
    container.querySelector(".meeting-calendar__header")?.offsetHeight || 0;
  const timeWidth =
    container.querySelector(".meeting-calendar__time-header")?.offsetWidth || 0;
  const cellTop =
    cellRect.top -
    containerRect.top -
    container.clientTop +
    container.scrollTop;
  const cellLeft =
    cellRect.left -
    containerRect.left -
    container.clientLeft +
    container.scrollLeft;
  let top = container.scrollTop;
  let left = container.scrollLeft;
  if (cellTop - headerHeight < top) top = cellTop - headerHeight;
  else if (cellTop + cellRect.height > top + container.clientHeight)
    top = cellTop + cellRect.height - container.clientHeight;
  if (cellLeft - timeWidth < left) left = cellLeft - timeWidth;
  else if (cellLeft + cellRect.width > left + container.clientWidth)
    left = cellLeft + cellRect.width - container.clientWidth;
  top = Math.max(0, Math.round(top));
  left = Math.max(0, Math.round(left));
  const behavior = reducedMotion() ? "auto" : "smooth";
  if (typeof container.scrollTo === "function") {
    container.scrollTo({ top, left, behavior });
  } else {
    container.scrollTop = top;
    container.scrollLeft = left;
  }
}
