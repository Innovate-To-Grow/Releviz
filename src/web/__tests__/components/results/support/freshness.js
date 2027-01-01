import { waitFor } from "@testing-library/react";

export function resultsAreCurrent(revision) {
  return waitFor(() => {
    const section = document.querySelector('[data-results-status="fresh"]');
    expect(section).toBeInTheDocument();
    if (revision !== undefined) {
      expect(section).toHaveAttribute("data-results-revision", `${revision}`);
    }
  });
}
