/**
 * @jest-environment jsdom
 */

import {
  redirect,
  replace,
} from "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor, within } from "@testing-library/react";
import Home from "@/app/(home)/page";
import RootLayout from "@/app/layout";
import NotFound from "@/app/not-found";
import CreatePage from "@/app/create/page";
import DashboardPage from "@/app/dashboard/page";
import EditEventPage from "@/app/edit/page";
import EventPageRoute from "@/app/event/page";
import PrivacyPage, { metadata as privacyMetadata } from "@/app/privacy/page";
import TermsPage, { metadata as termsMetadata } from "@/app/terms/page";
import SignInPage, {
  generateStaticParams as generateSignInStaticParams,
} from "@/app/sign-in/[[...sign-in]]/page";
import SignUpPage, {
  generateStaticParams as generateSignUpStaticParams,
} from "@/app/sign-up/[[...sign-up]]/page";
import { resetPages } from "@/__tests__/components/site/support/pages";

describe("app pages", () => {
  beforeEach(resetPages);

  test("wrapper pages render expected clients and redirects", () => {
    render(
      <RootLayout>
        <main>child</main>
      </RootLayout>,
    );
    expect(screen.getByTestId("provider")).toBeInTheDocument();
    render(<Home />);
    render(<CreatePage />);
    render(<DashboardPage />);
    render(<EditEventPage />);
    render(<EventPageRoute />);
    render(<NotFound />);
    expect(screen.getByText("home client")).toBeInTheDocument();
    expect(screen.getByText("create client")).toBeInTheDocument();
    expect(screen.getByText("dashboard client")).toBeInTheDocument();
    expect(screen.getByText("edit client")).toBeInTheDocument();
    expect(screen.getByText("event client")).toBeInTheDocument();
    expect(screen.getByText("Page not found")).toBeInTheDocument();
    const footerNav = screen.getByRole("navigation", { name: "Footer" });
    expect(
      within(footerNav).queryByRole("link", { name: "Support" }),
    ).not.toBeInTheDocument();
    expect(
      within(footerNav).getByRole("link", { name: "Privacy" }),
    ).toHaveAttribute("href", "/privacy");
    expect(
      within(footerNav).getByRole("link", { name: "Terms" }),
    ).toHaveAttribute("href", "/terms");
    expect(
      screen.queryByRole("navigation", { name: "Legal" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Report a problem" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/^Release /)).not.toBeInTheDocument();
    SignInPage();
    SignUpPage();
    expect(redirect).toHaveBeenCalledWith("/login");
    expect(redirect).toHaveBeenCalledWith("/signup");
    expect(generateSignInStaticParams()).toEqual([{ "sign-in": [] }]);
    expect(generateSignUpStaticParams()).toEqual([{ "sign-up": [] }]);
  });

  test("legacy auth pages use client redirects in the Amplify static export", async () => {
    process.env.AMPLIFY_STATIC_EXPORT = "1";
    const signIn = render(<SignInPage />);
    expect(
      screen.getByRole("link", { name: "Continue to log in" }),
    ).toHaveAttribute("href", "/login");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    signIn.unmount();

    render(<SignUpPage />);
    expect(
      screen.getByRole("link", { name: "Continue to sign up" }),
    ).toHaveAttribute("href", "/signup");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/signup"));
  });

  test("privacy and terms pages provide working entry points", () => {
    expect(privacyMetadata.title).toBe("Privacy | Releviz");
    expect(termsMetadata.title).toBe("Terms | Releviz");
    const privacy = render(<PrivacyPage />);
    expect(
      screen.getByRole("heading", { name: "Privacy notice" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Account settings" }),
    ).toHaveAttribute("href", "/settings");
    expect(
      screen.queryByRole("link", { name: /support/i }),
    ).not.toBeInTheDocument();
    privacy.unmount();

    render(<TermsPage />);
    expect(
      screen.getByRole("heading", { name: "Terms of service" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Account settings" }),
    ).toHaveAttribute("href", "/settings");
    expect(
      screen.getByRole("link", { name: "privacy notice" }),
    ).toHaveAttribute("href", "/privacy");
    expect(
      screen.queryByRole("link", { name: /support/i }),
    ).not.toBeInTheDocument();
  });
});
