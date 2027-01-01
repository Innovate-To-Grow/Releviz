import { cell } from "@/__tests__/components/calendar/support/calendar";

// jsdom lays nothing out, so the geometry the scroll math reads is stubbed.

export function stubScrollGeometry({ cellRect, scrollTop, scrollLeft }) {
  const scroller = document.querySelector(".meeting-calendar__scroll");
  scroller.getBoundingClientRect = () => ({
    top: 100,
    left: 0,
    width: 400,
    height: 300,
  });
  Object.defineProperty(scroller, "clientHeight", { value: 300 });
  Object.defineProperty(scroller, "clientWidth", { value: 400 });
  scroller.scrollTop = scrollTop;
  scroller.scrollLeft = scrollLeft;
  Object.defineProperty(
    scroller.querySelector(".meeting-calendar__header"),
    "offsetHeight",
    { value: 44 },
  );
  Object.defineProperty(
    scroller.querySelector(".meeting-calendar__time-header"),
    "offsetWidth",
    { value: 72 },
  );
  cell(6).getBoundingClientRect = () => cellRect;
  return scroller;
}
