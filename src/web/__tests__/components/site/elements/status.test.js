/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import StatusBadge, { toneFor } from "@/components/feedback/StatusBadge";
import { resetHeader } from "@/__tests__/components/site/support/header";

describe("role-aware headers", () => {
  beforeEach(resetHeader);

  test("StatusBadge maps tones and renders with or without a dot", () => {
    expect(toneFor("not_sent")).toBe(toneFor("not-sent"));
    expect(toneFor("")).toBe("secondary");
    expect(toneFor("something-unknown")).toBe("secondary");
    const { container, rerender } = render(
      <StatusBadge status="active" label="Live now" data-testid="badge" />,
    );
    expect(screen.getByTestId("badge")).toHaveTextContent("Live now");
    expect(screen.getByTestId("badge")).not.toHaveClass("status-badge--word");
    expect(container.querySelector(".status-badge__dot")).toBeInTheDocument();
    rerender(<StatusBadge />);
    expect(container.firstChild).toHaveTextContent("neutral");
    rerender(<StatusBadge status="archived" dot={false} />);
    expect(container.firstChild).toHaveTextContent("archived");
    expect(container.firstChild).toHaveClass("status-badge--word");
    expect(container.querySelector(".status-badge__dot")).toBeNull();
    rerender(
      <StatusBadge status="primary">
        <span>Best match</span>
      </StatusBadge>,
    );
    expect(container.firstChild).not.toHaveClass("status-badge--word");
  });
});
