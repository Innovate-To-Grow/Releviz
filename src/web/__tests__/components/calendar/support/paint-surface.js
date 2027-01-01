import { fireEvent, screen } from "@testing-library/react";
import { renderCalendar } from "@/__tests__/components/calendar/support/calendar";

export const marks = [1, 0, 0, 0, 0, 0, 0, 0];

export function renderPainting({
  onPaint = jest.fn(),
  readOnly = false,
  paintMarks = marks,
  ...props
} = {}) {
  const utils = renderCalendar({
    blockedEditing: { marks: paintMarks, onPaint, readOnly },
    ...props,
  });
  return { ...utils, onPaint };
}

export const gridElement = () =>
  screen.getByRole("grid", { name: /^Meeting time calendar/ });

export const down = (target, overrides = {}) =>
  fireEvent.pointerDown(target, {
    button: 0,
    pointerId: 1,
    pointerType: "mouse",
    ...overrides,
  });

export const move = (target, overrides = {}) =>
  fireEvent.pointerMove(target, {
    clientX: 5,
    clientY: 5,
    pointerId: 1,
    pointerType: "mouse",
    ...overrides,
  });

// jsdom has no PointerEvent, so Testing Library would dispatch a bare
// Event without `button` or `pointerId`; a MouseEvent-based stand-in
// carries both, the way a browser does.

class PointerEventStandIn extends window.MouseEvent {
  constructor(type, init = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? "";
    this.isPrimary = init.isPrimary ?? true;
  }
}

export let setPointerCapture;

export const resetPaintSurface = () => {
  window.PointerEvent = PointerEventStandIn;
  setPointerCapture = jest.fn();
  Element.prototype.setPointerCapture = setPointerCapture;
  document.elementFromPoint = jest.fn().mockReturnValue(null);
};

export const restorePaintSurface = () => {
  delete window.PointerEvent;
  delete Element.prototype.setPointerCapture;
  delete document.elementFromPoint;
};
