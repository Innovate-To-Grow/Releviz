/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import AppButton from "@/components/ui/AppButton";
import BrandLogo, { BrandHomeLink } from "@/components/layout/BrandLogo";
import { DAY_LABELS, DAYS_PER_WEEK } from "@/lib/shared/constants";
import { formatHour, formatMode, formatTime } from "@/lib/shared/format";
import { metadata as rootMetadata } from "@/app/layout";
import { resetInterface } from "@/__tests__/components/site/support/interface";

describe("small UI modules", () => {
  beforeEach(resetInterface);

  test("format and constants helpers", () => {
    expect(DAYS_PER_WEEK).toBe(7);
    expect(DAY_LABELS).toContain("Mon");
    expect(formatHour(0)).toBe("12:00 AM");
    expect(formatHour(12)).toBe("12:00 PM");
    expect(formatHour(23)).toBe("11:00 PM");
    expect(formatTime("09:15")).toBe("9:15 AM");
    expect(formatTime("23:30")).toBe("11:30 PM");
    expect(formatTime("00:00")).toBe("12:00 AM");
    expect(formatTime("24:00")).toBe("Not set");
    expect(formatTime("23:60")).toBe("Not set");
    expect(formatTime("bad")).toBe("Not set");
    expect(formatMode("virtual")).toBe("Virtual");
    expect(formatMode("mixed")).toBe("Mixed");
    expect(formatMode("inperson")).toBe("In-Person");
  });

  test("AppButton renders variants and optional icon", () => {
    render(
      <>
        <AppButton
          icon={<span data-testid="icon" />}
          fullWidth
          className="extra"
        >
          Save
        </AppButton>
        <AppButton variant="outlined">Cancel</AppButton>
      </>,
    );
    expect(screen.getByText("Save").closest("button")).toHaveClass(
      "btn",
      "btn-primary",
      "w-100",
      "app-btn-full",
      "extra",
    );
    expect(screen.getByTestId("icon")).toBeInTheDocument();
    expect(screen.getByText("Cancel").closest("button")).toHaveClass(
      "btn-outline-secondary",
      "app-btn-outlined",
    );
  });

  test("brand logo exposes wordmark and square assets", () => {
    const { rerender } = render(<BrandLogo />);
    expect(screen.getByRole("img", { name: "Releviz" })).toHaveAttribute(
      "src",
      "/brand/releviz-logo.png",
    );

    rerender(<BrandLogo variant="mark" />);
    expect(screen.getByRole("img", { name: "Releviz" })).toHaveAttribute(
      "src",
      "/brand/releviz-mark.png",
    );

    rerender(<BrandHomeLink logoClassName="brand-logo--footer" />);
    expect(screen.getByRole("link", { name: "Releviz home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(rootMetadata.manifest).toBe("/manifest.json");
    expect(rootMetadata.icons.icon[1].url).toBe("/brand/releviz-mark.png");
  });
});
