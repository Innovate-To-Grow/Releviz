/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import SiteFooter from "@/components/layout/SiteFooter";
import { resetPages } from "@/__tests__/components/site/support/pages";

describe("app pages", () => {
  beforeEach(resetPages);

  test("site footer shows the build release only when one is provided", () => {
    const sha = "0123456789abcdef0123456789abcdef01234567";
    process.env.NEXT_PUBLIC_RELEASE_SHA = ` ${sha} `;
    const { rerender } = render(<SiteFooter />);
    const release = screen.getByText("Release 0123456");
    expect(release).toHaveAttribute("data-release", sha);
    expect(release).toHaveAttribute("title", sha);

    process.env.NEXT_PUBLIC_RELEASE_SHA = "   ";
    rerender(<SiteFooter />);
    expect(screen.queryByText(/^Release /)).not.toBeInTheDocument();

    delete process.env.NEXT_PUBLIC_RELEASE_SHA;
    rerender(<SiteFooter />);
    expect(screen.queryByText(/^Release /)).not.toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Footer" }),
    ).toBeInTheDocument();
  });
});
